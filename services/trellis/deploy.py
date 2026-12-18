"""Modal deployment and manually invoked single-image benchmark.

Use --env trellis-dev (or main) explicitly. Importing this file does not deploy it.
"""

import json
import time
from pathlib import Path

import modal

from .io_helpers import (
    APP_NAME, MODEL_ROOT, UPSTREAM_COMMIT, VOLUME_NAME,
    Storage, callback, object_keys, result_key, validate_job, validate_settings,
)

BASE_DIR = Path(__file__).resolve().parent
app = modal.App(APP_NAME)
volume = modal.Volume.from_name(VOLUME_NAME, create_if_missing=False)
r2_secret = modal.Secret.from_name("rhapsody-r2-config")
callback_secret = modal.Secret.from_name("rhapsody-trellis-callback")

cpu_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("fastapi==0.115.12", "boto3==1.44.22", "requests==2.32.5")
    .add_local_file(BASE_DIR / "requirements.txt", "/root/services/trellis/requirements.txt")
    .add_local_python_source("services.trellis")
)

gpu_image = (
    modal.Image.from_registry("nvidia/cuda:12.4.1-devel-ubuntu22.04", add_python="3.11")
    .apt_install("git", "build-essential", "cmake", "libgl1", "libglib2.0-0", "libjpeg-dev")
    .env({"CUDA_HOME": "/usr/local/cuda", "TORCH_CUDA_ARCH_LIST": "8.9",
          "MAX_JOBS": "4", "BUILD_TARGET": "cuda"})
    .pip_install("setuptools==75.8.0", "wheel==0.45.1", "ninja==1.11.1.3", "packaging==25.0")
    .pip_install("torch==2.6.0", "torchvision==0.21.0", index_url="https://download.pytorch.org/whl/cu124")
    .pip_install_from_requirements(str(BASE_DIR / "requirements.txt"))
    .run_commands(
        "git clone https://github.com/microsoft/TRELLIS.2.git /opt/TRELLIS.2",
        f"git -C /opt/TRELLIS.2 checkout {UPSTREAM_COMMIT}",
        "git -C /opt/TRELLIS.2 submodule update --init --recursive",
        "git clone https://github.com/JeffreyXiang/CuMesh.git /opt/CuMesh",
        "git -C /opt/CuMesh checkout 12289e1062f0603f2f0d0771b02e1395d247f26f",
        "git -C /opt/CuMesh submodule update --init --recursive",
        "git clone https://github.com/JeffreyXiang/FlexGEMM.git /opt/FlexGEMM",
        "git -C /opt/FlexGEMM checkout 6dd94a859c26ee8246888502eada3dd8ad85532e",
        "git -C /opt/FlexGEMM submodule update --init --recursive",
        "git clone --branch v0.4.0 https://github.com/NVlabs/nvdiffrast.git /opt/nvdiffrast",
        "git clone https://github.com/JeffreyXiang/nvdiffrec.git /opt/nvdiffrec",
        "git -C /opt/nvdiffrec checkout b296927cc7fd01c2ac1087c8065c4d7248f72da4",
    )
    .apt_install("clang")  # Provides clang++ for linking the o-voxel extension.
    .run_commands(
        "pip install flash-attn==2.7.3 --no-build-isolation",
        # o-voxel declares Git URLs for these two extensions. Use the pinned
        # checkouts above as its dependency sources and let pip resolve the rest.
        "sed -i "
        "'s|git+https://github.com/JeffreyXiang/CuMesh.git|file:///opt/CuMesh|;"
        "s|git+https://github.com/JeffreyXiang/FlexGEMM.git|file:///opt/FlexGEMM|' "
        "/opt/TRELLIS.2/o-voxel/pyproject.toml",
        # Link nvdiffrec against the CUDA toolkit stub on the CPU-only builder.
        "LIBRARY_PATH=/usr/local/cuda/lib64/stubs:$LIBRARY_PATH "
        "pip install numpy==1.26.4 /opt/nvdiffrast /opt/nvdiffrec /opt/TRELLIS.2/o-voxel --no-build-isolation",
        "pip install git+https://github.com/EasternJournalist/utils3d.git@9a4eb15e4021b67b12c460c7057d642626897ec8",
        "pip freeze > /opt/trellis-dependencies.txt",
    )
    .env({"PYTHONPATH": "/opt/TRELLIS.2:/root", "HF_HOME": "/models/huggingface",
          "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1",
          "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True"})
    .add_local_file(BASE_DIR / "requirements.txt", "/root/services/trellis/requirements.txt")
    .add_local_python_source("services.trellis")
)


@app.cls(image=gpu_image, gpu="L40S",
         volumes={MODEL_ROOT: volume}, secrets=[r2_secret, callback_secret],
         min_containers=0, buffer_containers=0, max_containers=1,
         scaledown_window=2, timeout=900, retries=0,
         enable_memory_snapshot=True,
         experimental_options={"enable_gpu_snapshot": True})
class TrellisService:
    @modal.enter(snap=True)
    def load_model(self):
        import torch
        from .inference import Generator

        self.generator = Generator()
        print(json.dumps({"event": "loaded", "gpu": torch.cuda.get_device_name(),
                          "loadMs": self.generator.load_ms, "revisions": self.generator.manifest["revisions"],
                          "upstreamCommit": UPSTREAM_COMMIT}))
        print(Path("/opt/trellis-dependencies.txt").read_text())

    @modal.enter(snap=False)
    def connect_storage(self):
        # Each restored container needs its own R2 connections and run counter.
        self.storage = Storage()
        self.runs = 0

    @modal.method()
    def generate(self, job: dict, smoke: bool = False):
        import gc
        import hashlib
        import tempfile
        import threading
        import traceback
        import uuid
        import torch

        if smoke:
            validate_settings(job)
            if not isinstance(job.get("inputKey"), str) or not job["inputKey"]:
                raise ValueError("Provide an input R2 key.")
            job = {**job, "modelId": None, "outputKey": f"benchmarks/trellis/{uuid.uuid4()}/model.glb"}
        else:
            validate_job(job)
        call_id = modal.current_function_call_id()
        if not call_id:
            raise RuntimeError("No Modal call ID.")
        if not smoke and not callback("claim", job["modelId"], call_id):
            return {"status": "skipped", "modelId": job["modelId"], "callId": call_id}

        started = time.perf_counter()
        measurements = {"runId": str(uuid.uuid4()), "modelId": job["modelId"], "callId": call_id,
                        "status": "generating", "stage": "download", "coldStart": self.runs == 0,
                        "mode": "direct-worker" if smoke else "application",
                        "gpu": torch.cuda.get_device_name(), "upstreamCommit": UPSTREAM_COMMIT,
                        "revisions": self.generator.manifest["revisions"],
                        "snapshotModelInitMs": self.generator.load_ms,
                        "settings": {key: job[key] for key in ("resolution", "seed", "textureSize", "decimationTarget")},
                        "lowVram": True, "maxNumTokens": 49152, "startedAtUtcMs": round(time.time() * 1000),
                        "devicePeakUsedMiB": None, "deviceMemorySamplingMs": 100}
        self.runs += 1
        stop_sampling = threading.Event()

        def sample_memory():
            try:
                import pynvml
                pynvml.nvmlInit()
                try:
                    handle = pynvml.nvmlDeviceGetHandleByIndex(0)
                    peak = 0
                    while not stop_sampling.is_set():
                        peak = max(peak, pynvml.nvmlDeviceGetMemoryInfo(handle).used)
                        measurements["devicePeakUsedMiB"] = round(peak / 1048576)
                        stop_sampling.wait(0.1)
                finally:
                    pynvml.nvmlShutdown()
            except Exception:
                # Missing whole-device telemetry must not fail a generation.
                pass

        sampler = threading.Thread(target=sample_memory, daemon=True)
        sampler.start()
        result = {"modelId": job["modelId"], "callId": call_id, "status": "failed"}
        try:
            download_started = time.perf_counter()
            content = self.storage.image(job["inputKey"])
            measurements["downloadMs"] = round((time.perf_counter() - download_started) * 1000)
            measurements["inputSha256"] = hashlib.sha256(content).hexdigest()
            measurements["stage"] = "generation"
            with tempfile.TemporaryDirectory(prefix="trellis-") as temp:
                path = Path(temp) / "model.glb"
                self.generator.generate(content, job, path, measurements)
                measurements["stage"] = "upload"
                upload_started = time.perf_counter()
                self.storage.upload_glb(job["outputKey"], path)
                measurements["uploadMs"] = round((time.perf_counter() - upload_started) * 1000)
            result = {**result, "status": "completed", "objectKey": job["outputKey"]}
            self.storage.put_json(result_key(job["outputKey"]), result)
            measurements["status"] = "completed"
        except Exception as error:
            traceback.print_exc()
            measurements["status"] = "failed"
            measurements["errorType"] = type(error).__name__
            result = {"modelId": job["modelId"], "callId": call_id, "status": "failed"}
            try:
                self.storage.put_json(result_key(job["outputKey"]), result)
            except Exception:
                traceback.print_exc()
        finally:
            stop_sampling.set()
            sampler.join(timeout=2)
            measurements["workerMs"] = round((time.perf_counter() - started) * 1000)
            measurements["finishedAtUtcMs"] = round(time.time() * 1000)
            print(json.dumps(measurements))
            try:
                self.storage.put_json(result_key(job["outputKey"]).replace("result.json", "run.json"), measurements)
            except Exception:
                traceback.print_exc()
            # Low-VRAM inference moves individual modules. A failed stage may leave one on CUDA.
            for component in self.generator.pipeline.models.values():
                component.cpu()
            self.generator.pipeline.image_cond_model.cpu()
            gc.collect()
            torch.cuda.empty_cache()

        if not smoke:
            try:
                callback(result["status"], job["modelId"], call_id, result.get("objectKey"))
            except Exception:
                # Durable result.json lets Convex reconcile; do not turn a saved GLB into a failed job.
                traceback.print_exc()
        return result


@app.function(image=cpu_image, secrets=[r2_secret], min_containers=0, max_containers=2, timeout=60)
@modal.asgi_app(requires_proxy_auth=True)
def api():
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.responses import JSONResponse
    from starlette.concurrency import run_in_threadpool

    web = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    storage = Storage()

    async def payload(request):
        content = bytearray()
        async for chunk in request.stream():
            content.extend(chunk)
            if len(content) > 16384:
                raise HTTPException(413, "Request too large.")
        try:
            value = json.loads(content)
            if not isinstance(value, dict):
                raise ValueError()
            return value
        except (ValueError, UnicodeDecodeError):
            raise HTTPException(400, "Invalid JSON object.") from None

    @web.post("/submit")
    async def submit(request: Request):
        job = await payload(request)
        try:
            validate_job(job)
        except ValueError as error:
            raise HTTPException(400, str(error)) from None
        call = await TrellisService().generate.spawn.aio(job)
        return JSONResponse({"callId": call.object_id}, status_code=202)

    @web.post("/status")
    async def status(request: Request):
        body = await payload(request)
        try:
            _, key = object_keys(body.get("workspaceId"), body.get("modelId"))
        except ValueError as error:
            raise HTTPException(400, str(error)) from None
        saved = await run_in_threadpool(storage.result, result_key(key))
        if saved and saved.get("modelId") == body["modelId"] and saved.get("callId") == body.get("callId"):
            if saved.get("status") == "failed":
                return saved
            if saved.get("status") == "completed" and saved.get("objectKey") == key:
                if await run_in_threadpool(storage.glb_exists, key):
                    return saved
        call_id = body.get("callId")
        if isinstance(call_id, str) and call_id.startswith("fc-"):
            try:
                result = await modal.FunctionCall.from_id(call_id).get.aio(timeout=0)
                if isinstance(result, dict) and result.get("modelId") == body["modelId"] and result.get("status") == "failed":
                    return {"modelId": body["modelId"], "status": "failed"}
            except TimeoutError:
                pass
            except Exception as error:
                print(json.dumps({"event": "call_status_unavailable", "type": type(error).__name__}))
        return {"modelId": body["modelId"], "status": "pending"}

    return web


@app.local_entrypoint()
def main(input_key: str, resolution: int = 512, seed: int = 42,
         decimation_target: int = 300000, texture_size: int = 2048):
    job = {"inputKey": input_key, "resolution": resolution, "seed": seed,
           "decimationTarget": decimation_target, "textureSize": texture_size}
    validate_settings(job)
    print(json.dumps(TrellisService().generate.remote(job, smoke=True), indent=2))
