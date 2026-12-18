# Architettura dell'app

Come sono fatti i pezzi del progetto e come si parlano. I diagrammi sono
generati da sorgenti D2 (`docs/diagrams/`: per modificarli leggi la
[mini guida D2](diagrams/README.md)).

Colori ovunque: blu = team DA (dati), verde = team WSA (web), ambra = condiviso.

## 1. Vista d'insieme

![Vista d'insieme dell'app](diagrams/architettura.svg)

- Il frontend (WSA, `frontend/`) è una app React 19 + Vite + TypeScript:
  dashboard KPI, ricerca prenotazioni, reputazione, inbox. Consuma le API.
  Il login è ancora una demo dichiarata.
- Il backend (WSA, `backend/`) è una FastAPI con 21 endpoint in sola lettura:
  non scrive mai nel database. Elenco in [CONTRATTO.md](../contract/CONTRATTO.md),
  sezione 3.
- Il database è un PostgreSQL unico (schema `buby_travel_dw`, container
  `buby-postgres`): dati puliti, scarti e log delle esecuzioni. C'è anche uno
  schema separato `buby_travel_ai` per il triage, letto dall'endpoint guest-requests.
- La pipeline (DA, `pipeline/`) è l'unico pezzo che scrive nel DW: estrae dai
  6 database sorgente, pulisce e carica. Il triage AI (`ai/`) scrive solo nello
  schema AI.
- Il contratto (`contract/CONTRATTO.md`) è l'accordo tra i team: la pipeline
  produce quello schema, il backend lo consuma. Si cambia solo insieme.

## 2. Una richiesta, passo per passo

![Sequence diagram di una richiesta API](diagrams/richiesta.svg)

Esempio: `GET /api/kpi/occupazione?struttura_id=S01&dal=2025-06-01&al=2025-08-31`.
Il router valida i parametri (date invertite → errore 422), prende una
connessione dal pool, esegue la SQL in sola lettura (timeout 15 secondi) e
Pydantic trasforma le righe nel JSON di risposta.

## 3. Il viaggio dei dati (pipeline ETL)

![Flusso della pipeline ETL](diagrams/pipeline.svg)

Fedele a `pipeline/flow.py`:

1. Estrazione: ogni database sorgente (uno per struttura) viene letto
   separatamente. In demo i 6 DB sono generati da `crea_database_demo.py`
   a partire dai CSV in `pipeline/data/`.
2. Unione e profiling: le fonti confluiscono in un dataset per tabella,
   con una fotografia della qualità dei dati.
3. Pulizia: formati (date, importi, voti), alias e refusi, valori mancanti,
   outlier, regole di business.
4. Quarantena: le righe che non rispettano le regole finiscono in `scarti`
   con il motivo e il record originale. Mai perse.
5. Validazione e carico: controllo finale, poi inserimento o aggiornamento nel DW.
6. Monitoraggio: ogni esecuzione è registrata in `pipeline_runs`
   (SUCCESS, PARTIAL se qualche fonte fallisce, ERROR).

Il backend espone questi risultati negli endpoint `/api/monitoraggio/*`.
Istruzioni per eseguire la pipeline: [pipeline/README.md](../pipeline/README.md).

## 4. Lo schema del database

![ER delle tabelle principali](diagrams/schema.svg)

- `strutture` è il centro: camere, occupazione e prenotazioni vi si collegano.
- `prenotazioni` referenzia la camera con la coppia `(id_struttura`, `tipologia)`.
- `recensioni` si collega alla prenotazione: la struttura si ricava da lì,
  senza duplicare dati. La vista `v_recensioni` (usata dall'API) aggiunge
  struttura, camera e canale.
- `scarti` non ha chiavi esterne: è la quarantena della pipeline.

Il diagramma mostra solo le colonne chiave. Il DDL completo è in
`pipeline/config.py`, il significato di ogni campo nel
[dizionario dati](dizionario_dati.md).
