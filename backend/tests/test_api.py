"""Test API contro il DW demo (pipeline caricata). Forma, filtri, paginazione, errori."""


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "database": "up"}


# --- anagrafiche -----------------------------------------------------------


def test_strutture(client):
    r = client.get("/api/strutture")
    assert r.status_code == 200
    dati = r.json()
    assert len(dati) == 6
    assert all({"id_struttura", "nome", "area"} <= set(s) for s in dati)
    # filtro area
    area = dati[0]["area"]
    filtrate = client.get("/api/strutture", params={"area": area}).json()
    assert filtrate and all(s["area"] == area for s in filtrate)


def test_struttura_dettaglio(client):
    r = client.get("/api/strutture/S01")
    assert r.status_code == 200
    d = r.json()
    assert d["id_struttura"] == "S01"
    assert d["camere"] and d["periodi_apertura"]
    assert client.get("/api/strutture/S99").status_code == 404


def test_camere_canali_promozioni(client):
    assert len(client.get("/api/camere").json()) == 19
    assert all(c["id_struttura"] == "S01" for c in client.get("/api/camere?struttura_id=S01").json())
    assert len(client.get("/api/canali").json()) == 7
    promo = client.get("/api/promozioni").json()
    assert len(promo) == 4
    assert all(isinstance(p["canali"], list) for p in promo)


def test_listino(client):
    tutte = client.get("/api/listino?struttura_id=S01").json()
    assert len(tutte) == 93
    # sovrapposizione periodo: agosto 2025
    agosto = client.get("/api/listino?struttura_id=S01&dal=2025-08-01&al=2025-08-31").json()
    assert agosto and len(agosto) < len(tutte)
    assert all(t["data_inizio"] <= "2025-08-31" and t["data_fine"] >= "2025-08-01" for t in agosto)
    assert client.get("/api/listino?dal=2025-08-01&al=2025-07-01").status_code == 422


def test_stagionalita_eventi(client):
    stag = client.get("/api/stagionalita?anno=2025").json()
    assert len(stag) == 31
    assert client.get("/api/stagionalita?anno=1999").status_code == 422
    assert len(client.get("/api/eventi").json()) == 8


# --- prenotazioni ----------------------------------------------------------


def test_prenotazioni_paginazione(client):
    r = client.get("/api/prenotazioni?page=1&page_size=5")
    assert r.status_code == 200
    j = r.json()
    assert {"totale", "page", "page_size", "risultati"} <= set(j)
    assert j["totale"] == 13882
    assert len(j["risultati"]) == 5
    p2 = client.get("/api/prenotazioni?page=2&page_size=5").json()
    assert {x["id_prenotazione"] for x in j["risultati"]}.isdisjoint({x["id_prenotazione"] for x in p2["risultati"]})
    assert client.get("/api/prenotazioni?page_size=0").status_code == 422
    assert client.get("/api/prenotazioni?page_size=201").status_code == 422


def test_prenotazioni_filtri(client):
    j = client.get(
        "/api/prenotazioni?struttura_id=S01&dal=2025-06-01&al=2025-06-30&stato=confermata&page_size=200"
    ).json()
    assert j["totale"] == 212
    assert all(
        p["id_struttura"] == "S01" and p["stato"] == "confermata" and "2025-06-01" <= p["check_in"] <= "2025-06-30"
        for p in j["risultati"]
    )
    canc = client.get("/api/prenotazioni?stato=cancellata&page_size=10").json()
    assert all(p["cancellata"] for p in canc["risultati"])
    assert client.get("/api/prenotazioni?stato=xxx").status_code == 422
    assert client.get("/api/prenotazioni?dal=2025-08-01&al=2025-07-01").status_code == 422


def test_prenotazione_dettaglio(client):
    pid = client.get("/api/prenotazioni?page_size=1").json()["risultati"][0]["id_prenotazione"]
    r = client.get(f"/api/prenotazioni/{pid}")
    assert r.status_code == 200
    d = r.json()
    assert d["id_prenotazione"] == pid
    assert isinstance(d["recensioni"], list)
    assert client.get("/api/prenotazioni/INESISTENTE").status_code == 404


# --- recensioni ------------------------------------------------------------


def test_recensioni(client):
    # DW demo: 270 recensioni, ognuna collegata a una prenotazione reale.
    r = client.get("/api/recensioni?page_size=5")
    assert r.status_code == 200
    j = r.json()
    assert j["totale"] == 270
    assert len(j["risultati"]) == 5
    assert client.get("/api/recensioni/INESISTENTE").status_code == 404
    assert client.get("/api/recensioni?voto_min=11").status_code == 422


# --- monitoraggio ----------------------------------------------------------


def test_monitoraggio(client):
    runs = client.get("/api/monitoraggio/runs").json()
    # SUCCESS con le dipendenze sentiment installate, PARTIAL sulla macchina demo senza torch.
    assert runs and runs[0]["status"] in {"SUCCESS", "PARTIAL"}
    assert runs[0]["sources_ok"] == 6
    if runs[0]["status"] == "PARTIAL":
        # PARTIAL è accettabile solo per il motivo dichiarato: sentiment saltato senza torch.
        assert "sentiment" in (runs[0]["errors"] or "")
    assert client.get("/api/monitoraggio/runs?limit=0").status_code == 422
    scarti = client.get("/api/monitoraggio/scarti").json()
    assert scarti["totale"] == 6
    assert sum(m["num"] for m in scarti["per_motivo"]) == scarti["totale"]
    assert client.get("/api/monitoraggio/scarti?tabella=prenotazioni").json()["totale"] == 0
    fonti = client.get("/api/monitoraggio/fonti").json()
    assert len(fonti) == 6
    assert sum(f["prenotazioni"] for f in fonti) == 13882
