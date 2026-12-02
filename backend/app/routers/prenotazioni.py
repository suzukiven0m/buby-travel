from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException
from psycopg2 import sql

from .. import schemas as s
from ..db import (
    Al,
    Conn,
    Dal,
    Page,
    PageSize,
    filtri_date,
    filtro,
    paginata,
    query,
    tabella,
    una,
)

router = APIRouter(prefix="/api", tags=["prenotazioni"])

Stato = Literal["confermata", "cancellata", "no-show"]


@router.get("/prenotazioni", response_model=s.Pagina[s.Prenotazione])
def prenotazioni(
    conn: Conn,
    struttura_id: str | None = None,
    dal: date | None = Dal,
    al: date | None = Al,
    stato: Stato | None = None,
    canale: str | None = None,
    tipologia: str | None = None,
    page: int = Page,
    page_size: int = PageSize,
):
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    filtri_date("check_in", dal, al, where, params)
    filtro("stato", stato, where, params)
    filtro("canale", canale, where, params)
    filtro("tipologia", tipologia, where, params)
    return paginata(conn, tabella("prenotazioni"), where, params, "check_in DESC, id_prenotazione", page, page_size)


@router.get("/prenotazioni/{id_prenotazione}", response_model=s.PrenotazioneDettaglio)
def prenotazione(conn: Conn, id_prenotazione: str):
    row = una(
        conn,
        sql.SQL("SELECT * FROM {} WHERE id_prenotazione = %s").format(tabella("prenotazioni")),
        [id_prenotazione],
    )
    if row is None:
        raise HTTPException(404, "Prenotazione non trovata")
    row["recensioni"] = query(
        conn,
        sql.SQL("SELECT * FROM {} WHERE id_prenotazione = %s ORDER BY data_recensione").format(tabella("v_recensioni")),
        [id_prenotazione],
    )
    return row
