# Pipeline sentiment recensioni hotel

Calcola il sentiment complessivo (positivo / neutro / negativo) e il sentiment per categoria delle recensioni
(`review_text`) di un CSV di prenotazioni, pensata per recensioni in italiano.

## File

| file | a cosa serve |
|---|---|
| `sentiment_colab.ipynb` | la pipeline: legge il CSV, analizza le recensioni, scrive i risultati in `risultati_sentiment/` |
| `esegui_notebook.py` | esegue il notebook fuori da Jupyter/Colab |
| `requirements.txt` | librerie Python |

## Cosa serve e non è nel repository

| percorso | contenuto |
|---|---|
| `modelli/sentiment_ft_v3/` | modello addestrato del sentiment complessivo (circa 1 GB, su Drive). Se manca, il notebook usa le regole e il modello nlptown |
| `Campioni/campioni_online_10.csv` | CSV di prova letto di default (`LOCAL_PATH` nella cella Config). Contiene dati delle prenotazioni: non va su git |

Gli altri modelli (cardiffnlp, nlptown, mDeBERTa) vengono scaricati da Hugging Face al primo avvio.

## Uso

```
pip install -r requirements.txt
python esegui_notebook.py
```

Su Colab: aprire `sentiment_colab.ipynb`, nella cella Config impostare `SORGENTE` ("upload" o "drive") e
`MODELLO_FT` (percorso del modello su Drive), poi Esegui tutto.

## Uscite (in `risultati_sentiment/`)

- `recensioni_sentiment.csv`: sentiment complessivo per prenotazione (senza `guest_email`)
- `risultati_motivi.json`: categorie, sentiment e citazioni per recensione
- `cache_analisi.json`: cache dei testi già analizzati (la cella aggiunge solo recensioni nuove)
