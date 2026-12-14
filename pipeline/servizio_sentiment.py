"""Servizio sentiment: il modello gira qui, una volta sola, e gli altri lo chiamano via HTTP.
Così torch e il modello addestrato servono solo sulla macchina che fa girare il servizio.

Avvio (dalla cartella pipeline, con requirements-servizio.txt installati):
    uvicorn servizio_sentiment:app --host 0.0.0.0 --port 8003

Endpoint:
    GET  /salute    -> stato del servizio
    POST /analizza  -> {"testi": [...]} -> {"risultati": {testo: risultato}}
Se SENTIMENT_SERVICE_KEY è impostata, le chiamate devono mandare l'header X-API-Key.
"""
import threading
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

import sentiment as sa
from config import SENTIMENT_SERVICE_KEY

MAX_TESTI = 200   # testi per chiamata
MAX_CARATTERI = 5000   # per testo

# la cache è un file solo: un'analisi alla volta
blocco = threading.Lock()


@asynccontextmanager
async def avvio(app):
    sa.carica_modelli()   # i modelli si caricano all'avvio, non alla prima richiesta
    yield


app = FastAPI(title="Servizio sentiment Buby Travel", lifespan=avvio)


class Richiesta(BaseModel):
    testi: list[str] = Field(min_length=1, max_length=MAX_TESTI)


def controlla_chiave(x_api_key: str = Header(default="")):
    if SENTIMENT_SERVICE_KEY and x_api_key != SENTIMENT_SERVICE_KEY:
        raise HTTPException(status_code=401, detail="chiave mancante o sbagliata")


@app.get("/salute")
def salute():
    return {"stato": "ok", "modelli_caricati": sa._MODELLI_CARICATI,
            "modello_addestrato": sa.USA_FT, "cartella_modello": str(sa.MODELLO_FT)}


@app.post("/analizza", dependencies=[Depends(controlla_chiave)])
def analizza(richiesta: Richiesta):
    if any(len(t) > MAX_CARATTERI for t in richiesta.testi):
        raise HTTPException(status_code=422, detail=f"testo più lungo di {MAX_CARATTERI} caratteri")
    with blocco:
        # stessa funzione della pipeline: i testi già visti escono dalla cache
        risultati = sa.analizza_recensioni(richiesta.testi, log=print)
    return {"risultati": risultati}
