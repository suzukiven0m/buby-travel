from datetime import date

from fastapi import APIRouter, HTTPException
from psycopg2 import sql

from .. import schemas as s
from ..db import Anno, Conn, filtri_date, filtro, intervallo, lista, query, tabella, una

router = APIRouter(prefix="/api", tags=["anagrafiche"])


@router.get("/strutture", response_model=list[s.Struttura])
def strutture(conn: Conn, area: str | None = None):
    where, params = [], []
    filtro("area", area, where, params)
    return lista(conn, tabella("strutture"), where, params, "id_struttura")


@router.get("/strutture/{id_struttura}", response_model=s.StrutturaDettaglio)
def struttura(id_struttura: str, conn: Conn):
    row = una(conn, sql.SQL("SELECT * FROM {} WHERE id_struttura = %s").format(tabella("strutture")), [id_struttura])
    if row is None:
        raise HTTPException(404, "Struttura non trovata")
    row["camere"] = lista(conn, tabella("camere"), [sql.SQL("id_struttura = %s")], [id_struttura], "tipologia")
    row["periodi_apertura"] = lista(
        conn, tabella("periodi_apertura"), [sql.SQL("id_struttura = %s")], [id_struttura], "inizio_mm_gg"
    )
    return row


@router.get("/camere", response_model=list[s.Camera])
def camere(conn: Conn, struttura_id: str | None = None):
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    return lista(conn, tabella("camere"), where, params, "id_struttura, tipologia")


@router.get("/canali", response_model=list[s.Canale])
def canali(conn: Conn):
    return lista(conn, tabella("canali"), [], [], "canale")


@router.get("/promozioni", response_model=list[s.Promozione])
def promozioni(conn: Conn):
    q = sql.SQL("""
        SELECT p.codice_promo, p.descrizione, p.sconto_pct,
               COALESCE(array_agg(pc.canale ORDER BY pc.canale) FILTER (WHERE pc.canale IS NOT NULL), '{{}}') AS canali
        FROM {} p LEFT JOIN {} pc ON pc.codice_promo = p.codice_promo
        GROUP BY p.codice_promo, p.descrizione, p.sconto_pct
        ORDER BY p.codice_promo
    """).format(tabella("promozioni"), tabella("promozioni_canali"))
    return query(conn, q)


@router.get("/listino", response_model=list[s.Listino])
def listino(
    conn: Conn,
    struttura_id: str | None = None,
    tipologia: str | None = None,
    dal: date | None = None,
    al: date | None = None,
):
    """Tariffe valide nel periodo: sovrapposizione con [dal, al]."""
    intervallo(dal, al)
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    filtro("tipologia", tipologia, where, params)
    filtri_date("data_inizio", None, al, where, params)  # data_inizio <= al
    if dal:
        where.append(sql.SQL("data_fine >= %s"))
        params.append(dal)
    return lista(conn, tabella("listino"), where, params, "id_struttura, tipologia, data_inizio")


@router.get("/stagionalita", response_model=list[s.Stagionalita])
def stagionalita(
    conn: Conn,
    area: str | None = None,
    anno: int | None = Anno,
):
    where, params = [], []
    filtro("area", area, where, params)
    if anno:
        where.append(sql.SQL("data_inizio <= make_date(%s, 12, 31) AND data_fine >= make_date(%s, 1, 1)"))
        params += [anno, anno]
    return lista(conn, tabella("stagionalita"), where, params, "area, data_inizio")


@router.get("/eventi", response_model=list[s.Evento])
def eventi(
    conn: Conn,
    area: str | None = None,
    dal: date | None = None,
    al: date | None = None,
):
    """Eventi sovrapposti al periodo [dal, al]."""
    intervallo(dal, al)
    where, params = [], []
    filtro("area", area, where, params)
    filtri_date("data_inizio", None, al, where, params)
    if dal:
        where.append(sql.SQL("data_fine >= %s"))
        params.append(dal)
    return lista(conn, tabella("eventi"), where, params, "data_inizio, evento")
