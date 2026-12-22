"""Self-check del contratto sentiment di analyze_sentiment (niente DB, torch o rete):
    python check_sentiment.py
Fissa tre cose: fonte completa -> "eseguita" senza preserve; fonte corta -> "parziale" con
preserve delle colonne sentiment; testi vuoti o di soli spazi -> non contano come "senza sentiment".
La fonte è finta ma filtra come fonte_sentiment.ottieni_risultati (t and t.strip()).
"""
import os

import pandas as pd

import config
import fonte_sentiment as fs
import tasks

RISULTATO = {"sentiment": "positivo", "score": 0.9, "metodo": "modello addestrato",
             "sentiment_frasi": "positivo", "sentiment_testo": "positivo",
             "motivi": [{"categoria": "pulizia", "sentiment": "positivo", "score_categoria": 0.9,
                         "score_sentiment": 0.9, "citazione": "pulito", "regola": False}]}


def analizza(testi, disponibili):
    """analyze_sentiment con una fonte che copre solo i testi in `disponibili`."""
    tasks.SENTIMENT_ENABLED = True
    fs.ottieni_risultati = lambda t, log=print: (
        {x: RISULTATO for x in t if x and x.strip() and x in disponibili}, "precalcolato")
    r = pd.DataFrame({"id_recensione": [f"T{i}" for i in range(len(testi))], "testo": testi})
    return tasks.analyze_sentiment.fn({"recensioni": r})  # pyright: ignore[reportFunctionMemberAccess] — .fn è l'escape hatch di prefect @task


def main():
    # 1. tutti i testi disponibili: eseguita, tutto analizzato, nessun preserve
    clean, info = analizza(["a", "b"], {"a", "b"})
    assert info["stato"] == "eseguita" and info["analizzate"] == 2, info
    assert info["preserve"] == {}
    assert clean["recensioni"]["sentiment"].tolist() == ["positivo", "positivo"]
    assert len(clean["recensioni_motivi"]) == 2

    # 2. un testo manca (recensione nuova): parziale, preserve delle colonne sentiment
    clean, info = analizza(["a", "nuovo"], {"a"})
    assert info["stato"] == "parziale" and info["analizzate"] == 1, info
    assert "1 recensioni senza sentiment" in info["errore"]
    assert info["preserve"] == {"recensioni": tasks.SENTIMENT_COLUMNS}
    assert clean["recensioni"].loc[0, "sentiment"] == "positivo"
    assert clean["recensioni"].loc[1, "sentiment"] is None  # la nuova resta NULL, la vecchia no

    # 3. testi vuoti/spazi: non sono "senza sentiment" (fix del conteggio)
    _, info = analizza(["a", "", "   "], {"a"})
    assert info["stato"] == "eseguita" and info["analizzate"] == 1, info
    _, info = analizza([float("nan")], set())
    assert info["stato"] == "nessun testo", info

    # default del modello addestrato: stesso del notebook (id HF), salvo override esplicito
    if not os.getenv("SENTIMENT_MODEL_FT"):
        assert config.SENTIMENT_MODEL_FT == "FedeBerta/Sentiment_Model_v6", config.SENTIMENT_MODEL_FT

    print("check_sentiment: OK (eseguita / parziale+preserve / testi vuoti / modello v6)")


if __name__ == "__main__":
    main()
