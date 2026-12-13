"""TRELLIS adapter: existing RGBA input -> textured GLB, without a rembg model."""

import io
import json
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageOps

from .io_helpers import MODEL_ROOT, UPSTREAM_COMMIT, validate_settings


def prepare_image(content):
    # A compressed input byte limit alone does not bound decoded image memory.
    with Image.open(io.BytesIO(content)) as source:
        if source.width * source.height > 40_000_000:
            raise ValueError("Image exceeds the 40 megapixel limit.")
        image = ImageOps.exif_transpose(source).convert("RGBA")
    scale = min(1.0, 1024 / max(image.size))
    if scale < 1:
        image = image.resize((max(1, int(image.width * scale)), max(1, int(image.height * scale))), Image.Resampling.LANCZOS)
    pixels = np.asarray(image)
    ys, xs = np.where(pixels[:, :, 3] > 204)
    if len(xs) == 0:
        raise ValueError("The processed image has no visible foreground.")
    # Fully opaque input uses the entire image bounds; never invokes a second remover.
    cx, cy = (int(xs.min()) + int(xs.max()) + 1) / 2, (int(ys.min()) + int(ys.max()) + 1) / 2
    size = max(int(xs.max() - xs.min()) + 1, int(ys.max() - ys.min()) + 1, 2)
    left, top = int(round(cx - size / 2)), int(round(cy - size / 2))
    cropped = np.asarray(image.crop((left, top, left + size, top + size))).astype(np.float32) / 255
    return Image.fromarray(np.clip(cropped[:, :, :3] * cropped[:, :, 3:4] * 255, 0, 255).astype(np.uint8))


class Generator:
    def __init__(self):
        from trellis2 import models
        from trellis2.pipelines import Trellis2ImageTo3DPipeline, samplers
        from trellis2.modules import image_feature_extractor

        started = time.perf_counter()
        self.manifest = json.loads((Path(MODEL_ROOT) / "manifest.json").read_text())
        if self.manifest["upstreamCommit"] != UPSTREAM_COMMIT:
            raise ValueError("Weight manifest and service source revisions do not match.")
        args = self.manifest["pipelineArgs"]
        loaded = {}
        for name in Trellis2ImageTo3DPipeline.model_names_to_load:
            path = self.manifest["models"][name]
            if not Path(path + ".json").is_file() or not Path(path + ".safetensors").is_file():
                raise FileNotFoundError(f"Missing prepared checkpoint: {name}")
            loaded[name] = models.from_pretrained(path)
        sampler_args = {}
        for name in ("sparse_structure", "shape_slat", "tex_slat"):
            settings = args[f"{name}_sampler"]
            sampler_args[f"{name}_sampler"] = getattr(samplers, settings["name"])(**settings["args"])
            sampler_args[f"{name}_sampler_params"] = settings["params"]
        # Construct directly instead of from_pretrained(), which eagerly creates RMBG.
        conditioner = getattr(image_feature_extractor, args["image_cond_model"]["name"])(
            model_name=self.manifest["imageConditioningPath"])
        self.pipeline = Trellis2ImageTo3DPipeline(
            models=loaded, **sampler_args,
            shape_slat_normalization=args["shape_slat_normalization"],
            tex_slat_normalization=args["tex_slat_normalization"],
            image_cond_model=conditioner, rembg_model=None, low_vram=True,
            default_pipeline_type="1024_cascade",
        )
        self.pipeline.cuda()
        torch.cuda.synchronize()
        self.load_ms = round((time.perf_counter() - started) * 1000)

    @torch.inference_mode()
    def generate(self, content, settings, path, measurements):
        import o_voxel

        validate_settings(settings)
        started = time.perf_counter()
        image = prepare_image(content)
        measurements["preparationMs"] = round((time.perf_counter() - started) * 1000)
        torch.cuda.reset_peak_memory_stats()
        torch.cuda.synchronize()
        started = time.perf_counter()
        pipeline_type = {512: "512", 1024: "1024_cascade", 1536: "1536_cascade"}[settings["resolution"]]
        meshes = self.pipeline.run(image, seed=settings["seed"], num_samples=1,
                                   pipeline_type=pipeline_type, preprocess_image=False,
                                   return_latent=False, max_num_tokens=49152)
        mesh = meshes[0]
        torch.cuda.synchronize()
        measurements["generationMs"] = round((time.perf_counter() - started) * 1000)
        measurements["actualResolution"] = round(1 / mesh.voxel_size)
        measurements["stage"] = "export"
        started = time.perf_counter()
        glb = o_voxel.postprocess.to_glb(
            vertices=mesh.vertices, faces=mesh.faces, attr_volume=mesh.attrs,
            coords=mesh.coords, attr_layout=mesh.layout, voxel_size=mesh.voxel_size,
            aabb=[[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]],
            decimation_target=settings["decimationTarget"], texture_size=settings["textureSize"],
            remesh=True, remesh_band=1, remesh_project=0, verbose=False,
        )
        glb.export(str(path), extension_webp=True)
        torch.cuda.synchronize()
        measurements.update({
            "exportMs": round((time.perf_counter() - started) * 1000),
            "vertices": len(glb.vertices), "faces": len(glb.faces), "glbBytes": Path(path).stat().st_size,
            "torchPeakAllocatedMiB": round(torch.cuda.max_memory_allocated() / 1048576),
            "torchPeakReservedMiB": round(torch.cuda.max_memory_reserved() / 1048576),
        })
        del mesh, meshes, glb
        torch.cuda.empty_cache()
