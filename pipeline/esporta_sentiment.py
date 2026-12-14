"""Esporta i risultati del sentiment dal database in data/sentiment_precalcolato.json.
Quel file va su git (qualche centinaio di KB): chi non ha torch né il servizio carica lo stesso il sentiment.

Si lancia dopo un run della pipeline con il modello (o il servizio):
    python esporta_sentiment.py
Prende solo le recensioni che hanno già il sentiment nel database.
"""
import json
import os
from datetime import datetime

from config import DB_SCHEMA, SENTIMENT_PRECALCOLATO, get_connection


def main():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            # pi-lens-ignore: S608 — DB_SCHEMA è una costante d'ambiente fidata, non input utente
            cur.execute(f"""
                SELECT r.testo, r.sentiment, r.sentiment_confidenza, r.sentiment_metodo, r.sentiment_frasi,
                       r.sentiment_testo_intero,
                       coalesce(json_agg(json_build_object(
                           'categoria', m.categoria, 'sentiment', m.sentiment,
                           'score_categoria', m.score_categoria, 'score_sentiment', m.score_sentiment,
                           'citazione', m.citazione, 'regola', m.da_regola) ORDER BY m.n_motivo)
                           FILTER (WHERE m.id_recensione IS NOT NULL), '[]')
                FROM {DB_SCHEMA}.recensioni r
                LEFT JOIN {DB_SCHEMA}.recensioni_motivi m USING (id_recensione)
                WHERE r.testo IS NOT NULL AND r.sentiment IS NOT NULL
                GROUP BY r.id_recensione
                ORDER BY r.id_recensione""")
            righe = cur.fetchall()
    finally:
        conn.close()

    # stesso formato dei risultati di sentiment.py (chiavi usate da fonte_sentiment.py)
    risultati = {}
    for testo, sent, conf, metodo, frasi, intero, motivi in righe:
        for m in motivi:
            for k in ("score_categoria", "score_sentiment"):
                m[k] = float(m[k]) if m[k] is not None else None
        risultati[testo] = {"sentiment": sent, "score": float(conf), "metodo": metodo,
                            "sentiment_frasi": frasi, "sentiment_testo": intero, "motivi": motivi}

    contenuto = json.dumps({"creato_il": datetime.now().isoformat(timespec="seconds"), "testi": len(risultati),
                            "risultati": risultati}, ensure_ascii=False, indent=1, sort_keys=True)
    # atomico come sentiment.salva_sicuro, ma inline: importare sentiment porterebbe torch, che qui non serve
    tmp = SENTIMENT_PRECALCOLATO + ".tmp"
    # pi-lens-ignore: unchecked-throwing-call-python
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(contenuto)
    os.replace(tmp, SENTIMENT_PRECALCOLATO)
    print(f"Scritti {len(risultati)} risultati in {SENTIMENT_PRECALCOLATO}")


if __name__ == "__main__":
    main()
