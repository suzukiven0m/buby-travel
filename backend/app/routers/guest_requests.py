"""Smart Inbox — sola lettura sul triage AI del team DA.

Legge buby_travel_ai.testi_classificati (tipo='richiesta'), schema SEPARATO dal DW
(buby_travel_dw): per questo si usa sql.Identifier esplicito, non l'helper tabella().
Niente generazione bozze né scrittura: il triage è prodotto da ai/classifica.py.
Se il triage non è ancora stato eseguito (schema/tabella assenti) -> 404, così il
frontend ricade sul mock demo etichettato.
"""
from fastapi import APIRouter, HTTPException
from psycopg2 import errors, sql

from .. import schemas as s
from ..db import Conn, query

router = APIRouter(prefix="/api", tags=["guest-requests"])

_AI = sql.Identifier("buby_travel_ai", "testi_classificati")

# Mappatura triage -> GuestRequest: id numerico dalla coda di 'req:REQ-0001'.
# Il filtro tipo='richiesta' evita collisioni con le recensioni 'rec:REC-0001'
# (stessa coda numerica, tipo diverso): senza quel filtro gli id si sovrapporrebbero.
# Stato sempre 'new' (il triage non ha workflow draft/sent), bozza sempre nulla.
_SELECT = sql.SQL("""
    SELECT CAST(COALESCE(substring(id_testo FROM '[0-9]+$'), '0') AS INTEGER) AS id,
           COALESCE(id_struttura, '') AS id_struttura,
           COALESCE(to_char(ricevuto_il, 'YYYY-MM-DD'), '') AS received_at,
           testo AS body,
           categoria AS category,
           urgenza,
           NULL::text AS draft_reply,
           'new' AS status,
           classificatore
    FROM {}
    WHERE {}
    ORDER BY ricevuto_il DESC NULLS LAST, id_testo
""")


@router.get("/guest-requests", response_model=s.GuestRequestsResponse)
def guest_requests(conn: Conn, struttura_id: str | None = None, status: str | None = None):
    """Richieste ospiti dal triage AI. Il triage non ha stati draft/sent: con
    status != 'new' la lista è vuota."""
    if status is not None and status != "new":
        return {"data": [], "meta": {"total": 0}}
    where = [sql.SQL("tipo = 'richiesta'")]
    params: list = []
    if struttura_id:
        where.append(sql.SQL("id_struttura = %s"))
        params.append(struttura_id)
    q = _SELECT.format(_AI, sql.SQL(" AND ").join(where))
    try:
        rows = query(conn, q, params)
    except (errors.UndefinedTable, errors.InvalidSchemaName) as err:
        # Tabella assente (42P01) O schema assente (3F000): su un clone fresco lo
        # schema buby_travel_ai non esiste -> InvalidSchemaName, sibling di
        # UndefinedTable (non sottoclasse). Entrambi -> 404 -> fallback demo etichettato.
        raise HTTPException(404, "Triage AI non disponibile: eseguire ai/classifica.py") from err
    return {"data": rows, "meta": {"total": len(rows)}}
