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

## Colonne del CSV

| colonna | |
|---|---|
| `review_text` | obbligatoria: il testo della recensione. Se manca, il notebook si ferma subito dopo il caricamento |
| `hotel` | facoltativa: viene riportata in `risultati_motivi.json` |
| `guest_email` | non viene mai salvata nei risultati |

Le altre colonne vengono copiate in `recensioni_sentiment.csv`. Se il CSV contiene altri dati personali
(nomi, indirizzi, ...) aggiungili a `COLONNE_ESCLUSE` nella cella 3.2.

## Uso

```
pip install -r requirements.txt
python esegui_notebook.py
```

Va lanciato dalla cartella del notebook. Sulla CPU l'analisi è lenta (circa un'ora ogni 300 recensioni nuove):
su Linux/macOS si può lasciare in background con `nohup python esegui_notebook.py > run.log 2>&1 &`.

Su Colab: aprire `sentiment_colab.ipynb`, nella cella Config impostare `SORGENTE` ("upload" o "drive") e
`MODELLO_FT` (percorso del modello su Drive), poi Esegui tutto. La cella di installazione aggiunge solo le
librerie che su Colab mancano, con la stessa versione di `transformers` di `requirements.txt`.

## Uscite (in `risultati_sentiment/`)

- `recensioni_sentiment.csv`: sentiment complessivo per prenotazione (senza `guest_email`)
- `risultati_motivi.json`: categorie, sentiment e citazioni per recensione
- `cache_analisi.json`: cache dei testi già analizzati (al giro dopo si analizzano solo i testi nuovi)

I due file dei risultati identificano una recensione allo stesso modo: `file_csv` + `riga_csv`
(nome del CSV di partenza e riga, 0 = prima riga di dati), e si collegano con queste due colonne.
Rilanciando il notebook le recensioni nuove vengono aggiunte, quelle con il contenuto o il risultato
dell'analisi cambiato (modelli, soglie o regole diversi) vengono sostituite, le altre restano come sono.
I file vengono scritti prima in un file temporaneo e poi sostituiti
in un colpo solo: un'interruzione a metà non li rovina.

La cache si invalida da sola quando cambiano modelli, soglie, regole o i file del modello addestrato;
se cambi il codice delle funzioni di analisi alza `"formato"` nella cella 3.2. Quando la cache si
invalida e ricalcola i sentiment, anche le righe già salvate nei due file di output vengono aggiornate.

## Limiti noti

- I numeri di accuratezza citati nei commenti del notebook vengono da set di
  verifica etichettati a mano che non sono in questo repository: sono indicativi
  e non si possono rimisurare da qui.
- Le uscite del notebook sono file locali (CSV/JSON). Il passaggio nel database
  è già implementato altrove: la pipeline carica il sentiment nel DW
  (`pipeline/sentiment.py`), il triage scrive la tabella AI e il JSONL
  (`ai/classifica.py`).
