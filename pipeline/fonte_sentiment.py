"""Da dove prendere il sentiment delle recensioni, in quest'ordine:
  1. il servizio sentiment (SENTIMENT_SERVICE_URL), se è impostato e risponde;
  2. il modello su questa macchina (sentiment.py, serve torch);
  3. il file con i risultati già calcolati (data/sentiment_precalcolato.json).
Qui ci sono anche le funzioni che trasformano un risultato nelle colonne del database,
così le usano sia la pipeline (tasks.py) sia aggiorna_sentiment.py.
"""
import json
import os
import urllib.request

from config import (
    SENTIMENT_PRECALCOLATO,
    SENTIMENT_PRECALCOLATO_EMAIL,
    SENTIMENT_SERVICE_KEY,
    SENTIMENT_SERVICE_TIMEOUT,
    SENTIMENT_SERVICE_URL,
)

BLOCCO = 50   # testi per ogni chiamata al servizio


def chiedi_al_servizio(testi: list) -> dict:
    """{testo: risultato} dal servizio sentiment, a blocchi."""
    risultati = {}
    for i in range(0, len(testi), BLOCCO):
        corpo = json.dumps({"testi": testi[i:i + BLOCCO]}).encode("utf-8")
        # pi-lens-ignore: S310, dynamic-urllib-use-detected — SENTIMENT_SERVICE_URL è config fidata dell'operatore (http/https), non input utente
        richiesta = urllib.request.Request(f"{SENTIMENT_SERVICE_URL}/analizza", data=corpo, method="POST",
                                           headers={"Content-Type": "application/json"})
        if SENTIMENT_SERVICE_KEY:
            richiesta.add_header("X-API-Key", SENTIMENT_SERVICE_KEY)
        # pi-lens-ignore: S310, dynamic-urllib-use-detected — URL da config fidata; errore di rete gestito dal chiamante
        with urllib.request.urlopen(richiesta, timeout=SENTIMENT_SERVICE_TIMEOUT) as risposta:
            # pi-lens-ignore: unchecked-throwing-call-python — json.loads: try/except nel chiamante ottieni_risultati
            risultati.update(json.loads(risposta.read())["risultati"])
    return risultati


def leggi_precalcolato() -> dict:
    """{testo: risultato} unendo i due file precalcolati: recensioni (pipeline) + email demo (ai).
    Vuoto se nessun file esiste. Le email stanno in un file separato perché esporta_sentiment.py
    riscrive wholesale solo le recensioni dal DW: unirle lì le cancellerebbe."""
    risultati = {}
    for path in (SENTIMENT_PRECALCOLATO, SENTIMENT_PRECALCOLATO_EMAIL):
        if os.path.exists(path):
            # pi-lens-ignore: unchecked-throwing-call-python — open guardato da os.path.exists
            with open(path, encoding="utf-8") as f:
                # pi-lens-ignore: unchecked-throwing-call-python — cache corrotta: l'errore deve propagare (loud)
                risultati.update(json.load(f)["risultati"])
    return risultati


def ottieni_risultati(testi: list, log=print) -> tuple[dict, str]:
    """({testo: risultato}, fonte usata). Se nessuna fonte funziona rilancia l'errore del modello locale.
    Con il file precalcolato possono mancare i testi nuovi: chi chiama controlla."""
    testi = [t for t in dict.fromkeys(testi) if t and t.strip()]
    if SENTIMENT_SERVICE_URL:
        try:
            return chiedi_al_servizio(testi), "servizio"
        except Exception as e:
            log(f"Sentiment: servizio {SENTIMENT_SERVICE_URL} non raggiungibile ({type(e).__name__}: {e}), "
                f"provo il modello locale")
    try:
        import sentiment as sa  # importa torch/transformers solo qui
        return sa.analizza_recensioni(testi, log=log), "modello locale"
    except Exception as errore_locale:
        precalcolato = leggi_precalcolato()
        if not precalcolato:
            raise
        log(f"Sentiment: modello locale non disponibile ({type(errore_locale).__name__}), "
            f"uso i risultati precalcolati di {os.path.basename(SENTIMENT_PRECALCOLATO)}")
        return {t: precalcolato[t] for t in testi if t in precalcolato}, "precalcolato"


def campi_recensione(x: dict) -> dict:
    """Colonne sentiment_* di recensioni per un risultato."""
    return {"sentiment": x["sentiment"], "sentiment_confidenza": float(x["score"]),
            "sentiment_metodo": x["metodo"], "sentiment_frasi": x["sentiment_frasi"],
            "sentiment_testo_intero": x["sentiment_testo"],
            "sentiment_concordano": x["sentiment"] == x["sentiment_frasi"]}


def righe_motivi(id_recensione: str, x: dict) -> list:
    """Righe di recensioni_motivi per un risultato (stesso ordine delle colonne in config.TABLES)."""
    return [(id_recensione, i, m["categoria"], m["sentiment"], m["score_categoria"], m.get("score_sentiment"),
             m["citazione"], bool(m.get("regola", False)))
            for i, m in enumerate(x["motivi"], 1)]
