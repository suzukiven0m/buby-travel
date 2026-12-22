"""Classificatore di testi ospiti: interfaccia unica, due implementazioni.

- MockClassifier: regole keyword deterministiche. NON è AI, è una baseline
  per la demo e per il golden set.
- JevClassifier: stub. Quando arriva l'accesso al provider si implementa qui
  la chiamata reale (forma dell'SDK pi nell'esempio sotto), senza toccare
  classifica.py.

Interfaccia: classifica(testo) -> dict con chiavi
  sentiment, urgenza, categoria, confidence, classificatore

NOTA (B4): il batch principale di classifica.py NON usa più il MockClassifier per il
sentiment: chiama pipeline/fonte_sentiment.ottieni_risultati (sentiment reale modello v6).
MockClassifier resta come baseline deterministica per il golden set; le sue liste
URGENTE/RISPONDERE sono riusate da urgenza.py (l'urgenza è un layer a regole, non un modello).
"""

import os

# Liste keyword del mock (italiano). Il DA può editarle: sono la "conoscenza"
# della baseline, non un modello addestrato.
NEGATIVE = [
    "sporco", "sporca", "pessimo", "pessima", "mai più", "deluso", "delusa",
    "rumore", "schifo", "vergogna", "arrabbiat", "inaccettabile", "rotto",
    "rotta", "fredda", "freddo", "muffa", "scomodo", "non funzionava",
]
POSITIVE = [
    "splendido", "splendida", "ottimo", "ottima", "fantastico", "fantastica",
    "meraviglioso", "meravigliosa", "consiglio", "torneremo", "grazie",
    "eccellente", "perfetto", "perfetta", "accogliente", "pulitissimo",
    "pulitissima", "mozzafiato", "superba", "impeccabile", "gentilissimo",
    "bellissimo", "bellissima", "incantevole",
]
URGENTE = ["urgente", "subito", "rimborso", "immediatamente", "non posso aspettare"]
RISPONDERE = [
    "rispondete", "conferma", "confermate", "disponibile", "prenotazione",
    "informazione", "informazioni", "per favore", "appena possibile",
    "questa settimana", "vorrei sapere", "potete",
]
CATEGORIE = {
    "pulizia": ["pulizia", "sporco", "sporca", "pulito", "puliti", "polvere",
                "bagno", "asciugamani", "lenzuola", "muffa", "pulitissimo",
                "pulitissima", "impeccabile"],
    "prezzo": ["prezzo", "costo", "tariffa", "sconto", "rimborso", "economico",
               "caro", "budget", "fattura", "pagato"],
    "posizione": ["posizione", "vista", "lago", "centro", "spiaggia",
                  "montagna", "distanza", "passeggiata", "lontana", "zona"],
    "servizi": ["colazione", "wifi", "parcheggio", "piscina", "spa",
                "ristorante", "aria condizionata", "riscaldamento",
                "acqua calda", "navetta", "cena", "skiroom"],
    "accoglienza": ["staff", "reception", "accoglienza", "gentile",
                    "gentilissimo", "maleducazione", "check-in", "check-out",
                    "personale", "disponibile"],
}


def _conta(testo, parole):
    t = testo.lower()
    return sum(1 for p in parole if p in t)


class MockClassifier:
    """Baseline deterministica a keyword. Etichettata 'mock': non è AI."""

    nome = "mock"

    def classifica(self, testo):
        neg, pos = _conta(testo, NEGATIVE), _conta(testo, POSITIVE)
        if neg > pos:
            sentiment, prob_s = "negativo", min(0.95, 0.5 + 0.15 * neg)
        elif pos > neg:
            sentiment, prob_s = "positivo", min(0.95, 0.5 + 0.15 * pos)
        else:
            sentiment, prob_s = "neutro", 0.5

        if _conta(testo, URGENTE):
            urgenza, conf_u = 2, 0.9
        elif _conta(testo, RISPONDERE):
            urgenza, conf_u = 1, 0.8
        else:
            urgenza, conf_u = 0, 0.6

        punteggi = {cat: _conta(testo, kw) for cat, kw in CATEGORIE.items()}
        migliore = max(punteggi, key=lambda c: punteggi[c])
        if punteggi[migliore] == 0:
            categoria, prob_c = "altro", 0.5
        else:
            categoria, prob_c = migliore, min(0.95, 0.5 + 0.15 * punteggi[migliore])

        return {
            "sentiment": sentiment,
            "urgenza": urgenza,
            "categoria": categoria,
            "confidence": {
                "sentiment": {"label": sentiment, "prob": round(prob_s, 2)},
                "urgenza": {"score": urgenza, "confidence": conf_u},
                "categoria": {"label": categoria, "prob": round(prob_c, 2)},
            },
            "classificatore": self.nome,
        }


class JevClassifier:
    """STUB: da implementare quando arriva l'accesso al provider.

    Forma dell'SDK pi (docs codemode.md), NON un contratto HTTP documentato:
    il wire-format reale (probabile rotta OpenRouter typesafe/jev-1.13) si
    verifica con la chiave in mano.

    Esempio worked (input):
        state = {"testo": "La camera era sporca, chiedo il rimborso subito."}
        questions = {
            "sentiment": {"type": "choice", "criteria": {
                "positivo": "ospite soddisfatto o felice",
                "neutro": "tono fattivo, né soddisfatto né insoddisfatto",
                "negativo": "insoddisfatto, frustrato o arrabbiato"}},
            "urgenza": {"type": "score", "criteria": [
                "nessuna risposta necessaria",
                "rispondere questa settimana",
                "rispondere oggi"]},
            "categoria": {"type": "choice", "criteria": {
                "pulizia": "camere, bagni, biancheria",
                "prezzo": "tariffe, sconti, rimborsi",
                "posizione": "distanze, vista, zona",
                "servizi": "colazione, wifi, spa, parcheggio",
                "accoglienza": "staff, check-in, check-out",
                "altro": "nessuna delle precedenti"}},
        }
    Esempio worked (output atteso):
        {"sentiment": {"choice": "negativo", "probabilities": {...}, "confidence": 0.9},
         "urgenza": {"score": 2, "confidence": 0.85},
         "categoria": {"choice": "pulizia", "probabilities": {...}, "confidence": 0.8}}
    """

    def __init__(self, nome):
        self.nome = nome  # 'jev-latest' oppure 'jev-1.13'

    def classifica(self, testo):
        # TODO(team DA): chiamata reale al provider con JEV_API_KEY/JEV_BASE_URL,
        # mappa le risposte nella forma del MockClassifier (stesse chiavi),
        # aggiungi "usage" con token e costo per il log in classifica.py.
        raise NotImplementedError(
            "Jev non è ancora configurato: serve la chiave del provider. "
            "Per la demo usa JEV_PROVIDER=mock."
        )


def crea_classificatore():
    """Scegle l'implementazione in base a JEV_PROVIDER nel .env."""
    provider = os.getenv("JEV_PROVIDER", "mock")
    if provider == "mock":
        return MockClassifier()
    if provider in ("jev-latest", "jev-1.13"):
        return JevClassifier(provider)
    raise ValueError(f"JEV_PROVIDER non valido: {provider!r} (mock, jev-latest, jev-1.13)")
