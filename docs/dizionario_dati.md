# Dizionario dati

Ogni campo del database, spiegato in parole semplici. I tipi sono quelli reali
del DDL in `pipeline/config.py` (schema `buby_travel_dw`) e di `ai/schema.sql`
(schema `buby_travel_ai`). Gli esempi vengono dai dati demo.

Come leggere le tabelle: PK = chiave primaria (identifica la riga),
FK = riferimento a un'altra tabella. "Nullable" = può essere vuoto (NULL).

## Dominio (elenchi di riferimento)

### aree

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `area` | VARCHAR(20), PK | Zona delle strutture | `lago`, `montagna` |

### paesi

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `codice_paese` | CHAR(2), PK | Codice paese ISO | `IT`, `DE` |
| `nome` | VARCHAR(60) | Nome del paese | `Italia` |

### trattamenti

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `codice_trattamento` | VARCHAR(2), PK | Tipo di soggiorno | `RO`, `BB`, `HB`, `FB` |
| `descrizione` | VARCHAR(40) | Cosa include | `Pernottamento e colazione` |

RO = solo pernottamento, BB = colazione, HB = mezza pensione, FB = pensione completa.

### canali

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `canale` | VARCHAR(30), PK | Da dove arriva la prenotazione | `Sito ufficiale`, `StayHub` |
| `tipo` | VARCHAR(30) | Famiglia del canale | `Diretto`, `Portale (OTA)` |
| `commissione_pct` | NUMERIC(5,2) | Commissione trattenuta dal canale (0-100) | `17.00` |
| `note` | TEXT, nullable | Descrizione libera | `Parità tariffaria con il sito` |

## Anagrafiche

### strutture

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_struttura` | CHAR(3), PK | Codice struttura, da S01 a S06 | `S01` |
| `nome` | VARCHAR(60), unico | Nome della struttura | `Hotel Riva del Lago` |
| `comune` | VARCHAR(60) | Comune | `Orta San Giulio` |
| `provincia` | CHAR(2) | Sigla provincia | `NO` |
| `area` | VARCHAR(20), FK aree | Lago o montagna | `lago` |
| `tipo_struttura` | VARCHAR(20) | Categoria | `Hotel` |
| `stelle` | SMALLINT, nullable | Classificazione 1-5 | `4` |
| `unita_totali` | SMALLINT | Numero totale di camere/unità | `36` |
| `servizi` | TEXT, nullable | Elenco servizi | `Spa, terrazza sul lago` |
| `fonte` | VARCHAR(40) | Database sorgente di provenienza | `db_riva_del_lago` |
| `dq_flags` | TEXT, nullable | Segnalazioni di qualità sui dati | |

### periodi_apertura

Quando apre ogni struttura. Le date sono MM-GG e si ripetono ogni anno.
PK: (`id_struttura`, `inizio_mm_gg`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_struttura` | CHAR(3), FK strutture | Struttura | `S01` |
| `inizio_mm_gg` | CHAR(5) | Giorno di apertura (mese-giorno) | `03-01` |
| `fine_mm_gg` | CHAR(5) | Giorno di chiusura (mese-giorno) | `11-15` |

### camere

Tipologie di camera per struttura. PK: (`id_struttura`, `tipologia`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_struttura` | CHAR(3), FK strutture | Struttura | `S01` |
| `tipologia` | VARCHAR(30) | Tipo di camera | `Suite`, `Doppia` |
| `n_unita` | SMALLINT | Quante camere di questo tipo | `6` |
| `capienza_max` | SMALLINT | Ospiti massimi per camera | `4` |
| `fonte` | VARCHAR(40) | Database sorgente | `db_riva_del_lago` |

### stagionalita

Fasce di stagione per area e anno. PK: `id_stagionalita`.

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_stagionalita` | VARCHAR(30), PK | Codice area-data | `lago-2025-06-01` |
| `area` | VARCHAR(20), FK aree | Zona | `lago` |
| `stagione` | VARCHAR(10) | Fascia: chiusura, bassa, media, alta, altissima | `alta` |
| `periodo` | VARCHAR(10), nullable | inverno o estate | `estate` |
| `data_inizio` | DATE | Inizio fascia | `2025-06-01` |
| `data_fine` | DATE | Fine fascia (inclusa) | `2025-08-31` |
| `dq_flags` | TEXT, nullable | Segnalazioni di qualità | |

### eventi

Eventi sul territorio. PK: (`evento`, `data_inizio`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `evento` | VARCHAR(80) | Nome dell'evento | `Festival del Lago` |
| `data_inizio` | DATE | Inizio | `2025-07-10` |
| `area` | VARCHAR(20), FK aree | Zona | `lago` |
| `data_fine` | DATE | Fine (inclusa) | `2025-07-12` |
| `note` | TEXT, nullable | Descrizione libera | |

## Tariffe e promozioni

### promozioni

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `codice_promo` | VARCHAR(10), PK | Codice sconto | `EARLY60`, `SKI3` |
| `descrizione` | TEXT | Cosa offre | `Sconto prenotazione anticipata` |
| `sconto_pct` | NUMERIC(5,2) | Percentuale di sconto (0-100) | `10.00` |

### promozioni_canali

Su quali canali vale ogni promozione. PK: (`codice_promo`, `canale`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `codice_promo` | VARCHAR(10), FK promozioni | Promozione | `EARLY60` |
| `canale` | VARCHAR(30), FK canali | Canale ammesso | `Sito ufficiale` |

### listino

Prezzi per struttura, tipologia e stagione. PK: (`id_struttura`, `tipologia`,
`data_inizio`). La coppia struttura-tipologia deve esistere in `camere`.

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_struttura` | CHAR(3) | Struttura | `S01` |
| `tipologia` | VARCHAR(30) | Tipo di camera | `Suite` |
| `data_inizio` | DATE | Da quando vale il prezzo | `2025-06-01` |
| `data_fine` | DATE | Fino a quando (inclusa) | `2025-08-31` |
| `stagione` | VARCHAR(10) | Fascia di stagione | `alta` |
| `periodo` | VARCHAR(10), nullable | inverno o estate | `estate` |
| `id_stagionalita` | VARCHAR(30), FK stagionalita, nullable | Fascia di origine | `lago-2025-06-01` |
| `tariffa_notte_bb_eur` | NUMERIC(10,2) | Prezzo per notte con colazione, in EUR | `245.00` |
| `suppl_mezza_pensione_eur` | NUMERIC(10,2), nullable | Supplemento mezza pensione; NULL = non previsto | `25.00` |
| `suppl_pensione_completa_eur` | NUMERIC(10,2), nullable | Supplemento pensione completa; NULL = non previsto | `45.00` |
| `fonte` | VARCHAR(40) | Database sorgente | `db_riva_del_lago` |
| `dq_flags` | TEXT, nullable | Segnalazioni di qualità | |

## Dati operativi

### prenotazioni

Una riga per prenotazione. PK: `id_prenotazione`. La coppia struttura-tipologia
deve esistere in `camere`. Ogni riga è unica anche per (`fonte`,
`id_prenotazione_origine`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_prenotazione` | VARCHAR(30), PK | Codice unificato: struttura-anno-progressivo | `S01-BT25-01663` |
| `id_prenotazione_origine` | VARCHAR(20) | Codice nel database sorgente | `BT25-01663` |
| `fonte` | VARCHAR(40) | Database sorgente | `db_riva_del_lago` |
| `id_struttura` | CHAR(3) | Struttura | `S01` |
| `tipologia` | VARCHAR(30) | Tipo di camera | `Suite` |
| `data_prenotazione` | DATE | Quando è stata prenotata | `2025-03-27` |
| `check_in` | DATE | Arrivo | `2025-06-30` |
| `check_out` | DATE | Partenza, sempre dopo il check-in | `2025-07-07` |
| `notti` | SMALLINT | Notti di soggiorno | `7` |
| `lead_time_giorni` | SMALLINT | Giorni tra prenotazione e arrivo | `95` |
| `adulti` | SMALLINT | Numero adulti | `2` |
| `bambini` | SMALLINT | Numero bambini | `0` |
| `neonati` | SMALLINT | Numero neonati | `0` |
| `totale_ospiti` | SMALLINT | Somma di adulti, bambini e neonati | `2` |
| `eta_bambini` | SMALLINT[], nullable | Età dei bambini; NULL = non comunicate | `{4, 7}` |
| `codice_trattamento` | VARCHAR(2), FK trattamenti | Trattamento | `BB` |
| `canale` | VARCHAR(30), FK canali | Canale di prenotazione | `Agenzia viaggi` |
| `codice_promo` | VARCHAR(10), FK promozioni, nullable | Sconto applicato; NULL = nessuno | `EARLY60` |
| `importo_totale_eur` | NUMERIC(10,2) | Totale pagato, in EUR | `2043.03` |
| `prezzo_medio_notte_eur` | NUMERIC(10,2) | Importo diviso le notti | `291.86` |
| `stato` | VARCHAR(10) | confermata, cancellata o no-show | `confermata` |
| `cancellata` | BOOLEAN | Calcolata dallo stato: true se cancellata | `false` |
| `data_cancellazione` | DATE, nullable | Quando è stata cancellata | |
| `codice_paese` | CHAR(2), FK paesi | Paese del cliente | `IT` |
| `codice_cliente` | VARCHAR(10) | Cliente (anonimizzato) | `CL166017` |
| `note` | TEXT, nullable | Note libere | |
| `is_outlier_prezzo_medio_notte_eur` | BOOLEAN | Prezzo anomalo rispetto alla norma | `false` |
| `is_outlier_lead_time_giorni` | BOOLEAN | Anticipo anomalo | `false` |
| `is_outlier_notti` | BOOLEAN | Durata anomala | `false` |
| `dq_flags` | TEXT, nullable | Segnalazioni di qualità | |
| `caricato_il` | TIMESTAMPTZ | Quando la pipeline ha caricato la riga | `2026-12-02T15:10:23Z` |

### occupazione_giornaliera

Una riga per struttura e giorno. PK: (`id_struttura`, `data`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_struttura` | CHAR(3), FK strutture | Struttura | `S01` |
| `data` | DATE | Giorno | `2025-07-01` |
| `camere_disponibili` | SMALLINT | Camere vendibili quel giorno | `36` |
| `camere_fuori_servizio` | SMALLINT | Camere non vendibili (manutenzione) | `1` |
| `camere_occupate` | SMALLINT | Camere vendute, mai più delle disponibili | `28` |
| `arrivi` | SMALLINT | Check-in del giorno | `9` |
| `partenze` | SMALLINT | Check-out del giorno | `7` |
| `ospiti_presenti` | SMALLINT | Ospiti in struttura | `54` |
| `ospiti_presenti_stimati` | BOOLEAN | true = valore stimato, non misurato | `false` |
| `ricavo_camere_eur` | NUMERIC(10,2) | Ricavo camere del giorno, in EUR | `6120.50` |
| `tasso_occupazione_pct` | NUMERIC(5,2), nullable | Occupate su disponibili, in %; NULL = struttura chiusa | `77.78` |
| `adr_eur` | NUMERIC(10,2), nullable | Ricavo medio per camera occupata | `218.59` |
| `is_outlier_adr_eur` | BOOLEAN | ADR anomalo | `false` |
| `fonte` | VARCHAR(40) | Database sorgente | `db_riva_del_lago` |
| `dq_flags` | TEXT, nullable | Segnalazioni di qualità | |
| `caricato_il` | TIMESTAMPTZ | Caricamento nella pipeline | |

### recensioni

Voti e testi. La struttura non è duplicata: si ricava dalla prenotazione
collegata. PK: `id_recensione`. Almeno uno tra voto e testo è presente.

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_recensione` | VARCHAR(40), PK | Codice unificato | `S02-REC-0176` |
| `id_recensione_origine` | VARCHAR(30) | Codice nel file sorgente | `REC-0176` |
| `fonte` | VARCHAR(40) | Database sorgente | `db_belvedere` |
| `id_prenotazione` | VARCHAR(30), FK prenotazioni | Soggiorno recensito | `S02-BT26-03708` |
| `data_recensione` | DATE | Quando è stata scritta | `2026-10-29` |
| `giorni_dopo_check_out` | SMALLINT | Giorni tra partenza e recensione | `0` |
| `voto_10` | NUMERIC(3,1), nullable | Voto normalizzato 0-10; NULL = solo testo | `6.5` |
| `voto_originale` | VARCHAR(20), nullable | Voto come scritto nel file | `6.5/10` |
| `piattaforma` | VARCHAR(30) | Dove è stata pubblicata | `StayHub` |
| `titolo` | TEXT, nullable | Titolo | `Poteva andare meglio` |
| `testo` | TEXT, nullable | Testo, con email e telefoni oscurati | `Wi-Fi lentissimo...` |
| `dq_flags` | TEXT, nullable | Segnalazioni di qualità | |
| `caricato_il` | TIMESTAMPTZ | Caricamento nella pipeline | |

Colonne sentiment (aggiunte con ALTER, tutte nullable: NULL se il testo manca
o l'analisi è saltata):

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `sentiment` | VARCHAR(10) | Giudizio complessivo: positivo, neutro, negativo | `positivo` |
| `sentiment_confidenza` | NUMERIC(4,3) | Sicurezza del modello, da 0 a 1 | `0.912` |
| `sentiment_metodo` | VARCHAR(30) | Chi ha deciso (modello, servizio, precalcolato) | `precalcolato` |
| `sentiment_frasi` | VARCHAR(10) | Giudizio dai singoli pezzi, anche misto | `misto` |
| `sentiment_testo_intero` | VARCHAR(10) | Giudizio sul testo intero | `positivo` |
| `sentiment_concordano` | BOOLEAN | I due giudizi coincidono; false = da ricontrollare | `true` |

### recensioni_motivi

I punti forti e deboli citati in ogni recensione, pezzo per pezzo.
PK: (`id_recensione`, `n_motivo`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_recensione` | VARCHAR(40), FK recensioni | Recensione di origine | `S02-REC-0176` |
| `n_motivo` | SMALLINT | Ordine del pezzo nella recensione | `1` |
| `categoria` | VARCHAR(40) | Argomento del pezzo (12 categorie, più `altro`) | `wi-fi e internet` |
| `sentiment` | VARCHAR(10) | positivo, neutro o negativo | `negativo` |
| `score_categoria` | NUMERIC(4,3), nullable | Sicurezza della categoria, 0-1 | `0.87` |
| `score_sentiment` | NUMERIC(4,3), nullable | Sicurezza del giudizio, 0-1 | `0.93` |
| `citazione` | TEXT | Il pezzo di testo originale | `Wi-Fi lentissimo` |
| `da_regola` | BOOLEAN | true = deciso da una regola, non dal modello | `false` |

Le 12 categorie: camera, comfort camera, pulizia, personale e servizio,
check-in e reception, colazione e ristorante, posizione, prezzo, rumore,
wi-fi e internet, piscina e relax, prenotazione e cancellazione.

## Qualità e monitoraggio

### scarti

Record rifiutati dalla pulizia, conservati per poterli correggere.
PK: `id`. Ogni scarto è unico per (`tabella`, `fonte`, `record_hash`, `motivo`).

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id` | BIGSERIAL, PK | Progressivo automatico | `1` |
| `tabella` | VARCHAR(30) | Tabella di destinazione | `prenotazioni` |
| `fonte` | VARCHAR(40) | Database sorgente | `db_belvedere` |
| `chiave` | TEXT, nullable | Chiave del record scartato | `BT25-00042` |
| `riga_sorgente` | INTEGER, nullable | Riga nel file sorgente | `42` |
| `motivo` | TEXT | Perché è stato scartato | `check_out precedente al check_in` |
| `record_hash` | CHAR(40) | Impronta del record, per non riscartarlo due volte | |
| `raw_record` | JSONB | Il record originale, completo | |
| `scartato_il` | TIMESTAMPTZ | Quando | |

### pipeline_logs

Messaggi della pipeline. PK: `id`.

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id` | BIGSERIAL, PK | Progressivo | `1` |
| `ts` | TIMESTAMPTZ | Quando | |
| `level` | VARCHAR(10) | Gravità | `INFO`, `WARNING`, `ERROR` |
| `logger` | TEXT, nullable | Componente che ha scritto | `flow` |
| `message` | TEXT, nullable | Messaggio | |

### pipeline_runs

Una riga per esecuzione della pipeline. PK: `id`.

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id` | BIGSERIAL, PK | Progressivo | `1` |
| `ts` | TIMESTAMPTZ | Quando è girata | |
| `status` | VARCHAR(10) | Esito: SUCCESS, PARTIAL (qualche fonte saltata), ERROR | `SUCCESS` |
| `records_extracted` | INTEGER, nullable | Record letti dalle fonti | `18064` |
| `records_rejected` | INTEGER, nullable | Record scartati | `6` |
| `records_inserted` | INTEGER, nullable | Record inseriti | `13882` |
| `records_updated` | INTEGER, nullable | Record aggiornati | `0` |
| `sources_ok` | SMALLINT, nullable | Fonti lette con successo | `6` |
| `sources_failed` | SMALLINT, nullable | Fonti fallite | `0` |
| `errors` | TEXT, nullable | Errori riscontrati | |
| `details` | JSONB, nullable | Dettaglio per fonte e tabella | |

## Viste (query pronte, non contengono dati propri)

### v_recensioni

Le recensioni con il soggiorno già collegato: tutte le colonne di `recensioni`
più `id_struttura`, `struttura` (nome), `tipologia`, `check_in`, `check_out`,
`canale`. È quella che legge l'API delle recensioni.

### v_sentiment_categorie

Cosa piace e cosa no, struttura per struttura e categoria per categoria.
Colonne: `id_struttura`, `struttura`, `categoria`, `citazioni` (quante),
`positive`, `neutre`, `negative`, `pct_positive` (percentuale di positive).

### v_riepilogo_fonti

Prenotazioni per fonte e struttura. Colonne: `fonte`, `id_struttura`,
`prenotazioni` (quante), `prenotazioni_con_flag` (quante con segnalazioni),
`primo_check_in`, `ultimo_check_in`.

## Schema AI (buby_travel_ai)

Separato dal DW: lo scrive il triage AI (`ai/classifica.py`), non la pipeline.
Lo crea `ai/schema.sql` al primo avvio. L'API guest-requests legge solo le
richieste email da qui.

### testi_classificati

| Campo | Tipo | Significato | Esempio |
|-------|------|-------------|---------|
| `id_testo` | TEXT, PK | Codice del testo: rec per recensioni, req per email | `req:REQ-0001` |
| `tipo` | TEXT | recensione o richiesta | `richiesta` |
| `id_struttura` | CHAR(3), nullable | Struttura, se nota; le email generiche non ce l'hanno | `S01` |
| `titolo` | TEXT, nullable | Titolo o oggetto | `Richiesta informazioni` |
| `testo` | TEXT | Il testo completo | |
| `lingua` | TEXT | Lingua del testo, default it | `it` |
| `ricevuto_il` | DATE, nullable | Data di ricezione | `2026-11-20` |
| `sentiment` | TEXT, nullable | positivo, neutro o negativo | `negativo` |
| `urgenza` | INT, nullable | 0 = nessuna, 1 = chiede risposta, 2 = urgente (parole come rimborso, subito) | `2` |
| `categoria` | TEXT, nullable | Categoria dominante, dalle 12 dei motivi | `prenotazione e cancellazione` |
| `confidence` | JSONB, nullable | Punteggi e metodo per sentiment, urgenza, categoria | |
| `classificatore` | TEXT | Metodo usato: mock, jev-latest, jev-1.13, sentiment-reale | `sentiment-reale` |
| `fonte` | TEXT, nullable | Da dove viene il sentiment: servizio, modello locale, precalcolato, mock | `precalcolato` |
| `classificato_il` | TIMESTAMPTZ | Quando è stato classificato | |

L'urgenza è decisa da regole sulle parole chiave, non da un modello.
La tabella non viene mai ricreata da zero: le migrazioni aggiungono colonne
senza perdere i dati esistenti.
