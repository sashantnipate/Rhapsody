import modal

from pathlib import Path
from fastapi import UploadFile, File, Form, HTTPException


BASE_DIR = Path(__file__).resolve().parent

APP_NAME = "rhapsody-background-removal"
VOLUME_NAME = "rhapsody-background-weights"
MODEL_PATH = "/models/BiRefNet"

MAX_UPLOAD_SIZE = 10 * 1024 * 1024


app = modal.App(APP_NAME)


# Reuse the existing downloaded model weights.
volume = modal.Volume.from_name(
    VOLUME_NAME,
    create_if_missing=False
)


# Load Cloudflare R2 credentials from Modal Secrets.
r2_config = modal.Secret.from_name(
    "rhapsody-r2-config"
)


# Build the remote container environment.
image = (
    modal.Image.debian_slim(python_version="3.11")

    .pip_install_from_requirements(
        str(BASE_DIR / "requirements.txt")
    )

    .env({
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "HF_HOME": "/tmp/huggingface"
    })

    .add_local_file(
        local_path=BASE_DIR / "inference.py",
        remote_path="/root/inference.py"
    )
)


@app.cls(
    image=image,

    gpu="T4",

    volumes={"/models": volume},

    secrets=[r2_config],

    min_containers=0,
    buffer_containers=0,
    max_containers=1,

    scaledown_window=2,
    timeout=300,

    enable_memory_snapshot=True,

    experimental_options={
        "enable_gpu_snapshot": True
    }
)
class BackgroundRemovalService:

    @modal.enter(snap=True)
    def load_model(self):
        """
        Initialize BiRefNet before capturing
        the GPU memory snapshot.
        """

        from inference import BackgroundRemover

        self.remover = BackgroundRemover(
            model_path=MODEL_PATH,
            device="cuda"
        )

        print("Background removal service initialized")


    @modal.enter(snap=False)
    def connect_storage(self):
        """
        Initialize the R2 client after container
        startup or snapshot restoration.
        """

        import os
        import boto3

        from botocore.config import Config

        self.bucket_name = os.environ["R2_BUCKET_NAME"]

        self.r2 = boto3.client(
            "s3",

            endpoint_url=(
                f"https://{os.environ['R2_ACCOUNT_ID']}"
                ".r2.cloudflarestorage.com"
            ),

            aws_access_key_id=os.environ[
                "R2_ACCESS_KEY_ID"
            ],

            aws_secret_access_key=os.environ[
                "R2_SECRET_ACCESS_KEY"
            ],

            region_name="auto",

            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required"
            )
        )


    @modal.fastapi_endpoint(
        method="POST",
        requires_proxy_auth=True
    )
    def remove_background(
        self,
        file: UploadFile = File(...),
        workspace_id: str = Form(...),
        object_key: str = Form(...)
    ):
        """
        Remove the original image background,
        store the processed PNG at the object key supplied
        by the authenticated backend.
        """

        import re
        import time

        from PIL import UnidentifiedImageError

        from botocore.exceptions import (
            ClientError,
            BotoCoreError
        )


        # Validate the workspace ID before constructing
        # its storage path.
        if not re.fullmatch(
            r"[a-zA-Z0-9_-]{1,128}",
            workspace_id
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid workspace ID."
            )

        # The authenticated backend owns the storage path convention.
        if not object_key.strip() or len(object_key.encode("utf-8")) > 1024:
            raise HTTPException(
                status_code=400,
                detail="Invalid object key."
            )


        # Read the original image temporarily.
        # The original image is not saved to R2.
        image_bytes = file.file.read(
            MAX_UPLOAD_SIZE + 1
        )

        if not image_bytes:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty."
            )

        if len(image_bytes) > MAX_UPLOAD_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Image must not exceed 10 MB."
            )


        # Perform background removal.
        inference_start = time.perf_counter()

        try:
            result = self.remover.remove_background(
                image_bytes
            )

        except (UnidentifiedImageError, OSError) as exc:
            raise HTTPException(
                status_code=400,
                detail="Invalid image."
            ) from exc

        inference_time = (
            time.perf_counter() - inference_start
        )


        # Upload only the processed image to R2.
        upload_start = time.perf_counter()

        try:
            self.r2.put_object(
                Bucket=self.bucket_name,
                Key=object_key,
                Body=result,
                ContentType="image/png",
                CacheControl="private, no-store"
            )

        except (ClientError, BotoCoreError) as exc:

            print(
                f"R2 upload failed: {type(exc).__name__}"
            )

            raise HTTPException(
                status_code=502,
                detail="Failed to upload processed image to R2."
            ) from None

        upload_time = (
            time.perf_counter() - upload_start
        )


        # Log processing and upload performance.
        print(
            f"Workspace: {workspace_id} | "
            f"Inference: {inference_time:.2f}s | "
            f"Upload: {upload_time:.2f}s"
        )


        # Return metadata for the backend to save in Convex.
        return {
            "workspace_id": workspace_id,
            "status": "image_ready",
            "object_key": object_key,
            "inference_time": round(inference_time, 3),
            "upload_time": round(upload_time, 3),
            "size_bytes": len(result)
        }
