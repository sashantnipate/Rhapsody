"""Run once per Modal environment. This never builds a GPU image."""

import modal
from .io_helpers import MODEL_ROOT, VOLUME_NAME, UPSTREAM_COMMIT

app = modal.App("rhapsody-trellis-download")
volume = modal.Volume.from_name(VOLUME_NAME, create_if_missing=True)
image = modal.Image.debian_slim(python_version="3.11").pip_install("huggingface-hub==0.36.0")


@app.function(image=image, volumes={MODEL_ROOT: volume},
              secrets=[modal.Secret.from_name("rhapsody-trellis-hf")], timeout=3600, max_containers=1)
def download(trellis_revision: str):
    import json
    from pathlib import Path
    from huggingface_hub import HfApi, hf_hub_download, snapshot_download

    root = Path(MODEL_ROOT)
    manifest_path = root / "manifest.json"
    if manifest_path.exists():
        print("Weights already prepared; keeping the existing immutable manifest.")
        print(manifest_path.read_text())
        return

    # Resolve a moving ref only once. All downloads in this release use the resolved SHAs.
    api = HfApi()
    main_repo = "microsoft/TRELLIS.2-4B"
    main_sha = api.model_info(main_repo, revision=trellis_revision).sha
    config_path = hf_hub_download(main_repo, "pipeline.json", revision=main_sha)
    config = json.loads(Path(config_path).read_text())
    args = config["args"]
    revisions = {main_repo: main_sha}
    paths = {}
    for name, checkpoint in args["models"].items():
        if checkpoint.startswith("ckpts/"):
            repo, relative = main_repo, checkpoint
        else:
            owner, repo_name, relative = checkpoint.split("/", 2)
            repo = f"{owner}/{repo_name}"
        if repo not in revisions:
            revisions[repo] = api.model_info(repo).sha
        local_dir = root / "releases" / repo.replace("/", "--") / revisions[repo]
        for extension in (".json", ".safetensors"):
            hf_hub_download(repo, relative + extension, revision=revisions[repo], local_dir=local_dir)
        paths[name] = str(local_dir / relative)

    dino_repo = args["image_cond_model"]["args"]["model_name"]
    revisions[dino_repo] = api.model_info(dino_repo).sha
    dino_path = root / "releases" / dino_repo.replace("/", "--") / revisions[dino_repo]
    snapshot_download(dino_repo, revision=revisions[dino_repo], local_dir=dino_path,
                      allow_patterns=["*.json", "*.safetensors"])
    # Save only after every dependency is present. No RMBG checkpoint is downloaded.
    manifest = {"upstreamCommit": UPSTREAM_COMMIT, "revisions": revisions,
                "models": paths, "imageConditioningPath": str(dino_path), "pipelineArgs": args}
    pending = root / "manifest.pending.json"
    pending.write_text(json.dumps(manifest, indent=2))
    pending.replace(manifest_path)
    volume.commit()
    print(json.dumps({"prepared": True, "revisions": revisions}))


@app.local_entrypoint()
def main(trellis_revision: str = "main"):
    download.remote(trellis_revision)
