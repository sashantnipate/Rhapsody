import modal


# Hugging Face repository containing the model weights,
# configuration and custom model architecture.
MODEL_ID = "ZhengPeng7/BiRefNet"
MODEL_PATH = "/models/BiRefNet"

# Both the downloader and inference service use this volume.
VOLUME_NAME = "rhapsody-background-weights"


# A separate Modal application for downloading model weights.
app = modal.App("rhapsody-background-downloader")


# Create persistent storage if it does not already exist.
# This volume survives container and GPU shutdowns.
volume = modal.Volume.from_name(
    VOLUME_NAME,
    create_if_missing=True
)


# A lightweight CPU environment.
# PyTorch and CUDA are not required for downloading files.
image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("huggingface_hub")
)


@app.function(
    image=image,
    volumes={"/models": volume},
    timeout=1800
)
def download_weights():

    from huggingface_hub import snapshot_download

    print(f"Downloading model: {MODEL_ID}")

    # Download the complete Hugging Face repository.
    # Existing files can be reused on subsequent runs.
    snapshot_download(
        repo_id=MODEL_ID,
        local_dir=MODEL_PATH
    )

    # Persist downloaded files so other containers
    # can access them after this function exits.
    volume.commit()

    print(f"Model successfully saved to {MODEL_PATH}")


@app.local_entrypoint()
def main():

    # This function starts locally, but remote() executes
    # the download on Modal's infrastructure.
    download_weights.remote()