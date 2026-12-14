from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db import Conn, query
from .routers import (
    anagrafiche,
    guest_requests,
    kpi,
    monitoraggio,
    prenotazioni,
    recensioni,
)

app = FastAPI(
    title="Buby Travel API",
    version="0.1.0",
    description="API read-only sul data warehouse buby_travel_dw (popolato dalla pipeline del team Dati).",
)

# Dev: origini del frontend locale. Aggiungere qui l'eventuale dominio di produzione.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.include_router(anagrafiche.router)
app.include_router(prenotazioni.router)
app.include_router(recensioni.router)
app.include_router(kpi.router)
app.include_router(monitoraggio.router)
app.include_router(guest_requests.router)


@app.get("/api/health", tags=["health"])
def health(conn: Conn):
    query(conn, "SELECT 1")
    return {"status": "ok", "database": "up"}
