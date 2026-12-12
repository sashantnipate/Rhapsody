"""Network helpers; no CUDA imports, so these also work in the CPU API."""

import json
import os
import re
import time
from pathlib import Path

APP_NAME = "rhapsody-trellis"
VOLUME_NAME = "rhapsody-trellis-weights"
MODEL_ROOT = "/models"
UPSTREAM_COMMIT = "75fbf0183001ed9876c8dbb35de6b68552ee08bd"
MAX_IMAGE_BYTES = 40 * 1024 * 1024  # Processed PNG can be larger than the original upload.
ID_PATTERN = re.compile(r"[a-zA-Z0-9_-]{1,128}")


def object_keys(workspace_id, model_id):
    if not all(isinstance(value, str) and ID_PATTERN.fullmatch(value) for value in (workspace_id, model_id)):
        raise ValueError("Invalid workspace or model ID.")
    prefix = f"workspaces/{workspace_id}"
    return f"{prefix}/input.png", f"{prefix}/models/{model_id}/model.glb"


def validate_settings(job):
    for name in ("resolution", "seed", "decimationTarget", "textureSize"):
        if type(job.get(name)) is not int:
            raise ValueError(f"{name} must be an integer.")
    if job["resolution"] not in (512, 1024, 1536):
        raise ValueError("Unsupported resolution.")
    if not 0 <= job["seed"] <= 2147483647:
        raise ValueError("Seed out of range.")
    if not 100000 <= job["decimationTarget"] <= 500000 or job["decimationTarget"] % 10000:
        raise ValueError("Invalid decimation target.")
    if job["textureSize"] not in (1024, 2048, 3072, 4096):
        raise ValueError("Unsupported texture size.")


def validate_job(job):
    if not isinstance(job, dict):
        raise ValueError("Expected an object.")
    validate_settings(job)
    input_key, output_key = object_keys(job.get("workspaceId"), job.get("modelId"))
    if job.get("inputKey") != input_key or job.get("outputKey") != output_key:
        raise ValueError("Invalid object keys.")
    return job


class Storage:
    def __init__(self):
        import boto3
        from botocore.config import Config

        self.bucket = os.environ["R2_BUCKET_NAME"]
        self.client = boto3.client(
            "s3", endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"], region_name="auto",
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"},
                          connect_timeout=10, read_timeout=60, retries={"max_attempts": 3},
                          request_checksum_calculation="when_required",
                          response_checksum_validation="when_required"),
        )

    def image(self, key):
        response = self.client.get_object(Bucket=self.bucket, Key=key)
        with response["Body"] as stream:
            if response.get("ContentLength", 0) > MAX_IMAGE_BYTES:
                raise ValueError("Processed image is too large.")
            content = stream.read(MAX_IMAGE_BYTES + 1)
        if not content or len(content) > MAX_IMAGE_BYTES:
            raise ValueError("Processed image is empty or too large.")
        return content

    def upload_glb(self, key, path):
        self.client.upload_file(str(path), self.bucket, key, ExtraArgs={
            "ContentType": "model/gltf-binary", "CacheControl": "private, no-store",
        })

    def put_json(self, key, value):
        self.client.put_object(Bucket=self.bucket, Key=key,
                               Body=json.dumps(value, allow_nan=False).encode(),
                               ContentType="application/json", CacheControl="private, no-store")

    def result(self, key):
        from botocore.exceptions import ClientError

        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
            with response["Body"] as stream:
                content = stream.read(128 * 1024 + 1)
            if len(content) > 128 * 1024:
                raise ValueError("Result metadata is too large.")
            return json.loads(content)
        except ClientError as error:
            if error.response["Error"]["Code"] in ("NoSuchKey", "404"):
                return None
            raise

    def glb_exists(self, key):
        response = self.client.head_object(Bucket=self.bucket, Key=key)
        return response.get("ContentLength", 0) > 0


def callback(event, model_id, call_id, object_key=None):
    import requests

    site = os.environ["CONVEX_SITE_URL"].rstrip("/")
    if not site.startswith("https://"):
        raise ValueError("CONVEX_SITE_URL must use HTTPS.")
    body = {"event": event, "modelId": model_id, "callId": call_id}
    if object_key is not None:
        body["objectKey"] = object_key
    # A lost claim response is ambiguous. Never retry it and then assume ownership.
    attempts = 1 if event == "claim" else 3
    for attempt in range(attempts):
        try:
            response = requests.post(
                f"{site}/trellis/events", json=body,
                headers={"Authorization": f"Bearer {os.environ['TRELLIS_CALLBACK_SECRET']}"},
                timeout=(10, 20),
            )
            response.raise_for_status()
            result = response.json()
            if not isinstance(result, dict) or type(result.get("accepted")) is not bool:
                raise ValueError("Invalid callback response.")
            return result["accepted"]
        except (requests.RequestException, ValueError):
            if attempt + 1 == attempts:
                raise
            time.sleep(2 ** attempt)


def result_key(output_key):
    return str(Path(output_key).with_name("result.json")).replace("\\", "/")
