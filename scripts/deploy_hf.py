"""Deploy the committed app (git HEAD) to a Hugging Face Docker Space.

Usage:  python scripts/deploy_hf.py            (needs `pip install huggingface_hub` and `hf auth login`)

Secrets never enter the Space repo. They are sent to the Space's secret settings:
  - from .env:         FAL_KEY, RACIKILMU_PRICE_VOICE_PER_1K_CHARS, RACIKILMU_PRICE_IMAGE
  - from .env.deploy:  RACIKILMU_ACCESS_PASSWORD (made once if missing) and HF_SPACE (optional, e.g. user/racikilmu)
Both files are gitignored. Values are never printed, except the test password you share with testers.
"""
import io
import secrets
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

from huggingface_hub import HfApi

APP = Path(__file__).resolve().parent.parent
SECRET_KEYS = ["FAL_KEY", "RACIKILMU_PRICE_VOICE_PER_1K_CHARS", "RACIKILMU_PRICE_IMAGE"]
FRONT_MATTER = """---
title: RacikIlmu Studio
emoji: 📚
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
short_description: Lecturer-governed course studio (test copy)
---

"""


def read_env(p: Path) -> dict:
    out = {}
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip("'\"")
    return out


def main() -> None:
    api = HfApi()
    user = api.whoami()["name"]

    deploy_file = APP / ".env.deploy"
    deploy = read_env(deploy_file)
    if not deploy.get("RACIKILMU_ACCESS_PASSWORD"):
        deploy["RACIKILMU_ACCESS_PASSWORD"] = "racik-" + secrets.token_hex(4)
    deploy.setdefault("HF_SPACE", f"{user}/racikilmu")
    deploy_file.write_text(
        "# Deploy settings (gitignored). The password is what testers type on the sign-in page.\n"
        + "".join(f"{k}={v}\n" for k, v in deploy.items()),
        encoding="utf-8",
    )
    space = deploy["HF_SPACE"]

    env = read_env(APP / ".env")
    if not env.get("FAL_KEY"):
        sys.exit("FAL_KEY is missing in .env, so the hosted AI steps would fail. Stopping.")

    api.create_repo(space, repo_type="space", space_sdk="docker", private=False, exist_ok=True)
    for k in SECRET_KEYS:
        if env.get(k):
            api.add_space_secret(space, k, env[k])
            print(f"secret set: {k}")
    api.add_space_secret(space, "RACIKILMU_ACCESS_PASSWORD", deploy["RACIKILMU_ACCESS_PASSWORD"])
    print("secret set: RACIKILMU_ACCESS_PASSWORD")

    dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=no"], cwd=APP, capture_output=True, text=True).stdout.strip()
    if dirty:
        print("note: uncommitted changes are NOT deployed (only git HEAD is):\n" + dirty)
    head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=APP, capture_output=True, text=True, check=True).stdout.strip()
    # core.autocrlf=false keeps LF endings (the Dockerfile and shell lines need them)
    tar = subprocess.run(["git", "-c", "core.autocrlf=false", "archive", "--format=tar", "HEAD"], cwd=APP, capture_output=True, check=True).stdout

    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            t.extractall(tmp, filter="data")
        readme = Path(tmp, "README.md")
        readme.write_text(FRONT_MATTER + readme.read_text(encoding="utf-8"), encoding="utf-8")
        api.upload_folder(repo_id=space, repo_type="space", folder_path=tmp,
                          commit_message=f"Deploy {head}", delete_patterns=["*"])

    host = space.replace("/", "-").replace("_", "-").replace(".", "-").lower()
    print(f"\nDeployed {head} to https://huggingface.co/spaces/{space}")
    print(f"App URL (share this one): https://{host}.hf.space")
    print(f"Test password: {deploy['RACIKILMU_ACCESS_PASSWORD']}")


if __name__ == "__main__":
    main()
