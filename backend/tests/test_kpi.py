"""KPI: i valori dell'API devono coincidere con query SQL dirette sul DW."""

PERIODO = {"dal": "2025-06-01", "al": "2025-08-31"}


def test_occupazione_vs_sql(client, dw):
    j = client.get("/api/kpi/occupazione", params={"struttura_id": "S01", "granularita": "mese", **PERIODO}).json()
    cur = dw.cursor()
    cur.execute(
        """
        SELECT count(*), SUM(camere_disponibili), SUM(camere_occupate), SUM(ricavo_camere_eur),
               ROUND(100.0 * SUM(camere_occupate) / SUM(camere_disponibili), 2),
               ROUND(SUM(ricavo_camere_eur) / SUM(camere_occupate), 2),
               ROUND(SUM(ricavo_camere_eur) / SUM(camere_disponibili), 2)
        FROM occupazione_giornaliera
        WHERE id_struttura = 'S01' AND data BETWEEN %s AND %s
        """,
        (PERIODO["dal"], PERIODO["al"]),
    )
    giorni, disp, occ, ricavo, tasso, adr, revpar = cur.fetchone()
    r = j["riepilogo"]
    assert r["giorni"] == giorni
    assert r["camere_disponibili"] == disp
    assert r["camere_occupate"] == occ
    assert r["ricavo_camere_eur"] == float(ricavo)
    assert r["tasso_occupazione_pct"] == float(tasso)
    assert r["adr_eur"] == float(adr)
    assert r["revpar_eur"] == float(revpar)
    # la serie mensile deve quadrare con il riepilogo
    assert len(j["serie"]) == 3
    assert sum(p["camere_occupate"] for p in j["serie"]) == occ
    assert sum(p["giorni"] for p in j["serie"]) == giorni


def test_occupazione_granularita(client):
    g = client.get("/api/kpi/occupazione", params={"struttura_id": "S01", "granularita": "giorno", **PERIODO}).json()
    assert len(g["serie"]) == g["riepilogo"]["giorni"] == 92
    assert client.get("/api/kpi/occupazione?granularita=xxx").status_code == 422
    assert client.get("/api/kpi/occupazione?dal=2025-08-01&al=2025-07-01").status_code == 422


def test_domanda_vs_sql(client, dw):
    j = client.get("/api/kpi/domanda?struttura_id=S01").json()
    cur = dw.cursor()
    cur.execute(
        """
        SELECT count(*), count(*) FILTER (WHERE cancellata),
               SUM(notti) FILTER (WHERE NOT cancellata),
               SUM(importo_totale_eur) FILTER (WHERE NOT cancellata),
               ROUND(AVG(lead_time_giorni), 2)
        FROM prenotazioni WHERE id_struttura = 'S01'
        """
    )
    n, canc, notti, importo, lead = cur.fetchone()
    r = j["riepilogo"]
    assert r["num_prenotazioni"] == n
    assert r["num_cancellate"] == canc
    assert r["notti_totali"] == notti
    assert r["importo_totale_eur"] == float(importo)
    assert r["lead_time_medio_giorni"] == float(lead)
    assert r["prezzo_medio_notte_eur"] == round(float(importo) / notti, 2)
    # i mix devono sommare al totale
    assert sum(m["num_prenotazioni"] for m in j["mix_canale"]) == n
    assert sum(m["num_prenotazioni"] for m in j["mix_paese"]) == n
    assert sum(m["num_prenotazioni"] for m in j["mix_trattamento"]) == n
    assert abs(sum(m["quota_pct"] for m in j["mix_canale"]) - 100) < 0.1


def test_reputazione(client, dw):
    j = client.get("/api/kpi/reputazione").json()
    cur = dw.cursor()
    cur.execute("SELECT count(*), ROUND(AVG(voto_10), 2) FROM v_recensioni")
    n, voto = cur.fetchone()
    assert j["riepilogo"]["num_recensioni"] == n == 270
    assert j["riepilogo"]["voto_medio"] == float(voto)
    # i breakdown devono sommare al totale
    assert sum(p["num_recensioni"] for p in j["per_struttura"]) == n
    assert sum(p["num_recensioni"] for p in j["per_piattaforma"]) == n
    assert sum(f["num_recensioni"] for f in j["fasce"]) == n
    assert j["serie"]
