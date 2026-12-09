from datetime import date
from typing import Literal

from fastapi import APIRouter
from psycopg2 import sql

from .. import schemas as s
from ..db import Al, Conn, Dal, filtri_date, filtro, query, tabella, una

router = APIRouter(prefix="/api/kpi", tags=["kpi"])

Granularita = Literal["giorno", "mese"]
_TRUNC = {"giorno": "day", "mese": "month"}

# Metriche ponderate: tasso = Σ occupate / Σ disponibili, ADR = Σ ricavo / Σ occupate.
_METRICHE_OCC = sql.SQL("""
    count(*) AS giorni,
    COALESCE(SUM(camere_disponibili), 0) AS camere_disponibili,
    COALESCE(SUM(camere_occupate), 0) AS camere_occupate,
    COALESCE(SUM(camere_fuori_servizio), 0) AS camere_fuori_servizio,
    ROUND(100.0 * SUM(camere_occupate) / NULLIF(SUM(camere_disponibili), 0), 2) AS tasso_occupazione_pct,
    COALESCE(SUM(ricavo_camere_eur), 0) AS ricavo_camere_eur,
    ROUND(SUM(ricavo_camere_eur) / NULLIF(SUM(camere_occupate), 0), 2) AS adr_eur,
    ROUND(SUM(ricavo_camere_eur) / NULLIF(SUM(camere_disponibili), 0), 2) AS revpar_eur,
    COALESCE(SUM(arrivi), 0) AS arrivi,
    COALESCE(SUM(partenze), 0) AS partenze,
    COALESCE(SUM(ospiti_presenti), 0) AS ospiti_presenti
""")


def _cond(where):
    return sql.SQL(" WHERE ") + sql.SQL(" AND ").join(where) if where else sql.SQL("")


@router.get("/occupazione", response_model=s.OccupazioneKpi)
def occupazione(
    conn: Conn,
    struttura_id: str | None = None,
    dal: date | None = Dal,
    al: date | None = Al,
    granularita: Granularita = "mese",
):
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    filtri_date("data", dal, al, where, params)
    frm, cond = tabella("occupazione_giornaliera"), _cond(where)
    riepilogo = una(
        conn,
        sql.SQL("SELECT {m} FROM {frm}{cond}").format(m=_METRICHE_OCC, frm=frm, cond=cond),
        params,
    )
    serie = query(
        conn,
        sql.SQL("SELECT date_trunc(%s, data)::date AS periodo, {m} FROM {frm}{cond} GROUP BY 1 ORDER BY 1").format(
            m=_METRICHE_OCC, frm=frm, cond=cond
        ),
        [_TRUNC[granularita], *params],
    )
    return {"riepilogo": riepilogo, "serie": serie}


@router.get("/reputazione", response_model=s.ReputazioneKpi)
def reputazione(
    conn: Conn,
    struttura_id: str | None = None,
    dal: date | None = Dal,
    al: date | None = Al,
    granularita: Granularita = "mese",
):
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    filtri_date("data_recensione", dal, al, where, params)
    frm, cond = tabella("v_recensioni"), _cond(where)
    riepilogo = una(
        conn,
        sql.SQL(
            "SELECT count(*) AS num_recensioni, count(voto_10) AS num_con_voto,"
            " ROUND(AVG(voto_10), 2) AS voto_medio FROM {frm}{cond}"
        ).format(frm=frm, cond=cond),
        params,
    )
    # Fasce da 2 punti: 0-2, 2-4, ..., 8-10 (voto 10 incluso nell'ultima).
    cond_voto = _cond([*where, sql.SQL("voto_10 IS NOT NULL")])
    fasce = query(
        conn,
        sql.SQL(
            "SELECT LEAST(width_bucket(voto_10, 0, 10, 5), 5) AS b, count(*) AS num_recensioni"
            " FROM {frm}{cond} GROUP BY b ORDER BY b"
        ).format(frm=frm, cond=cond_voto),
        params,
    )
    for f in fasce:
        b = f.pop("b")
        f["fascia"] = f"{(b - 1) * 2}-{b * 2}"
    per_piattaforma = query(
        conn,
        sql.SQL(
            "SELECT piattaforma, count(*) AS num_recensioni, count(voto_10) AS num_con_voto,"
            " ROUND(AVG(voto_10), 2) AS voto_medio"
            " FROM {frm}{cond} GROUP BY piattaforma ORDER BY num_recensioni DESC, piattaforma"
        ).format(frm=frm, cond=cond),
        params,
    )
    per_struttura = query(
        conn,
        sql.SQL(
            "SELECT id_struttura, struttura, count(*) AS num_recensioni, ROUND(AVG(voto_10), 2) AS voto_medio"
            " FROM {frm}{cond} GROUP BY id_struttura, struttura ORDER BY num_recensioni DESC, id_struttura"
        ).format(frm=frm, cond=cond),
        params,
    )
    serie = query(
        conn,
        sql.SQL(
            "SELECT date_trunc(%s, data_recensione)::date AS periodo, count(*) AS num_recensioni,"
            " count(voto_10) AS num_con_voto, ROUND(AVG(voto_10), 2) AS voto_medio FROM {frm}{cond} GROUP BY 1 ORDER BY 1"
        ).format(frm=frm, cond=cond),
        [_TRUNC[granularita], *params],
    )
    return {
        "riepilogo": riepilogo,
        "fasce": fasce,
        "per_piattaforma": per_piattaforma,
        "per_struttura": per_struttura,
        "serie": serie,
    }


def _mix(conn, frm, cond, params, colonna, extra):
    """Breakdown per colonna con quota % sul totale prenotazioni del periodo."""
    return query(
        conn,
        sql.SQL(
            "SELECT {col}, count(*) AS num_prenotazioni,"
            " ROUND(100.0 * count(*) / SUM(count(*)) OVER (), 2) AS quota_pct{extra}"
            " FROM {frm}{cond} GROUP BY {col} ORDER BY num_prenotazioni DESC, {col}"
        ).format(col=sql.SQL(colonna), frm=frm, cond=cond, extra=sql.SQL(extra)),
        params,
    )


@router.get("/domanda", response_model=s.DomandaKpi)
def domanda(
    conn: Conn,
    struttura_id: str | None = None,
    dal: date | None = Dal,
    al: date | None = Al,
):
    """Conteggi su tutte le prenotazioni; importi/notti sulle non cancellate."""
    where, params = [], []
    filtro("id_struttura", struttura_id, where, params)
    filtri_date("check_in", dal, al, where, params)
    frm, cond = tabella("prenotazioni"), _cond(where)
    riepilogo = una(
        conn,
        sql.SQL("""
            SELECT count(*) AS num_prenotazioni,
                   count(*) FILTER (WHERE cancellata) AS num_cancellate,
                   ROUND(100.0 * count(*) FILTER (WHERE cancellata) / NULLIF(count(*), 0), 2) AS tasso_cancellazione_pct,
                   COALESCE(SUM(notti) FILTER (WHERE NOT cancellata), 0) AS notti_totali,
                   ROUND(AVG(notti) FILTER (WHERE NOT cancellata), 2) AS notti_medie,
                   ROUND(AVG(lead_time_giorni), 2) AS lead_time_medio_giorni,
                   COALESCE(SUM(importo_totale_eur) FILTER (WHERE NOT cancellata), 0) AS importo_totale_eur,
                   ROUND(SUM(importo_totale_eur) FILTER (WHERE NOT cancellata)
                         / NULLIF(SUM(notti) FILTER (WHERE NOT cancellata), 0), 2) AS prezzo_medio_notte_eur
            FROM {frm}{cond}
        """).format(frm=frm, cond=cond),
        params,
    )
    mix_canale = _mix(
        conn, frm, cond, params, "canale",
        ", COALESCE(SUM(notti) FILTER (WHERE NOT cancellata), 0) AS notti"
        ", COALESCE(SUM(importo_totale_eur) FILTER (WHERE NOT cancellata), 0) AS importo_eur",
    )
    mix_paese = _mix(conn, frm, cond, params, "codice_paese", "")
    mix_trattamento = _mix(conn, frm, cond, params, "codice_trattamento", "")
    return {
        "riepilogo": riepilogo,
        "mix_canale": mix_canale,
        "mix_paese": mix_paese,
        "mix_trattamento": mix_trattamento,
    }
