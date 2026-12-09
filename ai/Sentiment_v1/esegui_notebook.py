"""
Esegue sentiment_colab.ipynb fuori da Jupyter/Colab, cella per cella, nello stesso spazio di nomi.

Salta le righe che iniziano con "%" o "!" (es. %pip install: le librerie devono esserci già).
I risultati finiscono dove li mette il notebook (OUT_DIR, di solito risultati_sentiment/).
Attenzione: la cella 10 AGGIUNGE le recensioni nuove a recensioni_sentiment.csv e non riscrive quelle già
salvate; per rifare un'analisi da capo sposta prima i file di OUT_DIR in una sottocartella.
Sulla CPU, con un modello o una configurazione nuova, 300 recensioni richiedono circa un'ora: lancialo con
Start-Process (un processo avviato in background dalla shell di Claude muore a fine sessione).

Uso (dalla cartella del progetto):
    python esegui_notebook.py                     # tutto il notebook
    python esegui_notebook.py --notebook altro.ipynb
"""
import argparse
import json
import sys
import time
from pathlib import Path

CARTELLA = Path(__file__).resolve().parent


def main() -> None:
    a = argparse.ArgumentParser()
    a.add_argument("--notebook", type=Path, default=CARTELLA / "sentiment_colab.ipynb")
    x = a.parse_args()
    nb = json.loads(x.notebook.read_text(encoding="utf-8"))
    g = {"display": print, "__name__": "__main__"}
    t0 = time.time()
    for i, cella in enumerate(nb["cells"]):
        if cella["cell_type"] != "code":
            titolo = "".join(cella["source"]).splitlines()[:1]
            print(f"\n===== {titolo[0] if titolo else ''}", flush=True)
            continue
        righe = [r for r in "".join(cella["source"]).splitlines() if not r.lstrip().startswith(("%", "!"))]
        print(f"--- cella {i} ({(time.time() - t0) / 60:.1f} min)", flush=True)
        exec(compile("\n".join(righe), f"cella_{i}", "exec"), g)
    print(f"\nFINE ({(time.time() - t0) / 60:.1f} min)", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
