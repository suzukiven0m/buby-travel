#!/usr/bin/env python3
"""Rigenera data/recensioni.csv nel formato nuovo (con id_prenotazione).

Il vecchio CSV non aveva il legame con la prenotazione: qui ogni recensione
viene collegata a una prenotazione REALE della stessa struttura, con soggiorno
nel mese dichiarato e recensione scritta dopo il check-out (0-365 giorni).
Testi, titoli, date e voti originali non vengono modificati: si aggiunge solo
il legame e si normalizza il formato (voto "4/5", date ISO).

Solo stdlib: python rigenera_recensioni.py
Se un controllo fallisce lo script si ferma e stampa le righe problematiche.
"""
import csv
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"
GIORNI_MAX = 365  # come GIORNI_MAX_RECENSIONE in config.py

# Varianti dei nomi struttura nei CSV -> id_struttura.
# Include gli alias di config.STRUTTURE_ALIASES e le forme estese dei file demo.
VARIANTI = {
    "hotel riva del lago": "S01", "riva del lago": "S01", "hrl": "S01", "hotel riva lago": "S01",
    "hotel belvedere": "S02", "belvedere": "S02", "hotel belvedere stresa": "S02", "belvedere stresa": "S02",
    "residence le palme": "S03", "le palme": "S03", "res. le palme": "S03", "le palme cannobio": "S03",
    "hotel cime bianche": "S04", "cime bianche": "S04", "hotel c. bianche": "S04", "cime bianche bardonecchia": "S04",
    "chalet alpino": "S05", "alpino": "S05", "chalet alpino limone": "S05",
    "hotel monte rosa": "S06", "monte rosa": "S06", "hotel m. rosa": "S06", "monte rosa macugnaga": "S06",
}
STATI_NON_VALIDI = {"cancellata", "no-show", "annullata", "noshow", "no show"}
MESI = {"gennaio": 1, "febbraio": 2, "marzo": 3, "aprile": 4, "maggio": 5, "giugno": 6,
        "luglio": 7, "agosto": 8, "settembre": 9, "ottobre": 10, "novembre": 11, "dicembre": 12}
FORMATI_DATA = ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%d/%m/%Y", "%d-%m-%y")


def parse_data(s):
    for f in FORMATI_DATA:
        try:
            return datetime.strptime(s.strip(), f).date()
        except ValueError:
            pass
    return None


def parse_periodo(s):
    """'01/2025', '2025-01', 'dicembre 2024', 'dic 2024' -> (anno, mese)."""
    s = s.strip().lower()
    m = re.fullmatch(r"(\d{1,2})/(\d{4})", s)
    if m:
        return int(m[2]), int(m[1])
    m = re.fullmatch(r"(\d{4})-(\d{1,2})", s)
    if m:
        return int(m[1]), int(m[2])
    m = re.fullmatch(r"([a-z]+)\.?\s+(\d{4})", s)
    if m:
        nome, anno = m[1], int(m[2])
        mese = MESI.get(nome) or next((v for k, v in MESI.items() if k[:3] == nome[:3]), None)
        if mese:
            return anno, mese
    return None


def fine_mese(anno, mese):
    return date(anno + 1, 1, 1) - timedelta(days=1) if mese == 12 else date(anno, mese + 1, 1) - timedelta(days=1)


def leggi(nome):
    try:
        with open(DATA / nome, newline="", encoding="utf-8") as f:
            return list(csv.DictReader(f))
    except OSError as e:
        sys.exit(f"Errore leggendo {DATA / nome}: {e}")


def main():
    oggi = date.today()
    canon = {r["id_struttura"]: r["nome"] for r in leggi("strutture.csv")}

    pren = []
    for r in leggi("prenotazioni.csv"):
        sid = VARIANTI.get(r["struttura"].strip().lower())
        assert sid, f"prenotazione {r['id_prenotazione']}: struttura sconosciuta {r['struttura']!r}"
        ci, co = parse_data(r["check_in"]), parse_data(r["check_out"])
        assert ci and co, f"prenotazione {r['id_prenotazione']}: date illeggibili {r['check_in']!r} {r['check_out']!r}"
        pren.append({"id": r["id_prenotazione"].strip(), "sid": sid, "ci": ci, "co": co,
                     "stato": r["stato"].strip().lower()})
    per_sid = {}
    for p in pren:
        if p["stato"] not in STATI_NON_VALIDI:
            per_sid.setdefault(p["sid"], []).append(p)

    vecchie = leggi("recensioni.csv")
    assert "id_prenotazione" not in vecchie[0], "recensioni.csv è già nel formato nuovo: niente da fare."
    usate = set()          # coppie (id_prenotazione, piattaforma) già assegnate
    nuove, problemi, gaps = [], [], []
    for r in vecchie:
        rid = r["id_recensione"].strip()
        sid = VARIANTI.get(r["struttura"].strip().lower())
        d = parse_data(r["data_recensione"])
        periodo = parse_periodo(r["periodo_soggiorno"])
        if not (sid and d and periodo):
            problemi.append(f"{rid}: struttura/data/periodo illeggibili ({r['struttura']!r}, "
                            f"{r['data_recensione']!r}, {r['periodo_soggiorno']!r})")
            continue
        anno, mese = periodo
        m_inizio, m_fine = date(anno, mese, 1), fine_mese(anno, mese)
        candidati = [p for p in per_sid.get(sid, [])
                     if p["co"] <= d <= p["co"] + timedelta(days=GIORNI_MAX)
                     and d >= p["ci"]
                     and m_inizio <= p["co"] and p["ci"] <= m_fine]
        candidati.sort(key=lambda p: (-p["co"].toordinal(), p["id"]))
        liberi = [p for p in candidati if (p["id"], r["piattaforma"]) not in usate]
        if not liberi:
            problemi.append(f"{rid}: nessuna prenotazione compatibile libera ({len(candidati)} candidate)")
            continue
        p = liberi[0]
        usate.add((p["id"], r["piattaforma"]))
        gaps.append((d - p["co"]).days)
        assert re.fullmatch(r"[01]-\d+", r["scala"].strip()), f"{rid}: scala inattesa {r['scala']!r}"
        nuove.append({
            "id_recensione": rid,
            "id_prenotazione": p["id"],
            "data_recensione": d.isoformat(),
            "voto": f"{r['punteggio'].strip()}/{r['scala'].strip().split('-')[1]}",
            "piattaforma": r["piattaforma"],
            "titolo": r["titolo"],
            "testo": r["testo"],
            "struttura": canon[sid],
            "periodo_soggiorno": r["periodo_soggiorno"],
            "tipo_viaggio": r["tipo_viaggio"],
            "paese": r["paese"],
            "lingua": r["lingua"],
            "risposta_direzione": r["risposta_direzione"],
            "autore": r["autore"],
        })

    # Self-check: tutto assegnato, id unici, nessuna data futura, testi invariati.
    if problemi:
        print("PROBLEMI:", *problemi, sep="\n  ")
        sys.exit(1)
    assert len(nuove) == len(vecchie), f"matchate {len(nuove)}/{len(vecchie)}"
    ids = [r["id_recensione"] for r in nuove]
    assert len(set(ids)) == len(ids), "id_recensione duplicati"
    assert all(date.fromisoformat(r["data_recensione"]) <= oggi for r in nuove), "date future"
    originali = {r["id_recensione"]: r for r in vecchie}
    for r in nuove:
        o = originali[r["id_recensione"]]
        assert r["titolo"] == o["titolo"] and r["testo"] == o["testo"], f"{r['id_recensione']}: testo modificato"

    colonne = ["id_recensione", "id_prenotazione", "data_recensione", "voto", "piattaforma",
               "titolo", "testo", "struttura", "periodo_soggiorno", "tipo_viaggio", "paese",
               "lingua", "risposta_direzione", "autore"]
    try:
        with open(DATA / "recensioni.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=colonne, lineterminator="\n")
            w.writeheader()
            w.writerows(nuove)
    except OSError as e:
        sys.exit(f"Errore scrivendo {DATA / 'recensioni.csv'}: {e}")

    gaps.sort()
    print(f"OK: {len(nuove)}/{len(vecchie)} recensioni collegate a una prenotazione reale.")
    print(f"Giorni dopo il check-out: min {gaps[0]}, mediana {gaps[len(gaps)//2]}, max {gaps[-1]}.")
    for sid in sorted(canon):
        n = sum(1 for r in nuove if r["struttura"] == canon[sid])
        print(f"  {sid} {canon[sid]}: {n}")


if __name__ == "__main__":
    main()
