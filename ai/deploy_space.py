"""Deploy del servizio sentiment come HF Space Docker (pubblico + SENTIMENT_SERVICE_KEY).

Richiede: piano HF PRO (per creare uno Space cpu-basic) e un token WRITE in HF_TOKEN.
Il token write serve solo all'upload una-tantum; a runtime basta un token read.

    HF_TOKEN=hf_xxx python ai/deploy_space.py

Cosa fa: crea un repo modello separato (pubblico) col FT v3 via git-lfs — i repo Space
hanno un cap di 1 GB sul repo, i repo modello no — poi crea lo Space col solo codice
(Dockerfile + README + i .py della pipeline; il Dockerfile scarica il FT in build),
imposta hardware cpu-basic e il secret SENTIMENT_SERVICE_KEY.
Stampa l'URL dello Space e la chiave da mettere in backend/.env (SENTIMENT_SERVICE_URL/KEY).
"""
import os
import secrets
import shutil
import sys
import tempfile
from pathlib import Path

from huggingface_hub import HfApi, SpaceHardware, upload_file, upload_folder

ROOT = Path(__file__).resolve().parent.parent
SPACE_DIR = ROOT / "ai" / "space"
PIPELINE = ROOT / "pipeline"
FT_DIR = ROOT / "ai" / "Sentiment_v1" / "modelli"
CODICE = ["servizio_sentiment.py", "sentiment.py", "config.py", "fonte_sentiment.py"]
FT_FILE = ["config.json", "model.safetensors", "tokenizer.json", "tokenizer_config.json"]
SPACE_NAME = os.getenv("HF_SPACE_NAME", "buby-sentiment")
MODEL_NAME = os.getenv("HF_MODEL_NAME", "buby-sentiment-ft")


def main() -> int:
    token = os.getenv("HF_TOKEN", "")
    if not token:
        print("Manca HF_TOKEN (write). Es: HF_TOKEN=hf_xxx python ai/deploy_space.py", file=sys.stderr)
        return 1
    for f in CODICE:
        if not (PIPELINE / f).exists():
            print(f"Manca pipeline/{f}", file=sys.stderr)
            return 1
    for f in FT_FILE:
        if not (FT_DIR / f).exists():
            print(f"Manca il modello FT: {FT_DIR / f}", file=sys.stderr)
            return 1

    api = HfApi(token=token)
    user = api.whoami()["name"]

    # FT v3 in un repo modello separato (pubblico): i repo Space hanno un cap di 1 GB,
    # i repo modello no. Flat alla root, così il Dockerfile li trova in /app/modelli.
    model_repo = f"{user}/{MODEL_NAME}"
    print(f"Repo modello: {model_repo} (pubblico)")
    api.create_repo(model_repo, repo_type="model", private=False, exist_ok=True)
    for f in FT_FILE:
        upload_file(path_or_fileobj=str(FT_DIR / f), path_in_repo=f,
                    repo_id=model_repo, repo_type="model", commit_message=f"Modello FT v3: {f}")

    # Space: solo codice. Il Dockerfile scarica il FT dal repo modello in build.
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
    print("\nDeploy avviato. La build HF scarica i base models e carica il FT (qualche minuto).")
    print(f"URL: {url}")
    print("In backend/.env (e nell'env del batch ai/classifica.py):")
    print(f"  SENTIMENT_SERVICE_URL={url}")
    print(f"  SENTIMENT_SERVICE_KEY={key}")
    print(f"Verifica: curl {url}/salute  ->  modello_addestrato=true")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
