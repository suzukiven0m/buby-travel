"""Triage dei testi ospiti su sentiment REALE: legge i CSV, chiama il servizio sentiment
(pipeline/fonte_sentiment.py: HF Space -> modello locale -> precalcolato), aggiunge l'urgenza
a regole e la categoria reale dominante, scrive JSONL + database.

Uso (dalla root del repo):
    python ai/genera_testi_demo.py     # 30 email demo (una tantum)
    python ai/classifica.py            # batch completo (300 righe)

Rilanciare è sicuro: upsert su id_testo, nessun duplicato. Con SENTIMENT_SERVICE_URL impostato
il sentiment arriva dallo Space (modello v6); senza servizio né torch si usa il precalcolato committato
(pipeline recensioni + ai/data/sentiment_precalcolato_email.json) -> riproducibile offline.

Provenienza: colonna `fonte` (servizio|modello locale|precalcolato) + `classificatore`
('sentiment-reale'). L'urgenza è un layer a REGOLE keyword (urgenza.py), NON un modello.
"""

import argparse
import csv
import json
import os
import sys
from datetime import datetime
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from psycopg2 import sql
from psycopg2.extras import Json

BASE = Path(__file__).resolve().parent          # cartella ai/
ROOT = BASE.parent                              # root del repo
DW = "buby_travel_dw"   # schema del contratto: sola lettura, per il lookup nome->id

# L'env va caricato PRIMA di importare fonte_sentiment/config (leggono os.getenv all'import).
load_dotenv(ROOT / "backend" / ".env")           # DATABASE_URL condivisa col backend
load_dotenv(BASE / ".env", override=True)         # ai/.env: servizio sentiment, JEV
sys.path.insert(0, str(ROOT / "pipeline"))        # fonte_sentiment fa 'from config import ...'
sys.path.insert(0, str(BASE))                     # urgenza, jev_client

# Import locali dopo load_dotenv/sys.path: fonte_sentiment legge l'env all'import,
# urgenza vive in ai/. E402 soppresso: devono stare dopo la preparazione del path.
# isort: off
import fonte_sentiment  # noqa: E402  # pyright: ignore[reportMissingImports] (sys.path pipeline a runtime)
from urgenza import urgenza  # noqa: E402
# isort: on


def parse_data(s):
    """Accetta dd/mm/yyyy (recensioni) e yyyy-mm-dd (richieste demo)."""
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s.strip(), fmt).date()
        except (ValueError, AttributeError):
            continue
    return None


def leggi_testi():
    """Ritorna la lista dei record da classificare, dai due CSV."""
    recensioni = ROOT / "pipeline" / "data" / "recensioni.csv"
    richieste = BASE / "data" / "richieste_demo.csv"
    if not richieste.exists():
        raise SystemExit("Manca ai/data/richieste_demo.csv: esegui prima python ai/genera_testi_demo.py")
    testi = []
    with recensioni.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            testi.append({
                "id_testo": "rec:" + r["id_recensione"],
                "tipo": "recensione",
                "struttura_nome": r["struttura"],
                "titolo": r["titolo"],
                "testo": r["testo"],
                "lingua": r["lingua"] or "it",
                "ricevuto_il": parse_data(r["data_recensione"]),
            })
    with richieste.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            testi.append({
                "id_testo": "req:" + r["id_richiesta"],
                "tipo": "richiesta",
                "struttura_nome": r.get("struttura") or None,
                "titolo": r["titolo"],
                "testo": r["testo"],
                "lingua": r["lingua"] or "it",
                "ricevuto_il": parse_data(r["ricevuto_il"]),
            })
    return testi


def categoria_dominante(x):
    """Categoria reale dominante dai motivi (12 categorie zero-shot). Vuoto -> 'altro'."""
    motivi = x.get("motivi") or []
    if not motivi:
        return "altro", 0.0
    m = max(motivi, key=lambda mm: mm.get("score_categoria") or 0.0)
    return m["categoria"], float(m.get("score_categoria") or 0.0)


def esito_da_risultato(t, x, fonte):
    """sentiment+categoria reali dal risultato, urgenza a regole. Provenienza non lossy."""
    u, cu = urgenza(t["testo"])
    cat, prob_c = categoria_dominante(x)
    return {
        "sentiment": x["sentiment"],
        "urgenza": u,
        "categoria": cat,
        "confidence": {
            "sentiment": {"label": x["sentiment"], "prob": round(float(x["score"]), 3)},
            "urgenza": {"score": u, "confidence": cu, "metodo": "regole"},
            "categoria": {"label": cat, "prob": round(prob_c, 3)},
        },
        "classificatore": "sentiment-reale",
        "fonte": fonte,
    }


UPSERT = """
INSERT INTO buby_travel_ai.testi_classificati
    (id_testo, tipo, id_struttura, titolo, testo, lingua, ricevuto_il,
     sentiment, urgenza, categoria, confidence, classificatore, fonte)
VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
ON CONFLICT (id_testo) DO UPDATE SET
    id_struttura = EXCLUDED.id_struttura,
    sentiment = EXCLUDED.sentiment,
    urgenza = EXCLUDED.urgenza,
    categoria = EXCLUDED.categoria,
    confidence = EXCLUDED.confidence,
    classificatore = EXCLUDED.classificatore,
    fonte = EXCLUDED.fonte,
    classificato_il = now()
"""


def run_batch(testi, risultati, fonte, mappa_strutture, conn):
    """Upsert idempotente. I testi non coperti dalla fonte si contano e si segnalano."""
    jsonl = ROOT / "data" / "enriched" / "testi_classificati.jsonl"
    jsonl.parent.mkdir(parents=True, exist_ok=True)
    scritte, mancanti = 0, 0
    with jsonl.open("w", encoding="utf-8") as out:
        for t in testi:
            x = risultati.get(t["testo"])   # identità per testo: i duplicati non collassano le righe
            if x is None:
                mancanti += 1
                if mancanti <= 3:
                    print(f"mancante: {t['id_testo']} non coperto dalla fonte {fonte}")
                continue
            esito = esito_da_risultato(t, x, fonte)
            id_struttura = mappa_strutture.get(t["struttura_nome"])
            riga = {**t, "id_struttura": id_struttura, **esito}
            riga.pop("struttura_nome")
            with conn.cursor() as cur:
                # pi-lens-ignore: python-sql-injection, S608 — UPSERT costante con placeholder %s parametrizzati
                cur.execute(UPSERT, (
                    riga["id_testo"], riga["tipo"], id_struttura, riga["titolo"],
                    riga["testo"], riga["lingua"], riga["ricevuto_il"],
                    esito["sentiment"], esito["urgenza"], esito["categoria"],
                    Json(esito["confidence"]), esito["classificatore"], esito["fonte"],
                ))
            out.write(json.dumps(riga, ensure_ascii=False, default=str) + "\n")
            scritte += 1
    conn.commit()
    return scritte, mancanti


def esporta_precalcolato_email(testi, risultati):
    """Export delle 30 email in un file SEPARATO (il pipeline esporta_sentiment.py riscrive
    wholesale solo le recensioni). Formato identico a pipeline/data/sentiment_precalcolato.json."""
    email = {t["testo"]: risultati[t["testo"]] for t in testi
             if t["tipo"] == "richiesta" and t["testo"] in risultati}
    out = BASE / "data" / "sentiment_precalcolato_email.json"
    contenuto = json.dumps({"creato_il": datetime.now().isoformat(timespec="seconds"),
                            "testi": len(email), "risultati": email},
                           ensure_ascii=False, indent=1, sort_keys=True)
    tmp = str(out) + ".tmp"
    # pi-lens-ignore: unchecked-throwing-call-python
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(contenuto)
    os.replace(tmp, out)
    print(f"Export precalcolato email: {len(email)} testi in {out.relative_to(ROOT)}")


def run_golden(testi):
    """Confronto con ai/data/golden_set.csv (etichettato A MANO prima di guardare l'output)."""
    golden = BASE / "data" / "golden_set.csv"
    if not golden.exists():
        raise SystemExit(
            "Manca ai/data/golden_set.csv. Protocollo: scegli 20 testi (10 recensioni + "
            "10 richieste), etichettali A MANO (colonne: id_testo,sentiment,urgenza) "
            "PRIMA di guardare l'output, poi rilancia con --golden.")
    risultati, fonte = fonte_sentiment.ottieni_risultati([t["testo"] for t in testi])
    per_id = {t["id_testo"]: t for t in testi}
    ok, tot = 0, 0
    with golden.open(encoding="utf-8") as f:
        for g in csv.DictReader(f):
            t = per_id.get(g["id_testo"])
            if t is None or t["testo"] not in risultati:
                print(f"  {g['id_testo']}: non trovato/coperto, salto")
                continue
            esito = esito_da_risultato(t, risultati[t["testo"]], fonte)
            match = (esito["sentiment"] == g["sentiment"]
                     and str(esito["urgenza"]) == g["urgenza"].strip())
            ok += match
            tot += 1
            print(f"  {g['id_testo']}: {'OK' if match else 'DIFF'} "
                  f"(atteso {g['sentiment']}/{g['urgenza']}, ottenuto {esito['sentiment']}/{esito['urgenza']})")
    pct = 100.0 * ok / tot if tot else 0.0
    print(f"concordanza: {ok}/{tot} ({pct:.0f}%) [fonte: {fonte}]")


def main():
    ap = argparse.ArgumentParser(description="Triage testi ospiti su sentiment reale (fonte_sentiment)")
    ap.add_argument("--golden", action="store_true", help="confronto con golden_set.csv")
    args = ap.parse_args()

    testi = leggi_testi()
    if args.golden:
        run_golden(testi)
        return

    risultati, fonte = fonte_sentiment.ottieni_risultati([t["testo"] for t in testi])
    print(f"Sentiment: {len(risultati)} testi distinti, fonte={fonte}")

    conn = psycopg2.connect(os.environ["DATABASE_URL"])
    try:
        with conn.cursor() as cur:
            # pi-lens-ignore: python-sql-injection, S608 — DDL letto da schema.sql fidato, non input utente
            cur.execute((BASE / "schema.sql").read_text(encoding="utf-8"))
            # Lookup nome->id: sql.Identifier compone lo schema in modo sicuro (DW è costante fidata).
            # pi-lens-ignore: sqlalchemy-execute-raw-query — falso positivo su composizione psycopg2 sql.Identifier (non concatenazione di input)
            cur.execute(sql.SQL("SELECT nome, id_struttura FROM {}.strutture").format(sql.Identifier(DW)))
            mappa_strutture = dict(cur.fetchall())
        conn.commit()
        sconosciute = sorted({t["struttura_nome"] for t in testi if t["struttura_nome"]}
                             - set(mappa_strutture))
        if sconosciute:
            n = sum(1 for t in testi if t["struttura_nome"] in sconosciute)
            print(f"attenzione: {n} recensioni con nome struttura non nel DW {sconosciute}: id_struttura NULL")
        scritte, mancanti = run_batch(testi, risultati, fonte, mappa_strutture, conn)
    finally:
        conn.close()

    # Export del precalcolato email solo quando il sentiment è appena calcolato (non da precalcolato).
    if fonte in ("servizio", "modello locale"):
        esporta_precalcolato_email(testi, risultati)

    n_rec = sum(1 for t in testi if t["tipo"] == "recensione")
    n_req = sum(1 for t in testi if t["tipo"] == "richiesta")
    print(f"{n_rec} recensioni + {n_req} richieste → {scritte} righe scritte (sentiment-reale, fonte={fonte})")
    if mancanti:
        print(f"ATTENZIONE: {mancanti} testi non coperti dalla fonte {fonte} (righe saltate)")
    print("urgenza: layer a regole keyword (non un modello); categoria: reale dominante dai motivi")


if __name__ == "__main__":
    main()
