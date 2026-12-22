---
title: Buby Sentiment
emoji: 🏨
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

# Servizio sentiment Buby Travel

Space Docker che ospita il servizio sentiment della pipeline (`servizio_sentiment.py` +
`sentiment.py` + modello addestrato v6). L'inferenza gira qui (cpu-basic, 16 GB), non in locale:
`pipeline/fonte_sentiment.py` lo chiama via HTTP come fonte primaria.

## Endpoint

- `GET /salute` → stato, `modello_addestrato` (true se il modello addestrato v6 è caricato), `cartella_modello`.
- `POST /analizza` → `{"testi": [...]}` → `{"risultati": {testo: risultato}}`.
  Gated da `X-API-Key` se `SENTIMENT_SERVICE_KEY` è impostata (Space **pubblico** + key).

## Configurazione (variabili/secret dello Space)

- `SENTIMENT_SERVICE_KEY`: secret, chiave per `/analizza` (impostata da `deploy_space.py`).
- `SENTIMENT_MODEL_FT=/app/modelli`: path assoluto del modello addestrato v6 nel container (scaricato in build da Hugging Face).
- `HF_HOME=/app/hf_cache`: base models pre-baked a build time.

## Deploy

`HF_TOKEN=<write> python ai/deploy_space.py` (dal repo principale). Richiede piano **PRO**
per creare uno Space `cpu-basic`. Il token write serve solo all'upload una-tantum; a runtime
basta un token read. Il modello v6 si scarica in build da Hugging Face, mai nel repo principale.

## Cold start

Gli Space `cpu-basic` vanno in sleep dopo inattività → wake di minuti. La demo (Reputazione,
Inbox) legge il DW/DB, non questo Space: lo Space serve solo al batch `ai/classifica.py`.
