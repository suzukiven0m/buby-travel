# Pipeline sentiment recensioni hotel

Calcola il sentiment complessivo (positivo / neutro / negativo), un voto di positività da 1 a 10 e il
sentiment per categoria delle recensioni (`review_text`) di un CSV di prenotazioni, pensata per recensioni in italiano.

## File

| file | a cosa serve |
|---|---|
| `sentiment_colab.ipynb` | la pipeline: legge il CSV, analizza le recensioni, scrive i risultati in `risultati_sentiment/` |
| `esegui_notebook.py` | esegue il notebook fuori da Jupyter/Colab |
| `requirements.txt` | librerie Python |

## Modelli

| modello | a cosa serve |
|---|---|
| [`FedeBerta/Sentiment_Model_v6`](https://huggingface.co/FedeBerta/Sentiment_Model_v6) | modello addestrato (xlm-roberta-base, circa 1 GB): sentiment complessivo e voto 1-10 |
| `cardiffnlp/twitter-xlm-roberta-base-sentiment` | sentiment dei pezzi di recensione |
| `MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` | categorie (zero-shot) dei pezzi senza parole chiave |
| `nlptown/bert-base-multilingual-uncased-sentiment` | testi lunghi, solo se il modello addestrato non c'è |

Tutti vengono scaricati da Hugging Face al primo avvio. Per usare una copia locale del modello addestrato,
mettila in `modelli/` e imposta `MODELLO_FT` nella cella Config (es. `"modelli/sentiment_ft_v6_s2"`).
Se il modello addestrato non si carica, il notebook usa le regole e il modello nlptown e il voto resta vuoto.

## Cosa serve e non è nel repository

| percorso | contenuto |
|---|---|
| `Campioni/campioni_online_10.csv` | CSV di prova letto di default (`LOCAL_PATH` nella cella Config). Contiene dati delle prenotazioni: non va su git |
| `Campioni/campioni_online_11.csv` ... `14.csv` | solo per la cella facoltativa "Taratura del voto" (servono la colonna `Rating` 1-5) |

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

Su Colab: aprire `sentiment_colab.ipynb`, nella cella Config impostare `SORGENTE` ("upload" o "drive"),
poi Esegui tutto. Il modello addestrato si scarica da Hugging Face, non serve copiarlo su Drive.
La cella di installazione aggiunge solo le librerie che su Colab mancano, con la stessa versione di
`transformers` di `requirements.txt`.

## Uscite (in `risultati_sentiment/`)

- `recensioni_sentiment.csv`: sentiment complessivo e voto 1-10 per prenotazione (senza `guest_email`)
- `risultati_motivi.json`: voto, categorie, sentiment e citazioni per recensione
- `cache_analisi.json`: cache dei testi già analizzati (al giro dopo si analizzano solo i testi nuovi)

I due file dei risultati identificano una recensione allo stesso modo: `file_csv` + `riga_csv`
(nome del CSV di partenza e riga, 0 = prima riga di dati), e si collegano con queste due colonne.
Rilanciando il notebook le recensioni nuove vengono aggiunte, quelle con il contenuto o il risultato
dell'analisi cambiato (modelli, soglie, regole o voto diversi) vengono sostituite, le altre restano come sono.
I file vengono scritti prima in un file temporaneo e poi sostituiti
in un colpo solo: un'interruzione a metà non li rovina.

La cache si invalida da sola quando cambiano modelli, soglie, regole o il modello addestrato (i suoi file
se è in una cartella, il commit scaricato se viene da Hugging Face); se cambi il codice delle funzioni di
analisi alza `"formato"` nella cella 3.2. Quando la cache si invalida e ricalcola i sentiment, anche le righe
già salvate nei due file di output vengono aggiornate.

## Voto 1-10

`voto = 1 + 9 * (P(positivo) + 0.5 * P(neutro))`, con le probabilità del modello addestrato ammorbidite da
`VOTO_TEMPERATURA` (cella Config). La temperatura si sceglie con la cella facoltativa "Taratura del voto",
da rifare solo quando cambia il modello.

## Limiti noti

- I numeri di accuratezza citati nei commenti del notebook vengono da set di
  verifica etichettati a mano che non sono in questo repository: sono indicativi
  e non si possono rimisurare da qui.
- Le uscite del notebook sono file locali (CSV/JSON). Il passaggio nel database
  è già implementato altrove: la pipeline carica il sentiment nel DW
  (`pipeline/sentiment.py`), il triage scrive la tabella AI e il JSONL
  (`ai/classifica.py`).
