# Contratto dati - Buby Travel

Stato: concordato tra i team. La conferma formale dei due team avviene al
congelamento del 30 dicembre. Fino ad allora si modifica solo insieme.

## Cos'è

L'accordo tra il team Dati (DA) e il team Web (WSA) su quali dati esistono e su
come il frontend li legge. La pipeline carica i dati nel database, l'API li
espone, il frontend li mostra. Chi tocca una delle tre parti aggiorna questo
documento insieme all'altro team.

Fonte di verità dello schema: il DDL in `pipeline/config.py`.
Il significato di ogni campo è nel [dizionario dati](../docs/dizionario_dati.md).

## 1. Tabelle

Database PostgreSQL, schema `buby_travel_dw`. Lo scrive solo la pipeline
(`pipeline/flow.py`), che estrae dai 6 database sorgente, pulisce e carica.
Il backend legge in sola lettura.

| Tabella | Cosa contiene | Campi principali |
|---------|---------------|------------------|
| `aree`, `paesi`, `trattamenti`, `canali` | Elenchi di riferimento (codici e nomi) | codici, descrizioni |
| `strutture` | Le 6 strutture ricettive | `id_struttura` (S01-S06), `nome`, `area`, `comune`, `stelle`, `unita_totali` |
| `periodi_apertura` | Quando apre ogni struttura, ogni anno | `id_struttura`, `inizio_mm_gg`, `fine_mm_gg` (formato MM-GG) |
| `camere` | Tipologie di camera per struttura | `id_struttura`, `tipologia`, `n_unita`, `capienza_max` |
| `stagionalita` | Fasce di stagione per area e anno | `area`, `anno`, `stagione`, `data_inizio`, `data_fine` |
| `eventi` | Eventi sul territorio | `evento`, `area`, `data_inizio`, `data_fine` |
| `promozioni`, `promozioni_canali` | Sconti e canali dove valgono | `codice_promo`, `sconto_pct`, `canale` |
| `listino` | Prezzi per struttura, tipologia, stagione | `id_struttura`, `tipologia`, `stagione`, `tariffa_notte_bb_eur`, supplementi pensione, `data_inizio`, `data_fine` |
| `prenotazioni` | Le prenotazioni (circa 13.900 nella demo) | `id_prenotazione`, `id_struttura`, `check_in`, `check_out`, `notti`, `canale`, `stato`, `importo_totale_eur`, `lead_time_giorni`, flag outlier e `dq_flags` |
| `occupazione_giornaliera` | Giorno per giorno: camere e ricavi | `id_struttura`, `data`, `camere_disponibili`, `camere_occupate`, `ricavo_camere_eur`, `tasso_occupazione_pct`, `adr_eur`, `arrivi`, `partenze` |
| `recensioni` | Voti e testi, collegati a una prenotazione | `voto_10` (0-10), `piattaforma`, `titolo`, `testo`, `data_recensione`, colonne `sentiment_*` (nulle se il testo manca o l'analisi è saltata) |
| `recensioni_motivi` | Punti forti e deboli citati nelle recensioni | `id_recensione`, `categoria`, `sentiment`, `citazione` |
| `scarti`, `pipeline_logs`, `pipeline_runs` | Qualità e monitoraggio della pipeline | `motivo`, `raw_record`, `status`, contatori |
| `v_recensioni`, `v_sentiment_categorie`, `v_riepilogo_fonti` | Viste pronte: recensioni col soggiorno, sentiment per categoria, prenotazioni per fonte | derivate dalle tabelle sopra |

## 2. Formato di scambio

- Sorgenti verso pipeline: CSV, una riga per record, intestazione coi nomi dei campi.
- API verso frontend: JSON. Date in formato `AAAA-MM-GG`, testi UTF-8, importi in EUR.
- Liste lunghe paginate: `?page=1&page_size=50` (massimo 200). Risposta:
  `{"totale": N, "page": 1, "page_size": 50, "risultati": [...]}`.
- Filtri di periodo sempre `dal` e `al`, estremi inclusi. Se `dal` è dopo `al`,
  l'API risponde 422.
- JSONL (una riga JSON per messaggio) solo per l'output del triage AI in
  `data/enriched/`.

## 3. API

Base URL in sviluppo: `http://localhost:8000`. Prova interattiva: `/docs`
(Swagger, solo a server acceso). Risposte JSON. Errori: 404 non trovato,
422 parametri non validi. Esempi di risposte reali in `esempi/`.

| Endpoint | Parametri | Cosa restituisce |
|----------|-----------|------------------|
| `GET /api/strutture` | `area` | lista strutture |
| `GET /api/strutture/{id}` | | dettaglio con camere e periodi di apertura |
| `GET /api/camere` | `struttura_id` | lista camere |
| `GET /api/canali` | | lista canali |
| `GET /api/promozioni` | | promozioni con i canali ammessi |
| `GET /api/listino` | `struttura_id`, `tipologia`, `dal`, `al` | tariffe nel periodo |
| `GET /api/stagionalita` | `area`, `anno` | fasce di stagione dell'anno |
| `GET /api/eventi` | `area`, `dal`, `al` | eventi nel periodo |
| `GET /api/prenotazioni` | `struttura_id`, `dal`, `al` (su check-in), `stato`, `canale`, `tipologia`, `page`, `page_size` | pagina di prenotazioni ([esempio](esempi/prenotazioni.json)) |
| `GET /api/prenotazioni/{id}` | | dettaglio con recensioni collegate |
| `GET /api/recensioni` | `struttura_id`, `dal`, `al`, `piattaforma`, `voto_min`, `voto_max`, `page`, `page_size` | pagina di recensioni col sentiment ([esempio](esempi/recensioni.json)) |
| `GET /api/recensioni/sentiment-categorie` | `struttura_id` | sentiment per categoria: citazioni, positive, neutre, negative ([esempio](esempi/sentiment_categorie.json)) |
| `GET /api/recensioni/{id}` | | dettaglio recensione |
| `GET /api/kpi/occupazione` | `struttura_id`, `dal`, `al`, `granularita=giorno\|mese` | tasso di occupazione, ADR, RevPAR, serie nel tempo ([esempio](esempi/kpi_occupazione.json)) |
| `GET /api/kpi/reputazione` | `struttura_id`, `dal`, `al`, `granularita` | voto medio, fasce di voto, per piattaforma e struttura |
| `GET /api/kpi/domanda` | `struttura_id`, `dal`, `al` | prenotazioni, cancellazioni, lead time, prezzo medio, mix canali/paesi/trattamenti |
| `GET /api/monitoraggio/runs` | `limit` (default 10, max 100) | ultime esecuzioni della pipeline |
| `GET /api/monitoraggio/scarti` | `tabella`, `fonte`, `page`, `page_size` | scarti per motivo e pagina di dettaglio |
| `GET /api/monitoraggio/fonti` | | riepilogo prenotazioni per fonte e struttura |
| `GET /api/health` | | stato di API e database |
| `GET /api/guest-requests` | | richieste email dal triage AI: categoria, urgenza, bozza di risposta (null, sola lettura). Se lo schema AI manca risponde 404 e il frontend usa un fallback demo |

I KPI sono ponderati, non medie di medie: tasso = occupate totali / disponibili
totali, ADR = ricavo totale / occupate totali, RevPAR = ricavo totale /
disponibili totali. Il KPI domanda usa solo le prenotazioni non cancellate.

## 4. Sentiment nella demo

Il DW demo ha 270 recensioni con sentiment già popolato: senza torch la pipeline
usa il file precalcolato `pipeline/data/sentiment_precalcolato.json`, quindi la
demo gira senza modelli. Per ricalcolare col modello vero: runbook in
`pipeline/README.md`, sezione "Provare il sentiment completo".

## 5. Regole

- [x] Schema documentato e allineato al DDL della pipeline
- [x] Esempi di risposte reali in `esempi/`
- [x] Dizionario dati completato in `docs/dizionario_dati.md`
- [ ] Congelamento il 30 dicembre (termine concesso dal cliente): da lì il
      contratto si cambia solo con accordo dei due team
