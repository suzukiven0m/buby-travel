"""Completa il sentiment delle recensioni che nel database ce l'hanno ancora NULL
(arrivate quando il servizio era spento, o caricate col file precalcolato che non le conosceva).
Non rifà tutta la pipeline: tocca solo quelle recensioni.

    python aggiorna_sentiment.py            # un giro e basta
    python aggiorna_sentiment.py --ogni 60  # continua, un giro ogni 60 secondi

Usa la stessa fonte della pipeline: il servizio (SENTIMENT_SERVICE_URL) o il modello locale.
"""
import argparse
import time

from psycopg2.extras import execute_values

import fonte_sentiment as fs
from config import DB_SCHEMA, TABLES, get_connection

MAX_PER_GIRO = 200


def un_giro() -> int:
    """Analizza fino a MAX_PER_GIRO recensioni senza sentiment. Restituisce quante ne ha aggiornate."""
    conn = get_connection()
    try:
        with conn, conn.cursor() as cur:
            cur.execute(f"""SELECT id_recensione, testo FROM {DB_SCHEMA}.recensioni
                            WHERE testo IS NOT NULL AND btrim(testo) <> '' AND sentiment IS NULL
                            ORDER BY data_recensione, id_recensione LIMIT %s""", (MAX_PER_GIRO,))
            da_fare = cur.fetchall()
            if not da_fare:
                return 0
            risultati, fonte = fs.ottieni_risultati([t for _, t in da_fare])
            fatte = [(idr, risultati[t]) for idr, t in da_fare if t in risultati]
            for idr, x in fatte:
                campi = fs.campi_recensione(x)
                cur.execute(f"UPDATE {DB_SCHEMA}.recensioni SET "
                            + ", ".join(f"{c} = %({c})s" for c in campi)
                            + " WHERE id_recensione = %(id)s", {**campi, "id": idr})
                cur.execute(f"DELETE FROM {DB_SCHEMA}.recensioni_motivi WHERE id_recensione = %s", (idr,))
                righe = fs.righe_motivi(idr, x)
                if righe:
                    colonne = ", ".join(TABLES["recensioni_motivi"][1])
                    execute_values(cur, f"INSERT INTO {DB_SCHEMA}.recensioni_motivi ({colonne}) VALUES %s", righe)
        print(f"{len(fatte)} recensioni aggiornate su {len(da_fare)} senza sentiment (fonte: {fonte})")
        return len(fatte)
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ogni", type=int, default=0, help="secondi tra un giro e l'altro (0 = un giro solo)")
    args = parser.parse_args()
    while True:
        try:
            un_giro()
        except Exception as e:
            if not args.ogni:
                raise
            # servizio giù o database non raggiungibile: si riprova al giro dopo
            print(f"Giro fallito ({type(e).__name__}: {e}), riprovo tra {args.ogni} s")
        if not args.ogni:
            break
        time.sleep(args.ogni)


if __name__ == "__main__":
    main()
