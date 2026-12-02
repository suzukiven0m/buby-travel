"""Accesso al database PostgreSQL (schema buby_travel_dw, popolato dalla pipeline).

Solo lettura: la connessione è impostata read-only a livello di server.
Il DB è di proprietà della pipeline: qui niente DDL né migrazioni.
"""
import os
from datetime import date
from typing import Annotated, Any

from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Query
from psycopg2 import sql
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

load_dotenv()  # backend/.env

DATABASE_URL = os.getenv("DATABASE_URL")
DB_SCHEMA = os.getenv("DB_SCHEMA", "buby_travel_dw")

_pool = None


def _get_pool():
    global _pool
    if _pool is None:
        if not DATABASE_URL:
            raise RuntimeError("DATABASE_URL non impostata: copiare backend/.env.example in backend/.env")
        _pool = ThreadedConnectionPool(
            1, 8, DATABASE_URL,
            cursor_factory=RealDictCursor,
            # read-only enforced dal server + timeout per query lunghe
            options="-c default_transaction_read_only=on -c statement_timeout=15000",
        )
    return _pool


def get_conn():
    """Dependency FastAPI: una connessione dal pool per richiesta."""
    pool = _get_pool()
    conn = pool.getconn()
    try:
        yield conn
    finally:
        conn.rollback()  # chiude la transazione di sola lettura prima di rientrare nel pool
        pool.putconn(conn)


def tabella(nome: str) -> sql.Identifier:
    return sql.Identifier(DB_SCHEMA, nome)


def query(conn, q, params=None) -> list[dict]:
    with conn.cursor() as cur:
        # pi-lens-ignore: python-sql-injection
        cur.execute(q, params)
        return cur.fetchall()


def una(conn, q, params=None) -> dict | None:
    rows = query(conn, q, params)
    return rows[0] if rows else None


# ---------------------------------------------------------------------------
# Helper condivisi dai router
# ---------------------------------------------------------------------------
def intervallo(dal: date | None, al: date | None):
    """Valida dal <= al (422 se invertiti)."""
    if dal and al and dal > al:
        raise HTTPException(422, "'dal' deve essere precedente o uguale ad 'al'")
    return dal, al


def filtri_date(colonna: str, dal: date | None, al: date | None, where: list, params: list):
    intervallo(dal, al)
    if dal:
        where.append(sql.SQL("{} >= %s").format(sql.Identifier(colonna)))
        params.append(dal)
    if al:
        where.append(sql.SQL("{} <= %s").format(sql.Identifier(colonna)))
        params.append(al)


def filtro(colonna: str, valore, where: list, params: list):
    """Aggiunge un filtro di uguaglianza se il valore è valorizzato."""
    if valore is not None:
        where.append(sql.SQL("{} = %s").format(sql.Identifier(colonna)))
        params.append(valore)


def _cond(where: list):
    return sql.SQL(" AND ").join(where) if where else sql.SQL("TRUE")


def lista(conn, frm, where: list, params: list, ordine: str, colonne: str = "*") -> list[dict]:
    return query(
        conn,
        sql.SQL("SELECT {} FROM {} WHERE {} ORDER BY {}").format(sql.SQL(colonne), frm, _cond(where), sql.SQL(ordine)),
        params,
    )


def paginata(conn, frm, where: list, params: list, ordine: str, page: int, page_size: int, colonne: str = "*") -> dict:
    """Lista paginata: {totale, page, page_size, risultati}. frm/ordine sono SQL fidato (definito nel codice)."""
    cond = _cond(where)
    totale = query(conn, sql.SQL("SELECT count(*) AS totale FROM {} WHERE {}").format(frm, cond), params)[0]["totale"]
    risultati = query(
        conn,
        sql.SQL("SELECT {} FROM {} WHERE {} ORDER BY {} LIMIT %s OFFSET %s").format(
            sql.SQL(colonne), frm, cond, sql.SQL(ordine)
        ),
        params + [page_size, (page - 1) * page_size],
    )
    return {"totale": totale, "page": page, "page_size": page_size, "risultati": risultati}


Page = Query(1, ge=1, description="Pagina (da 1)")
PageSize = Query(50, ge=1, le=200, description="Righe per pagina (max 200)")
Dal = Query(None, description="Data inizio periodo (inclusa)")
Al = Query(None, description="Data fine periodo (inclusa)")
VotoMin = Query(None, ge=0, le=10, description="Voto minimo (0-10)")
VotoMax = Query(None, ge=0, le=10, description="Voto massimo (0-10)")
Anno = Query(None, ge=2000, le=2100, description="Anno solare")
Limit = Query(10, ge=1, le=100, description="Numero massimo di record")

# Dependency riutilizzabile: conn: Conn nelle signature delle route
Conn = Annotated[Any, Depends(get_conn)]
