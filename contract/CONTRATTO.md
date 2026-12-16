# CONTRATTO DATI — Buby Travel

> STATO: **BOZZA** — allineato allo schema reale della pipeline e all'API implementata
> dal team Web. Da presentare al team Dati; congelamento previsto il **30 dicembre**
> (termine concesso dal cliente, freeze SAL 1 posticipato).
> Fonte di verità dello schema: DDL in `pipeline/config.py` (sezione `DDL_DW`).

## 1. Tabelle (dati strutturati)

Database PostgreSQL, schema **`buby_travel_dw`**. La pipeline Prefect (`pipeline/flow.py`)
estrae dai 6 DB sorgente, pulisce e carica qui. Il backend legge in sola lettura.

| Tabella | Cosa contiene | Campi principali |
|---------|---------------|------------------|
| `aree`, `paesi`, `trattamenti`, `canali` | Dominio (lookup) | codici + descrizioni |
| `strutture` | Le 6 strutture ricettive | `id_struttura` (S01…S06), `nome`, `area`, `localita`, `stelle`, `camere_totali` |
| `periodi_apertura` | Apertura stagionale per struttura | `id_struttura`, `data_inizio`, `data_fine` |
| `camere` | Tipologie di camera | `id_struttura`, `tipologia`, `n_camere`, `capienza_max` |
| `stagionalita` | Fasce di stagione per area/anno | `area`, `anno`, `stagione`, `data_inizio`, `data_fine` |
| `eventi` | Eventi sul territorio | `evento`, `area`, `data_inizio`, `data_fine` |
| `promozioni`, `promozioni_canali` | Sconti e canali ammessi | `codice_promo`, `sconto_pct`, `canale` |
| `listino` | Tariffe per struttura/tipologia/stagione | `id_struttura`, `tipologia`, `stagione`, `prezzo_notte_eur`, `data_inizio`, `data_fine` |
| `prenotazioni` | ~13.882 righe demo | `id_prenotazione` (es. `S01-BT25-00001`), `id_struttura`, `tipologia`, `check_in`, `check_out`, `notti`, `canale`, `stato` (confermata/cancellata/no-show), `importo_totale_eur`, `prezzo_medio_notte_eur`, `lead_time_giorni`, `codice_paese`, flag outlier e `dq_flags` |
| `occupazione_giornaliera` | ~2.778 righe demo | PK (`id_struttura`, `data`), `camere_disponibili`, `camere_occupate`, `ricavo_camere_eur`, `tasso_occupazione_pct`, `adr_eur`, `arrivi`, `partenze`, `ospiti_presenti` |
| `recensioni` | Voti e testi (FK `id_prenotazione`) | `voto_10` (0–10, anche null), `voto_originale`, `piattaforma`, `titolo`, `testo`, `data_recensione`, `sentiment`, `sentiment_confidenza`, `sentiment_metodo`, `sentiment_frasi`, `sentiment_testo_intero`, `sentiment_concordano` (questi ultimi nullable: NULL se testo assente o analisi saltata) |
| `v_recensioni` (vista) | Recensioni + soggiorno/struttura già joinati | colonne di `recensioni` + `id_struttura`, `struttura`, `tipologia`, `check_in`, `check_out`, `canale` |
| `scarti`, `pipeline_logs`, `pipeline_runs` | Qualità e monitoraggio ETL | `motivo`, `raw_record`, `status`, contatori record |
| `v_riepilogo_fonti` (vista) | Prenotazioni per fonte/struttura | `fonte`, `id_struttura`, `prenotazioni`, `prenotazioni_con_flag` |

Per ogni campo: nome, tipo, significato, esempio → dizionario dati (`docs/dizionario_dati.md`,
da completare dal team Dati sui nomi reali qui sopra).

**Nota demo**: il DW demo contiene 270 recensioni (`pipeline/data/recensioni.csv` rigenerato
nel formato nuovo da `pipeline/rigenera_recensioni.py`, ognuna collegata a una prenotazione
reale) **con sentiment popolato**: senza torch il sentiment arriva dal file precalcolato
`pipeline/data/sentiment_precalcolato.json` (su git, ~330 KB), quindi l'esecuzione demo è
`SUCCESS`. `PARTIAL` solo se il precalcolato manca/è corto con policy `skip` (il sentiment già
salvato non viene cancellato). Per ricalcolare col modello o col servizio: runbook in
`pipeline/README.md` ("Provare il sentiment completo").

## 2. Formato di scambio

- Sorgenti → pipeline: CSV (una riga = un record, intestazione con i nomi dei campi).
- Testi elaborati: **JSONL** (una riga = un messaggio, oggetto JSON).
- API → frontend: **JSON**, date ISO `AAAA-MM-GG`, testi UTF-8, importi in EUR (numero).
- Liste operative paginate: `?page=1&page_size=50` (max 200) →
  `{"totale": N, "page": 1, "page_size": 50, "risultati": [...]}`.
- Filtri periodo sempre `dal`/`al` (inclusi), con validazione `dal <= al` (422 se invertiti).

## 3. API (come il frontend legge i dati)

Base URL dev: `http://localhost:8000`. Swagger: `/docs`. Tutte le risposte sono JSON;
errori: 404 (non trovato), 422 (parametri non validi). Esempi reali in `esempi/`.

### Anagrafiche

| Endpoint | Parametri | Risposta |
|----------|-----------|----------|
| `GET /api/strutture` | `area` | lista strutture |
| `GET /api/strutture/{id_struttura}` | — | dettaglio + `camere` + `periodi_apertura` |
| `GET /api/camere` | `struttura_id` | lista camere |
| `GET /api/canali` | — | lista canali |
| `GET /api/promozioni` | — | promozioni + `canali` ammessi |
| `GET /api/listino` | `struttura_id`, `tipologia`, `dal`, `al` | tariffe sovrapposte al periodo |
| `GET /api/stagionalita` | `area`, `anno` | fasce sovrapposte all'anno |
| `GET /api/eventi` | `area`, `dal`, `al` | eventi sovrapposti al periodo |

### Prenotazioni e recensioni

| Endpoint | Parametri | Risposta |
|----------|-----------|----------|
| `GET /api/prenotazioni` | `struttura_id`, `dal`, `al` (su `check_in`), `stato`, `canale`, `tipologia`, `page`, `page_size` | pagina di prenotazioni → `esempi/prenotazioni.json` |
| `GET /api/prenotazioni/{id_prenotazione}` | — | dettaglio + `recensioni` collegate |
| `GET /api/recensioni` | `struttura_id`, `dal`, `al` (su `data_recensione`), `piattaforma`, `voto_min`, `voto_max`, `page`, `page_size` | pagina da `v_recensioni` (include i campi `sentiment_*`) → `esempi/recensioni.json` |
| `GET /api/recensioni/sentiment-categorie` | `struttura_id` | breakdown per struttura/categoria da `v_sentiment_categorie`: `citazioni`, `positive`, `neutre`, `negative`, `pct_positive` → `esempi/sentiment_categorie.json` |
| `GET /api/recensioni/{id_recensione}` | — | dettaglio recensione (include i campi `sentiment_*`) |

### KPI (aggregazioni ponderate)

| Endpoint | Parametri | Risposta |
|----------|-----------|----------|
| `GET /api/kpi/occupazione` | `struttura_id`, `dal`, `al`, `granularita=giorno\|mese` | `riepilogo` + `serie`: tasso = Σ occupate/Σ disponibili, ADR = Σ ricavo/Σ occupate, RevPAR = Σ ricavo/Σ disponibili → `esempi/kpi_occupazione.json` |
| `GET /api/kpi/reputazione` | `struttura_id`, `dal`, `al`, `granularita` | `riepilogo` (voto medio), `fasce` (0-2…8-10), `per_piattaforma`, `per_struttura`, `serie` |
| `GET /api/kpi/domanda` | `struttura_id`, `dal`, `al` (su `check_in`) | `riepilogo` (n. prenotazioni, tasso cancellazione, lead time, prezzo medio notte) + `mix_canale`, `mix_paese`, `mix_trattamento`. Importi/notti calcolati sulle non cancellate |

### Monitoraggio pipeline

| Endpoint | Parametri | Risposta |
|----------|-----------|----------|
| `GET /api/monitoraggio/runs` | `limit` (default 10, max 100) | ultime esecuzioni da `pipeline_runs` |
| `GET /api/monitoraggio/scarti` | `tabella`, `fonte`, `page`, `page_size` | `per_motivo` + pagina di scarti |
| `GET /api/monitoraggio/fonti` | — | riepilogo per fonte/struttura da `v_riepilogo_fonti` |
| `GET /api/health` | — | `{"status": "ok", "database": "up"}` |

### Smart Inbox (triage AI, sola lettura)

| Endpoint | Parametri | Risposta |
|----------|-----------|----------|
| `GET /api/guest-requests` | — | richieste email dal triage `buby_travel_ai.testi_classificati` (tipo='richiesta'): `category`, `urgenza`, `classificatore` ('sentiment-reale'), `draft_reply` (null, sola lettura). `id_struttura` è `""` per le richieste (email generiche, non legate a una struttura). Se lo schema AI manca → 404, il frontend usa un fallback demo etichettato |

## 4. Regole

- [x] Schema reale documentato (allineato al DDL della pipeline) — **da confermare dal team Dati**
- [x] Almeno 2–3 file di esempio in `esempi/` (risposte reali del server)
- [ ] Dizionario dati aggiornato in `docs/` (compito team Dati, sui nomi reali)
- [ ] Congelamento al 30 dicembre (freeze SAL 1 posticipato dal cliente)