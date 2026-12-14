from datetime import date

from fastapi import APIRouter, HTTPException
from psycopg2 import sql

from .. import schemas as s
from ..db import (
    Al,
    Conn,
    Dal,
    Page,
    PageSize,
    VotoMax,
    VotoMin,
    filtri_date,
    filtro,
    lista,
    paginata,
    tabella,
    una,
)

router = APIRouter(prefix="/api", tags=["recensioni"])


@router.get("/recensioni", response_model=s.Pagina[s.Recensione])
def recensioni(
    conn: Conn,
    struttura_id: str | None = None,
    dal: date | None = Dal,
    al: date | None = Al,
    piattaforma: str | None = None,
    voto_min: float | None = VotoMin,
    voto_max: float | None = VotoMax,
    page: int = Page,
    page_size: int = PageSize,
):
    """Recensioni dalla vista v_recensioni (con struttura e soggiorno collegati)."""
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    filtri_date("data_recensione", dal, al, where, params)
    filtro("piattaforma", piattaforma, where, params)
    if voto_min is not None:
        where.append(sql.SQL("voto_10 >= %s"))
        params.append(voto_min)
    if voto_max is not None:
        where.append(sql.SQL("voto_10 <= %s"))
        params.append(voto_max)
    return paginata(conn, tabella("v_recensioni"), where, params, "data_recensione DESC, id_recensione", page, page_size)


@router.get("/recensioni/sentiment-categorie", response_model=list[s.SentimentCategoria])
def sentiment_categorie(conn: Conn, struttura_id: str | None = None):
    """Breakdown sentiment per struttura e categoria (vista v_sentiment_categorie).

    Definita prima di /recensioni/{id_recensione} per non essere scambiata per un id.
    """
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    return lista(conn, tabella("v_sentiment_categorie"), where, params, "id_struttura, citazioni DESC, categoria")


@router.get("/recensioni/{id_recensione}", response_model=s.Recensione)
def recensione(conn: Conn, id_recensione: str):
    row = una(
        conn,
        sql.SQL("SELECT * FROM {} WHERE id_recensione = %s").format(tabella("v_recensioni")),
        [id_recensione],
    )
    if row is None:
        raise HTTPException(404, "Recensione non trovata")
    return row
