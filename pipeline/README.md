# Pipeline ETL Buby Travel: 6 database → PostgreSQL unico

Pipeline Prefect che **estrae** i dati da 6 database sorgente (uno per struttura), li **unisce**,
li **pulisce** e li carica in un **unico database PostgreSQL**, come tabelle collegate da chiavi esterne.

```
 db_riva_del_lago (S01) ─┐
 db_belvedere     (S02) ─┤
 db_le_palme      (S03) ─┤  estrazione → unione → pulizia → quarantena → validazione → buby_travel_dw
 db_cime_bianche  (S04) ─┤                                     │
 db_chalet_alpino (S05) ─┤                                     └→ scarti (con la fonte di provenienza)
 db_monte_rosa    (S06) ─┘
```

## Avvio (PowerShell)

```powershell
pip install -r requirements.txt
# destinazione (il database deve esistere; lo schema buby_travel_dw viene creato dalla pipeline)
$env:DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/buby_travel"
# sorgenti: una variabile per struttura
$env:DB_URL_S01="postgresql://utente:password@host-s01:5432/hotel_riva_del_lago"
$env:DB_URL_S02="postgresql://utente:password@host-s02:5432/hotel_belvedere"
$env:DB_URL_S03="postgresql://utente:password@host-s03:5432/residence_le_palme"
$env:DB_URL_S04="postgresql://utente:password@host-s04:5432/hotel_cime_bianche"
$env:DB_URL_S05="postgresql://utente:password@host-s05:5432/chalet_alpino"
$env:DB_URL_S06="postgresql://utente:password@host-s06:5432/hotel_monte_rosa"
python flow.py
```

Le sorgenti PostgreSQL si leggono con psycopg2. Per altri motori (MySQL, SQL Server…) basta un URL
SQLAlchemy (es. `mysql+pymysql://...`) dopo `pip install sqlalchemy` più il driver del motore.

### Provare senza i database reali

`crea_database_demo.py` crea i 6 database sorgente a partire dai CSV, divisi per struttura e con i
dati "sporchi" originali, sullo stesso server di `DATABASE_URL`. Basta una sola variabile:

```powershell
$env:DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/buby_travel"
python crea_database_demo.py C:\percorso\cartella_csv
python flow.py
```

Se una `DB_URL_S0x` non è impostata, la pipeline usa lo stesso server e le stesse credenziali di
`DATABASE_URL` con il nome del database della fonte.

## Configurazione delle fonti (config.py → `SOURCE_DATABASES`)

Ogni fonte dichiara nome, struttura, URL e schema. Se il gestionale di una struttura usa nomi
diversi, si mappano senza toccare il codice:

```python
_src("db_monte_rosa", "S06", "hotel_monte_rosa",
     tabelle={"prenotazioni": "bookings", "recensioni": None},             # None = tabella assente
     colonne={"prenotazioni": {"booking_code": "id_prenotazione"}})
```

Al posto del nome di una tabella si può scrivere anche una query `SELECT ...` completa.

## Unione dei dati

| Tipo di tabella | Tabelle | Come si uniscono |
|---|---|---|
| **Per struttura** | strutture, camere, listino, prenotazioni, occupazione, recensioni | UNION di tutte le fonti; ogni record riceve la colonna `fonte` |
| **Condivise** | canali, stagionalità, eventi, promozioni | Ogni fonte ne ha una copia: le copie identiche si unificano. Se le versioni differiscono, si tiene quella presente nel maggior numero di fonti e le altre vanno in `scarti` (`versione_diversa_tra_fonti_scartata`) |

- **Id univoci nel database unico**: gli id di prenotazioni e recensioni sono univoci solo dentro
  il proprio database, quindi si prefissano con la struttura (`BT24-00001` → `S01-BT24-00001`).
  L'id originale resta in `id_prenotazione_origine` / `id_recensione_origine`.
- **Coerenza fonte–struttura**: se un record non indica la struttura, si assegna quella del suo
  database; se ne indica un'altra, va in quarantena (`struttura_diversa_da_quella_della_fonte`).
- **Fonte irraggiungibile**: con `SOURCE_ERROR_POLICY=skip` (predefinito) la fonte viene saltata,
  le altre si caricano e l'esecuzione risulta `PARTIAL` in `pipeline_runs`. Con `fail` la pipeline
  si ferma. `MIN_SOURCES_OK` fissa il numero minimo di fonti lette.
- **Rilanci**: la pipeline fa *upsert*. Quando una fonte torna disponibile, i suoi dati si
  aggiungono senza duplicare quelli già caricati.

## Fasi (flow.py)

| # | Task | Cosa fa |
|---|------|---------|
| 1 | `extract_sources` | Si collega a ogni database e legge le tabelle come testo; aggiunge fonte e prefissi agli id |
| 2 | `merge_sources` | Unisce le tabelle delle 6 fonti |
| 3 | `profile_data` | Nulli, duplicati, varianti delle categoriche, formati di date e importi, statistiche |
| 4 | `standardize_formats` | Date → `AAAA-MM-GG`; importi → numero a 2 decimali in €; ospiti → adulti/bambini/neonati/totale; voti → 0-10; aperture → `MM-GG` |
| 5 | `clean_categoricals` | Spazi, maiuscole, alias e refusi → valore canonico; struttura coerente con la fonte |
| 6 | `handle_missing_values` | Strategia per colonna (vedi sotto) |
| 7 | `handle_numeric_outliers` | Limiti rigidi → quarantena; outlier IQR (k=3) → solo flag `is_outlier_*` |
| 8 | `check_business_rules` | Una sola versione delle tabelle condivise; regole bloccanti e non bloccanti |
| 9 | `quarantine_rejected` | Scarti in `scarti` con fonte, motivo e record originale; controllo delle FK |
| 9b | `analyze_sentiment` | Sentiment delle recensioni pulite (vedi sotto), **prima** di validazione e salvataggio |
| 10 | `validate_data` | Chiavi primarie ed esterne, campi obbligatori, domini (anche quelli del sentiment) |
| 11 | `load_data` | Upsert in un'unica transazione, nell'ordine delle FK |
| 12 | `log_execution` | Riepilogo in `pipeline_runs` (SUCCESS / PARTIAL / ERROR, con fonti ok/in errore) |

## Schema (chiavi esterne)

```
aree ─┬─< strutture ─┬─< periodi_apertura
      │              ├─< camere ─┬─< listino >── stagionalita >── aree
      │              │           └─< prenotazioni >── canali, promozioni, trattamenti, paesi
      │              └─< occupazione_giornaliera
      │   prenotazioni ─< recensioni ─< recensioni_motivi
      │   (viste: v_recensioni, v_sentiment_categorie, v_riepilogo_fonti)
      ├─< stagionalita
      └─< eventi
promozioni ─< promozioni_canali >─ canali
```

## Formati unici

- **Date**: tipo `DATE` (`AAAA-MM-GG`). Nei file c'erano 4 formati: `AAAA-MM-GG hh:mm:ss`,
  `AAAA-MM-GG`, `GG/MM/AAAA`, `GG-MM-AA`. Date di validità rinominate ovunque `data_inizio` / `data_fine`.
- **Importi**: `NUMERIC(10,2)` in euro, colonne con suffisso `_eur` (`€ 1.131,10`, `965,64`, `1111 EUR` → `1131.10` …).
- **Percentuali**: `NUMERIC(5,2)` da 0 a 100, suffisso `_pct`.
- **Ospiti**: 183 scritture diverse (`2A+1B`, `2 ad. 1 bamb.`, `2 adulti, 2 bambini (9 e 8 anni)` …) →
  `adulti`, `bambini`, `neonati` (età < 2), `totale_ospiti`, `eta_bambini` (array, se note).
- **Periodi di apertura**: tabella `periodi_apertura` con `inizio_mm_gg` / `fine_mm_gg` (es. `03-01` → `11-15`).
- **Struttura**: nelle tabelle operative si usa solo `id_struttura` (19 scritture del nome → 6 id).

## Valori mancanti

| Colonna | Scelta |
|---|---|
| campi critici (date, struttura, importo, stato…) | quarantena |
| `codice_paese` | `XX` (sconosciuto, codice ISO riservato) |
| `codice_promo`, `note`, `data_cancellazione` | NULL: l'assenza è un'informazione vera |
| supplementi pensione dei residence | NULL: non previsti (niente ristorante) |
| supplementi pensione degli hotel | quarantena |
| `ospiti_presenti` (occupazione) | stima = camere occupate × ospiti medi per camera della struttura, marcata con `ospiti_presenti_stimati = TRUE` |
| arrivi, partenze, camere fuori servizio | 0 |

## Regole di business

**Bloccanti (quarantena)**: 0 ospiti; nessun adulto; check-out non successivo al check-in;
prenotazione successiva al check-in; stato confermata/no-show con data di cancellazione;
cancellazione prima della prenotazione; stesso id con dati diversi; struttura/tipologia/canale
non riconosciuti o inesistenti; camere occupate oltre le disponibili; date o importi illeggibili;
valori fuori dai limiti fisici (`HARD_LIMITS` in config.py).

**Non bloccanti (flag in `dq_flags`)**: notti ricalcolate dalle date; check-in/check-out invertiti
(corretti); cancellata senza data; ospiti oltre la capienza della camera; soggiorno in periodo di
chiusura; promo su canale non ammesso o senza i requisiti (EARLY60, LASTMIN, SKI3); importo 0 su
confermata; tariffa non coerente con la stagione; listino senza calendario stagionalità.

## Recensioni (tabella facoltativa in ogni fonte)

Se un database sorgente ha la tabella `recensioni`, questa viene caricata e collegata a
`prenotazioni`; se non ce l'ha, per quella fonte non risultano recensioni.

Colonne: `id_recensione, id_prenotazione, data_recensione, voto, piattaforma, titolo, testo`
(accettati anche nomi alternativi come `rating`, `punteggio`, `commento`, `review_text`, `fonte`).

Il CSV demo `data/recensioni.csv` è nel formato nuovo: 270 recensioni, ognuna collegata a una
prenotazione reale. `rigenera_recensioni.py` lo rigenera dal vecchio formato (senza
`id_prenotazione`): matching deterministico su struttura, mese di soggiorno e data recensione,
con self-check (270/270, nessun testo o voto modificato). Solo stdlib, nessuna dipendenza.
Lo script è one-shot: si ferma se il CSV è già nel formato nuovo. Per riconvertire, ripristina
prima il vecchio CSV dalla storia git (`git show <commit-iniziale>:pipeline/data/recensioni.csv`).

- **Voto in formato unico** `voto_10` (0-10, un decimale): `4/5` → 8.0, `8,5/10` → 8.5, `85%` → 8.5,
  `★★★★☆` → 8.0. Un numero senza scala viene interpretato (≤5 su 5, ≤10 su 10) e marcato con flag.
  Il valore originale resta in `voto_originale`.
- **Mancanti**: piattaforma → `Non indicata`; voto o testo possono mancare (non entrambi).
- **Privacy**: email e numeri di telefono nel testo vengono sostituiti con `[email]` / `[telefono]`.
- **Bloccanti**: prenotazione inesistente, cancellata o no-show; recensione prima del check-in o con
  data futura; voto illeggibile o oltre la scala; né voto né testo; stesso id con dati diversi.
- **Flag**: scritta durante il soggiorno; oltre 365 giorni dal check-out; più recensioni per la
  stessa prenotazione e piattaforma; testo sotto le 3 parole; piattaforma sconosciuta (→ `Altro`).

## Sentiment analysis delle recensioni (`sentiment.py`)

La logica è quella del notebook `sentiment_colab.ipynb` **in master (dopo PR #7)**, allineata: regole,
parole chiave, categorie, soglie, i tre modelli Hugging Face (cardiffnlp, mDeBERTa zero-shot, nlptown) e il
modello addestrato v3, se presente. Include la correzione dei voti espliciti ("hotel 4 stelle" è la
categoria dell'hotel, non un voto). Cambia solo dove vanno i risultati: non più CSV o JSON, ma il database.
Per cambiare regole o soglie bisogna modificarle **sia qui sia nel notebook**, altrimenti l'impronta della
cache diverge e i testi vengono rianalizzati.

| Nel notebook | Nella pipeline |
|---|---|
| `recensioni_sentiment.csv` | colonne di `recensioni`: `sentiment`, `sentiment_confidenza`, `sentiment_metodo`, `sentiment_frasi`, `sentiment_testo_intero`, `sentiment_concordano` |
| `risultati_motivi.json` | tabella `recensioni_motivi`: una riga per pezzo e categoria (`categoria`, `sentiment`, `score_categoria`, `citazione`, …) |
| — | vista `v_sentiment_categorie`: per ogni struttura e categoria, citazioni positive, neutre e negative |

- **Quando gira**: dopo la pulizia e la quarantena, prima di validazione e salvataggio. Analizza il
  testo già pulito, con email e telefoni oscurati.
- **Cache**: `risultati_sentiment/cache_analisi.json`, **stessa impronta del notebook (formato 9)**:
  modelli, categorie, soglie, regole (hash delle espressioni regolari) e file del modello addestrato
  (nome, dimensione, data di modifica). I testi già analizzati non si rifanno e i modelli si caricano
  solo se ci sono testi nuovi. Se copi in `risultati_sentiment/` la cache già calcolata dal notebook,
  quei testi non vengono rianalizzati. Cambiando modelli, soglie o regole l'impronta cambia da sola e la
  cache si ricalcola (mai risultati vecchi); una cache illeggibile viene ricreata. Per scambiare la cache
  con il modello addestrato presente, copia la cartella `modelli/` preservando le date dei file
  (`cp -p` / `rsync -t`): l'impronta usa nome, dimensione e data di modifica.
- **Modello addestrato**: copia la cartella `modelli/sentiment_ft_v3` nella cartella della pipeline
  (oppure indica il percorso in `SENTIMENT_MODEL_FT`). Se manca, il sentiment complessivo viene da
  regole e nlptown, come nel notebook.
- **Da dove arriva il sentiment** (`fonte_sentiment.py`), in quest'ordine:
  1. il **servizio sentiment** se `SENTIMENT_SERVICE_URL` è impostata (vedi sotto);
  2. il **modello locale** (`sentiment.py`, serve torch);
  3. il **file precalcolato** `data/sentiment_precalcolato.json` (su git, ~330 KB): i risultati
     dell'ultimo run col modello. Così anche una macchina senza torch carica il sentiment (`SUCCESS`).
- **Se nessuna fonte funziona** (librerie non installate, niente internet al primo
  download, file assente): con `SENTIMENT_ERROR_POLICY=skip` (predefinito) i dati si caricano lo stesso,
  l'esecuzione risulta `PARTIAL` e il sentiment già salvato **non viene cancellato**. Con `fail` la
  pipeline si ferma. `SENTIMENT_ENABLED=0` disattiva il passo.
- **Se il file precalcolato non conosce alcune recensioni** (arrivate dopo): quelle restano senza
  sentiment, l'esecuzione risulta `PARTIAL` col motivo, e il sentiment già salvato non viene toccato.
  Le completa `aggiorna_sentiment.py` (vedi sotto).
- **Dipendenze facoltative**: `torch`, `transformers`, `accelerate`, `sentencepiece`, `protobuf`
  sono in `requirements-sentiment.txt` (commentati anche in `requirements.txt`). Servono solo sulla
  macchina che fa girare il modello (o il servizio):
  `pip install -r requirements.txt -r requirements-sentiment.txt`.
- **Tempi**: la prima volta i modelli vengono scaricati (qualche GB in tutto). Sulla CPU, 300 recensioni nuove
  richiedono circa un'ora; i rilanci successivi usano la cache.

Il notebook resta utile per sperimentare e per il fine-tuning. Per far girare la pipeline non serve
più `esegui_notebook.py`.

## Provare il sentiment completo (macchina con più RAM)

Il sentiment tiene in memoria 4 modelli fp32 (~4 GB): serve una macchina con **almeno 8 GB di RAM
totali (≥6 GB liberi)**. La macchina demo può restare senza torch: usa il file precalcolato
(`SUCCESS` con il sentiment) oppure chiama il servizio sentiment.

Prerequisiti: Python 3.12, Docker, internet (~3 GB di modelli da Hugging Face al primo run) e il
modello addestrato `sentiment_ft_v3` dal Drive del team (mai su git).

**1. Branch e dipendenze** — bash:

```bash
git fetch origin && git checkout feat/recensioni-nuovo-formato
cd pipeline
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-sentiment.txt
# senza GPU conviene la wheel CPU di torch (evita ~2,5 GB di CUDA):
# pip install torch --index-url https://download.pytorch.org/whl/cpu
```

PowerShell:

```powershell
git fetch origin; git checkout feat/recensioni-nuovo-formato
cd pipeline
python -m venv .venv; .venv\Scripts\Activate.ps1
pip install -r requirements.txt -r requirements-sentiment.txt
```

**2. PostgreSQL locale** (uguale in bash e PowerShell):

```bash
docker run -d --name buby-postgres -e POSTGRES_PASSWORD=buby -p 5432:5432 postgres:16
docker exec buby-postgres createdb -U postgres buby_travel
```

**3. Modello addestrato** dal Drive, preservando le date dei file (l'impronta della cache usa i
mtime): bash `cp -p`, PowerShell `Copy-Item` (mantiene la data di modifica).

```bash
mkdir -p modelli
cp -p /percorso/Drive/sentiment_ft_v3 modelli/sentiment_ft_v3
```

In alternativa indica il percorso con la variabile `SENTIMENT_MODEL_FT`. Senza modello FT il
sentiment complessivo viene da regole + nlptown (come nel notebook).

**4. Database demo e pipeline** — bash:

```bash
export DATABASE_URL="postgresql://postgres:buby@localhost:5432/buby_travel"
python crea_database_demo.py data   # atteso: "270 recensioni, 270 assegnate"
python flow.py                      # atteso: SUCCESS, log "Modello addestrato per il sentiment complessivo"
```

PowerShell: `$env:DATABASE_URL="postgresql://postgres:buby@localhost:5432/buby_travel"` al posto
di `export`. Tempi: ~1 h per 270 recensioni su CPU, meno su macchina capace; i rilanci usano la cache.

**5. Verifica** (psql o client SQL):

```sql
SELECT count(*) AS recensioni, count(sentiment) AS con_sentiment, round(avg(voto_10), 2) AS voto_medio
FROM buby_travel_dw.recensioni;                        -- atteso: 270, 270, ~7
SELECT count(*) FROM buby_travel_dw.recensioni_motivi; -- atteso: > 0
SELECT * FROM buby_travel_dw.v_sentiment_categorie ORDER BY struttura, citazioni DESC LIMIT 10;
SELECT status, errors FROM buby_travel_dw.pipeline_runs ORDER BY ts DESC LIMIT 1;  -- SUCCESS
```

Poi `pytest` nel backend e pagina Reputazione nel frontend: sentiment e categorie popolati.

**6. Problemi comuni**: OOM → chiudi altre applicazioni o usa una macchina con più RAM (non
ridurre i modelli); niente internet → i modelli base non si scaricano, run `PARTIAL` dichiarato;
errore API transformers → il pin è `transformers==5.23.0`, segnala al team prima di cambiarlo.

**7. Aggiornare il file precalcolato** (così le macchine senza torch hanno gli stessi risultati):

```bash
python esporta_sentiment.py   # scrive data/sentiment_precalcolato.json dal database
```

Poi metti su git il file aggiornato (una PR piccola). È il modo consigliato: niente dump, niente Drive.

**8. In alternativa, il dump del database** (sostituisce tutto il DW sulla macchina demo):

```bash
# sulla macchina capace:
docker exec buby-postgres pg_dump -U postgres -Fc buby_travel > buby_travel.dump
# condividi il dump sul Drive, poi sulla macchina demo (adatta utente al tuo DATABASE_URL):
docker exec -i buby-postgres pg_restore -U buby -d buby_travel --clean --if-exists --no-owner --no-acl < buby_travel.dump
```

`--clean` sostituisce il DW locale (run incluse): accettabile per la demo. In alternativa condividi
`modelli/sentiment_ft_v3` + `risultati_sentiment/` in uno zip che preservi le date: sulla macchina
demo con torch installato i testi già analizzati non si rifanno. Senza date preservate la cache si
ricalcola (mai risultati vecchi).

## Servizio sentiment (recensioni nuove, senza torch dappertutto)

Il modello gira **in un posto solo**, come servizio web; la pipeline e `aggiorna_sentiment.py` lo
chiamano via HTTP. Il modello (~1 GB) non va mai su git: sta sulla macchina del servizio.

```
recensione nuova ──► pipeline / database (sentiment NULL)
                              │
                 aggiorna_sentiment.py  ── POST /analizza ──►  servizio_sentiment.py
                              │                                (modelli caricati una volta)
                              ▼
                 recensioni.sentiment* + recensioni_motivi  ──►  pagina Reputazione
```

**Avviare il servizio** (sulla macchina con RAM, torch e il modello in `modelli/sentiment_ft_v3`):

```bash
pip install -r requirements.txt -r requirements-servizio.txt
export SENTIMENT_SERVICE_KEY="una-chiave-a-scelta"   # facoltativa, consigliata se non è solo locale
uvicorn servizio_sentiment:app --host 0.0.0.0 --port 8003
curl localhost:8003/salute   # {"stato":"ok","modelli_caricati":true,"modello_addestrato":true,...}
```

I modelli si caricano all'avvio (qualche secondo, ~4 GB di RAM). `POST /analizza` con
`{"testi": [...]}` (max 200 testi, 5000 caratteri l'uno) restituisce `{"risultati": {testo: risultato}}`.
Usa la stessa cache della pipeline: un testo già visto risponde subito; uno nuovo ~1-2 s su CPU.

**Usarlo dalla pipeline** (anche su una macchina senza torch):

```bash
export SENTIMENT_SERVICE_URL="http://indirizzo-del-servizio:8003"
export SENTIMENT_SERVICE_KEY="la-stessa-chiave"
python flow.py   # log: "Sentiment (servizio): 270 recensioni analizzate ..."
```

Se il servizio non risponde, la pipeline prova il modello locale e poi il file precalcolato.

**Completare le recensioni senza sentiment** senza rifare tutta la pipeline:

```bash
python aggiorna_sentiment.py            # un giro: tutte le recensioni con sentiment NULL (max 200)
python aggiorna_sentiment.py --ogni 60  # sempre acceso: un giro al minuto, riprova se il servizio è giù
```

Dove ospitarlo: serve una macchina con ≥8 GB di RAM (i piani gratuiti da 512 MB-1 GB non bastano).
Per la demo va bene il PC di chi ha il modello; per tenerlo sempre acceso, una piccola VM o
Hugging Face Spaces.

## Esito sui 6 database demo

Lette 18.064 righe dalle 6 fonti, incluse le 6 copie delle tabelle condivise (le copie identiche
unificate sono 405) e 270 recensioni. Caricate 17.673 righe: 13.882 prenotazioni, 2.778 giorni di
occupazione, 591 righe di listino e 270 recensioni, tutte collegate a prenotazioni reali (4 flag
non bloccanti `testo_molto_breve`). In quarantena 6 giorni di occupazione con più camere occupate
che disponibili; rimosse 26 prenotazioni duplicate identiche. Il risultato è identico a quello
ottenuto dai file singoli. Sentiment col modello addestrato `sentiment_ft_v3`: 270/270 recensioni
(184 positive, 66 negative, 20 neutre), 1189 motivi, esecuzione `SUCCESS` (47 s su un Mac con 24 GB,
modelli base già scaricati). Senza torch, col file precalcolato, il risultato è identico riga per
riga; anche passando dal servizio. Senza torch e senza file l'esecuzione è `PARTIAL` (sentiment saltato).

## Query utili

```sql
-- scarti e motivi
SELECT tabella, fonte, motivo, count(*) FROM buby_travel_dw.scarti GROUP BY 1, 2, 3;
-- quante prenotazioni per fonte
SELECT * FROM buby_travel_dw.v_riepilogo_fonti;
-- record caricati ma con anomalie
SELECT unnest(string_to_array(dq_flags, ';')) AS flag, count(*)
FROM buby_travel_dw.prenotazioni GROUP BY 1 ORDER BY 2 DESC;
-- sentiment: cosa piace e cosa no, struttura per struttura
SELECT * FROM buby_travel_dw.v_sentiment_categorie ORDER BY struttura, citazioni DESC;
-- recensioni da ricontrollare (sentiment complessivo diverso da quello delle frasi)
SELECT id_recensione, sentiment, sentiment_frasi, testo
FROM buby_travel_dw.recensioni WHERE sentiment_concordano = FALSE;
-- ultime esecuzioni
SELECT status, sources_ok, sources_failed, errors FROM buby_travel_dw.pipeline_runs ORDER BY ts DESC LIMIT 5;
```
