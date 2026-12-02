from fastapi import APIRouter
from psycopg2 import sql

from .. import schemas as s
from ..db import Conn, Limit, Page, PageSize, filtro, lista, paginata, query
from ..db import tabella as tab

router = APIRouter(prefix="/api/monitoraggio", tags=["monitoraggio"])


@router.get("/runs", response_model=list[s.PipelineRun])
def runs(conn: Conn, limit: int = Limit):
    """Ultime esecuzioni della pipeline, dalla più recente."""
    return query(
        conn,
        sql.SQL("SELECT * FROM {} ORDER BY ts DESC, id DESC LIMIT %s").format(tab("pipeline_runs")),
        [limit],
    )


@router.get("/scarti", response_model=s.ScartiPagina)
def scarti(
    conn: Conn,
    tabella: str | None = None,
    fonte: str | None = None,
    page: int = Page,
    page_size: int = PageSize,
):
    """Record scartati dalla pipeline: conteggi per motivo + dettaglio paginato."""
    where, params = [], []
    filtro("tabella", tabella, where, params)
    filtro("fonte", fonte, where, params)
    frm = tab("scarti")
    cond = sql.SQL(" WHERE ") + sql.SQL(" AND ").join(where) if where else sql.SQL("")
    per_motivo = query(
        conn,
        sql.SQL("SELECT motivo, count(*) AS num FROM {}{} GROUP BY motivo ORDER BY num DESC, motivo").format(frm, cond),
        params,
    )
    pagina = paginata(conn, frm, where, params, "scartato_il DESC, id DESC", page, page_size)
    pagina["per_motivo"] = per_motivo
    return pagina


@router.get("/fonti", response_model=list[s.FonteRiepilogo])
def fonti(conn: Conn):
    """Riepilogo prenotazioni per fonte/struttura (vista v_riepilogo_fonti)."""
    return lista(conn, tab("v_riepilogo_fonti"), [], [], "fonte, id_struttura")
