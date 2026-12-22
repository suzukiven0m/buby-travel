"""Deploy del servizio sentiment come HF Space Docker (pubblico + SENTIMENT_SERVICE_KEY).

Richiede: piano HF PRO (per creare uno Space cpu-basic) e un token WRITE in HF_TOKEN.
Il token write serve solo all'upload una-tantum; a runtime basta un token read.

    HF_TOKEN=hf_xxx python ai/deploy_space.py

Cosa fa: crea lo Space col solo codice (Dockerfile + README + i .py della pipeline;
il Dockerfile scarica il modello v6 da Hugging Face in build), imposta hardware
cpu-basic e il secret SENTIMENT_SERVICE_KEY.
Stampa l'URL dello Space e la chiave da mettere in backend/.env (SENTIMENT_SERVICE_URL/KEY).
"""
import os
import secrets
import shutil
import sys
import tempfile
from pathlib import Path

from huggingface_hub import HfApi, SpaceHardware, upload_folder

ROOT = Path(__file__).resolve().parent.parent
SPACE_DIR = ROOT / "ai" / "space"
PIPELINE = ROOT / "pipeline"
CODICE = ["servizio_sentiment.py", "sentiment.py", "config.py", "fonte_sentiment.py"]
SPACE_NAME = os.getenv("HF_SPACE_NAME", "buby-sentiment")


def main() -> int:
    token = os.getenv("HF_TOKEN", "")
    if not token:
        print("Manca HF_TOKEN (write). Es: HF_TOKEN=hf_xxx python ai/deploy_space.py", file=sys.stderr)
        return 1
    for f in CODICE:
        if not (PIPELINE / f).exists():
            print(f"Manca pipeline/{f}", file=sys.stderr)
            return 1

    api = HfApi(token=token)
    user = api.whoami()["name"]

    # Space: solo codice. Il Dockerfile scarica il modello v6 da Hugging Face in build.
    repo_id = f"{user}/{SPACE_NAME}"
    print(f"Repo Space: {repo_id} (pubblico, sdk docker)")
    api.create_repo(repo_id, repo_type="space", space_sdk="docker", private=False, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        stage = Path(tmp)
        shutil.copy(SPACE_DIR / "Dockerfile", stage / "Dockerfile")
        shutil.copy(SPACE_DIR / "README.md", stage / "README.md")
        for f in CODICE:
            shutil.copy(PIPELINE / f, stage / f)
        upload_folder(folder_path=str(stage), repo_id=repo_id, repo_type="space",
                      commit_message="Servizio sentiment: codice + Dockerfile")

    api.request_space_hardware(repo_id, hardware=SpaceHardware.CPU_BASIC)
    key = os.getenv("SENTIMENT_SERVICE_KEY") or secrets.token_urlsafe(32)
    api.add_space_secret(repo_id, key="SENTIMENT_SERVICE_KEY", value=key)

    url = f"https://{user}-{SPACE_NAME}.hf.space"
    print("\nDeploy avviato. La build HF scarica i base models e il modello v6 (qualche minuto).")
    print(f"URL: {url}")
    print("In backend/.env (e nell'env del batch ai/classifica.py):")
    print(f"  SENTIMENT_SERVICE_URL={url}")
    print(f"  SENTIMENT_SERVICE_KEY={key}")
    print(f"Verifica: curl {url}/salute  ->  modello_addestrato=true")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
