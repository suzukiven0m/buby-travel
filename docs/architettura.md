# Architettura dell'app

Come sono fatti i pezzi del progetto e come si parlano. I diagrammi sono
generati da sorgenti D2 (`docs/diagrams/`): per modificarli leggi la
[mini guida D2](diagrams/README.md).

Colori ovunque: **blu = team DA** (dati), **verde = team WSA** (web),
**ambra = condiviso** tra i due team.

## 1. Vista d'insieme

![Vista d'insieme dell'app](diagrams/architettura.svg)

- Il **frontend** (WSA, `frontend/`) è una app **React 19 + Vite + TypeScript**
  (Control Room): Command Center (dashboard KPI), Reputazione AI, Booking
  Intelligence (ricerca), Smart Inbox HITL e login, con Command Palette.
  Consuma le API del backend; inbox e login usano un fallback dimostrativo
  finché gli endpoint dedicati (`/api/auth/login`, `/api/guest-requests`) non
  sono attivi.
- Il **backend** (WSA, `backend/`) è una FastAPI con 19 endpoint in **sola
  lettura**: non scrive mai nel database. Elenco completo in [api.md](api.md).
- Il **database** è un PostgreSQL unico (schema `buby_travel_dw`, container
  docker `buby-postgres`): contiene sia i dati puliti sia la qualità dati
  (`scarti`) e i log delle esecuzioni (`pipeline_runs`).
- La **pipeline** (DA, `pipeline/`) è l'unico pezzo che **scrive** nel
  database: estrae dai 6 database sorgente, pulisce e carica.
- Il **contratto** (`contract/CONTRATTO.md`) è l'accordo tra i team: la
  pipeline produce quello schema, il backend lo consuma. Si cambia solo
  insieme.

## 2. Una richiesta, passo per passo

![Sequence diagram di una richiesta API](diagrams/richiesta.svg)

Esempio: `GET /api/kpi/occupazione?struttura_id=S01&dal=2025-06-01&al=2025-08-31`.
Il router valida i parametri (date invertite → errore 422), prende una
connessione dal pool (`db.py`), esegue la SQL in sola lettura (timeout 15 s),
e pydantic trasforma le righe nel JSON di risposta. Dettagli e parametri di
ogni endpoint: [api.md](api.md).

## 3. Il viaggio dei dati (pipeline ETL)

![Flusso della pipeline ETL](diagrams/pipeline.svg)

Fedele a `pipeline/flow.py` (flow `buby_travel_etl_multi_db`):

1. **Estrazione** — ogni database sorgente (uno per struttura) viene letto
   separatamente; in demo i 6 DB sono generati da `crea_database_demo.py`
   a partire dai CSV in `pipeline/data/`.
2. **Unione e profiling** — le fonti confluiscono in un dataset per tabella;
   una fotografia della qualità dei dati.
3. **Pulizia** — formati (date, importi, voti), categoriche (refusi, alias),
   valori mancanti, outlier (limiti rigidi + flag IQR), regole di business.
4. **Quarantena** — le righe che non rispettano le regole finiscono nella
   tabella `scarti` con il motivo e il record originale (mai perse).
5. **Validazione e carico** — controllo finale, poi INSERT/UPDATE nel DW.
6. **Monitoraggio** — ogni esecuzione è registrata in `pipeline_runs`
   (SUCCESS, PARTIAL se qualche fonte fallisce, ERROR).

Il backend espone questi risultati negli endpoint `/api/monitoraggio/*`.
Istruzioni per eseguire la pipeline: [pipeline/README.md](../pipeline/README.md).

## 4. Lo schema del database (tabelle principali)

![ER delle tabelle principali](diagrams/schema.svg)

- `strutture` è il centro: camere, occupazione e (tramite le camere)
  prenotazioni vi si collegano.
- `prenotazioni` referenzia la camera con la coppia `(id_struttura, tipologia)`.
- `recensioni` si collega alla prenotazione: la struttura si ricava da lì,
  senza duplicare dati. La vista `v_recensioni` (usata dall'API) aggiunge
  struttura, camera e canale.
- `scarti` non ha FK: è la quarantena della pipeline, con il record originale.

Il diagramma mostra solo le colonne chiave: il DDL completo è in
`pipeline/config.py`, il significato di ogni campo in
[dizionario_dati.md](dizionario_dati.md) (a cura del team DA).
