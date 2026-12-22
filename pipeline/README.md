# Pipeline ETL: 6 database → PostgreSQL unico

Pipeline Prefect che estrae i dati da 6 database sorgente (uno per struttura),
li unisce, li pulisce e li carica in un unico PostgreSQL (`buby_travel_dw`).

```text
 db_riva_del_lago (S01) ─┐
 db_belvedere     (S02) ─┤
 db_le_palme      (S03) ─┤  estrazione → unione → pulizia → quarantena → validazione → buby_travel_dw
 db_cime_bianche  (S04) ─┤                                     │
 db_chalet_alpino (S05) ─┤                                     └→ scarti (con la fonte di provenienza)
 db_monte_rosa    (S06) ─┘
```

## Avvio

```bash
pip install -r requirements.txt
# destinazione (lo schema buby_travel_dw viene creato dalla pipeline)
export DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/buby_travel"
# sorgenti: una variabile per struttura
export DB_URL_S01="postgresql://utente:password@host-s01:5432/hotel_riva_del_lago"
# ... DB_URL_S02 fino a DB_URL_S06, una per struttura
python flow.py
```

Su PowerShell: `$env:DATABASE_URL="..."` al posto di `export ...`.
Le sorgenti si leggono con psycopg2; per altri motori basta un URL SQLAlchemy
(es. `mysql+pymysql://...`) più il driver.

Se una `DB_URL_S0x` non è impostata, la pipeline usa lo stesso server e le
stesse credenziali di `DATABASE_URL` con il nome del database della fonte.

### Provare senza i database reali

`crea_database_demo.py` crea i 6 database sorgente dai CSV in `data/`, con i
dati "sporchi" originali, sullo stesso server di `DATABASE_URL`:

```bash
export DATABASE_URL="postgresql://postgres:buby@localhost:5432/buby_travel"
python crea_database_demo.py data   # atteso: "270 recensioni, 270 assegnate"
python flow.py
```

## Configurazione delle fonti (config.py → `SOURCE_DATABASES`)

Se il gestionale di una struttura usa nomi diversi, si mappano senza toccare
il codice:

```python
_src("db_monte_rosa", "S06", "hotel_monte_rosa",
     tabelle={"prenotazioni": "bookings", "recensioni": None},  # None = tabella assente
     colonne={"prenotazioni": {"booking_code": "id_prenotazione"}})
```

Al posto del nome di una tabella si può scrivere una query `SELECT ...`.

## Come si uniscono i dati

- Tabelle per struttura (strutture, camere, listino, prenotazioni, occupazione,
  recensioni): UNION di tutte le fonti, ogni record riceve la colonna `fonte`.
- Tabelle condivise (canali, stagionalità, eventi, promozioni): le copie
  identiche si unificano; se le versioni differiscono si tiene quella presente
  nel maggior numero di fonti e le altre vanno in `scarti`.
- Id univoci: gli id di prenotazioni e recensioni sono univoci solo dentro il
  proprio database, quindi si prefissano con la struttura
  (`BT24-00001` → `S01-BT24-00001`). L'originale resta in `id_*_origine`.
- Fonte irraggiungibile: con `SOURCE_ERROR_POLICY=skip` (predefinito) la fonte
  viene saltata e l'esecuzione risulta `PARTIAL`; con `fail` la pipeline si ferma.
- Rilanci: upsert, i dati si aggiungono senza duplicare.

## Le fasi (flow.py)

| # | Task | Cosa fa |
|---|------|---------|
| 1 | `extract_sources` | legge le tabelle da ogni database, aggiunge fonte e prefissi agli id |
| 2 | `merge_sources` | unisce le tabelle delle 6 fonti |
| 3 | `profile_data` | fotografia della qualità: nulli, duplicati, formati, statistiche |
| 4 | `standardize_formats` | date, importi, ospiti, voti, aperture in formato unico |
| 5 | `clean_categoricals` | alias e refusi → valore canonico |
| 6 | `handle_missing_values` | strategia per colonna (vedi sotto) |
| 7 | `handle_numeric_outliers` | limiti rigidi → quarantena; outlier IQR → solo flag |
| 8 | `check_business_rules` | regole bloccanti e non bloccanti |
| 9 | `quarantine_rejected` | scarti in `scarti` con fonte, motivo e record originale |
| 9b | `analyze_sentiment` | sentiment delle recensioni pulite, prima di validazione e carico |
| 10 | `validate_data` | chiavi, campi obbligatori, domini |
| 11 | `load_data` | upsert in un'unica transazione, nell'ordine delle chiavi esterne |
| 12 | `log_execution` | riepilogo in `pipeline_runs` (SUCCESS / PARTIAL / ERROR) |

## Formati unici e valori mancanti

- Date: `DATE` (AAAA-MM-GG). Importi: `NUMERIC(10,2)` in euro, suffisso `_eur`.
  Percentuali: 0-100, suffisso `_pct`. Voti: 0-10 (`voto_10`).
- Ospiti: 183 scritture diverse (`2A+1B`, `2 ad. 1 bamb.`...) → `adulti`,
  `bambini`, `neonati`, `totale_ospiti`, `eta_bambini`.
- Aperture: tabella `periodi_apertura` con `inizio_mm_gg` / `fine_mm_gg`.
- Struttura: solo `id_struttura` (19 scritture del nome → 6 id).
- Mancanti critici (date, struttura, importo, stato) → quarantena.
  `codice_paese` sconosciuto → `XX`. Note, promo e data cancellazione → NULL
  (l'assenza è un'informazione vera). `ospiti_presenti` mancante → stima
  marcata con `ospiti_presenti_stimati = TRUE`.

## Regole di business

Bloccanti (quarantena): 0 ospiti o nessun adulto; check-out non successivo al
check-in; prenotazione dopo il check-in; cancellazione incoerente con lo stato
o con le date; stesso id con dati diversi; struttura/tipologia/canale
inesistenti; camere occupate oltre le disponibili; date o importi illeggibili;
valori fuori dai limiti fisici (`HARD_LIMITS` in config.py).

Non bloccanti (flag in `dq_flags`): notti ricalcolate; date invertite corrette;
ospiti oltre la capienza; soggiorno in periodo di chiusura; promo non ammessa;
importo 0 su confermata; tariffa non coerente con la stagione.

## Recensioni

Tabella facoltativa in ogni fonte: se manca, per quella fonte non risultano
recensioni. Colonne: `id_recensione, id_prenotazione, data_recensione, voto,
piattaforma, titolo, testo` (accettati alias come `rating`, `review_text`).

- Voto in formato unico `voto_10` (0-10): `4/5` → 8.0, `85%` → 8.5,
  `★★★★☆` → 8.0. L'originale resta in `voto_originale`.
- Privacy: email e telefoni nel testo sostituiti con `[email]` / `[telefono]`.
- Bloccanti: prenotazione inesistente/cancellata/no-show; recensione prima del
  check-in o con data futura; voto illeggibile; né voto né testo.
- Il CSV demo (`data/recensioni.csv`, 270 recensioni) è già nel formato nuovo;
  `rigenera_recensioni.py` è lo script one-shot che lo ha convertito.

## Sentiment delle recensioni (sentiment.py)

Stessa logica del notebook `ai/Sentiment_v1/sentiment_colab.ipynb`: regole,
categorie, soglie e modelli. Cambia solo dove vanno i risultati: non più file,
ma il database (colonne `sentiment*` di `recensioni`, tabella
`recensioni_motivi`, vista `v_sentiment_categorie`). Se cambi regole o soglie,
modificale sia qui sia nel notebook, altrimenti la cache diverge.

Da dove arriva il sentiment, in ordine (`fonte_sentiment.py`):

1. servizio sentiment, se `SENTIMENT_SERVICE_URL` è impostata;
2. modello locale (serve torch, `requirements-sentiment.txt`);
3. file precalcolato `data/sentiment_precalcolato.json` (su git): così anche
   una macchina senza torch carica il sentiment.

Se nessuna fonte funziona: con `SENTIMENT_ERROR_POLICY=skip` (predefinito) i
dati si caricano lo stesso, l'esecuzione è `PARTIAL` e il sentiment già salvato
non viene cancellato. `SENTIMENT_ENABLED=0` disattiva il passo. Le recensioni
nuove non coperte dal precalcolato si completano con `aggiorna_sentiment.py`.

Cache: `risultati_sentiment/cache_analisi.json`, stessa impronta del notebook
(formato 10). I testi già analizzati non si rifanno; cambiando modelli, soglie o
regole la cache si ricalcola da sola. Il modello addestrato v6
(`FedeBerta/Sentiment_Model_v6`, ~1 GB) si scarica da Hugging Face al primo
avvio, come nel notebook. Per una copia locale indica il percorso con
`SENTIMENT_MODEL_FT` (cartella copiata con `cp -p`: l'impronta usa anche le
date dei file) oppure metti l'id di un altro repo HF. Senza modello FT il
sentiment viene da regole + nlptown. Tempi: ~1 ora per 300 recensioni nuove
su CPU; i rilanci usano la cache.

### Runbook: sentiment completo su una macchina con RAM

Servono almeno 8 GB di RAM (≥6 liberi), Python 3.12, Docker e internet al
primo run (~3 GB di modelli). La macchina demo può restare senza torch: usa il
precalcolato o il servizio.

```bash
cd pipeline
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-sentiment.txt
# senza GPU conviene la wheel CPU di torch:
# pip install torch --index-url https://download.pytorch.org/whl/cpu

docker run -d --name buby-postgres -e POSTGRES_PASSWORD=buby -p 5432:5432 postgres:16
docker exec buby-postgres createdb -U postgres buby_travel

# opzionale: copia locale del modello addestrato v6 (~1 GB, mai su git)
# cp -p /percorso/Drive/sentiment_ft_v6_s2 modelli/sentiment_ft_v6_s2
# export SENTIMENT_MODEL_FT=modelli/sentiment_ft_v6_s2

export DATABASE_URL="postgresql://postgres:buby@localhost:5432/buby_travel"
python crea_database_demo.py data
python flow.py   # atteso: SUCCESS
```

Verifica:

```sql
SELECT count(*) AS recensioni, count(sentiment) AS con_sentiment
FROM buby_travel_dw.recensioni;                        -- atteso: 270, 270
SELECT count(*) FROM buby_travel_dw.recensioni_motivi; -- atteso: > 0
SELECT status FROM buby_travel_dw.pipeline_runs ORDER BY ts DESC LIMIT 1;  -- SUCCESS
```

Poi aggiorna il precalcolato e committalo (PR piccola), così le macchine senza
torch hanno gli stessi risultati:

```bash
python esporta_sentiment.py   # scrive data/sentiment_precalcolato.json dal database
```

Problemi comuni: memoria insufficiente → macchina con più RAM (non ridurre i
modelli); niente internet → run `PARTIAL` dichiarato; il pin è
`transformers==5.23.0`, segnala al team prima di cambiarlo.

### Servizio sentiment (per le recensioni nuove)

Il modello gira in un posto solo come servizio web; pipeline e
`aggiorna_sentiment.py` lo chiamano via HTTP. Serve una macchina con ≥8 GB di
RAM (i piani gratuiti da 512 MB non bastano); per la demo va bene il PC di chi
ha il modello, per tenerlo sempre acceso una VM o Hugging Face Spaces
(kit del deployment in `ai/space/`).

```bash
pip install -r requirements.txt -r requirements-servizio.txt
export SENTIMENT_SERVICE_KEY="una-chiave-a-scelta"   # consigliata se non è solo locale
uvicorn servizio_sentiment:app --host 0.0.0.0 --port 8003
curl localhost:8003/salute
```

Dalla pipeline (anche senza torch):

```bash
export SENTIMENT_SERVICE_URL="http://indirizzo-del-servizio:8003"
export SENTIMENT_SERVICE_KEY="la-stessa-chiave"
python flow.py
```

Per completare le recensioni senza sentiment senza rifare tutta la pipeline:

```bash
python aggiorna_sentiment.py            # un giro (max 200 recensioni)
python aggiorna_sentiment.py --ogni 60  # un giro al minuto, riprova se il servizio è giù
```

Se il servizio non risponde, la pipeline prova il modello locale e poi il
precalcolato.

## Esito sui dati demo

I numeri del run (righe lette, caricate, scarti, sentiment) sono nel
[report di stato](../docs/report_stato_progetto.md). In breve: 270/270
recensioni col sentiment, risultato identico con modello, servizio o
precalcolato; senza nessuna fonte l'esecuzione è `PARTIAL`.

## Query utili

```sql
-- scarti e motivi
SELECT tabella, fonte, motivo, count(*) FROM buby_travel_dw.scarti GROUP BY 1, 2, 3;
-- quante prenotazioni per fonte
SELECT * FROM buby_travel_dw.v_riepilogo_fonti;
-- anomalie non bloccanti
SELECT unnest(string_to_array(dq_flags, ';')) AS flag, count(*)
FROM buby_travel_dw.prenotazioni GROUP BY 1 ORDER BY 2 DESC;
-- sentiment per struttura e categoria
SELECT * FROM buby_travel_dw.v_sentiment_categorie ORDER BY struttura, citazioni DESC;
-- recensioni da ricontrollare
SELECT id_recensione, sentiment, sentiment_frasi, testo
FROM buby_travel_dw.recensioni WHERE sentiment_concordano = FALSE;
-- ultime esecuzioni
SELECT status, sources_ok, sources_failed, errors FROM buby_travel_dw.pipeline_runs ORDER BY ts DESC LIMIT 5;
```
