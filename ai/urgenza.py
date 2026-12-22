"""Urgenza (0-2): strato a REGOLE keyword, NON un modello.

Il servizio sentiment (fonte_sentiment) produce sentiment e categoria, non l'urgenza:
questa è un'euristica deterministica e documentata. Nell'UI il badge urgenza va distinto
dal sentiment reale (categoria modello v6). Le liste keyword sono riusate da jev_client.py.
"""

from jev_client import RISPONDERE, URGENTE


def _conta(testo: str, parole: list) -> int:
    t = testo.lower()
    return sum(1 for p in parole if p in t)


def urgenza(testo: str) -> tuple:
    """(score 0-2, confidence). 2=urgente/subito/rimborso, 1=richiesta di risposta, 0=nessuna."""
    if _conta(testo, URGENTE):
        return 2, 0.9
    if _conta(testo, RISPONDERE):
        return 1, 0.8
    return 0, 0.6
