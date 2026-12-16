# Servizio sentiment Buby Travel come HF Space Docker (hardware cpu-basic, 16 GB).
# Il contesto di build è il repo Space: deploy_space.py vi copia i .py da pipeline/.
# Il FT v3 vive in un repo modello separato (suzukiven0m/buby-sentiment-ft) e viene
# scaricato in build qui sotto. Qui NON si committano duplicati.
FROM python:3.12-slim

# torch CPU wheel: evita ~2.5 GB di CUDA e il timeout di build. transformers pinned
# come pipeline/requirements-sentiment.txt (la logica del sentiment è quella, invariata).
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir \
    transformers==5.23.0 accelerate sentencepiece protobuf \
    fastapi uvicorn psycopg2-binary huggingface_hub

WORKDIR /app

# Cache HF dentro l'immagine: i 3 base models si scaricano a build time, non a ogni wake.
ENV HF_HOME=/app/hf_cache \
    SENTIMENT_MODEL_FT=/app/modelli \
    SENTIMENT_DIR=/app/risultati_sentiment \
    PYTHONUNBUFFERED=1

COPY config.py sentiment.py fonte_sentiment.py servizio_sentiment.py ./
# FT v3 dal repo modello separato (cap 1 GB sul repo Space, nessun cap sui repo modello).
# USA_FT = MODELLO_FT.exists() -> true. Il guard fa fallire la build se il modello manca.
RUN python -c "from huggingface_hub import snapshot_download as d; \
d('suzukiven0m/buby-sentiment-ft', local_dir='/app/modelli')" \
 && test -f /app/modelli/model.safetensors

# Pre-bake dei base models nell'immagine (cardiffnlp + nlptown + mDeBERTa zero-shot).
RUN python -c "from huggingface_hub import snapshot_download as d; \
d('cardiffnlp/twitter-xlm-roberta-base-sentiment'); \
d('nlptown/bert-base-multilingual-uncased-sentiment'); \
d('MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7')"

EXPOSE 7860
# Single worker, niente --workers: servizio_sentiment usa threading.Lock + cache file
# single-process; più worker corrompono la cache. 0.0.0.0 (non 127.0.0.1) per lo Space.
CMD ["uvicorn", "servizio_sentiment:app", "--host", "0.0.0.0", "--port", "7860"]
