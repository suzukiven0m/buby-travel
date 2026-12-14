# Riferimento API — Buby Travel

Backend FastAPI read-only sul DW `buby_travel_dw`. Setup e avvio: `backend/README.md`.
Contratto completo (schema tabelle + endpoint): `contract/CONTRATTO.md`.
Esempi di risposta reali: `contract/esempi/`.

## Convenzioni

- Base URL dev: `http://localhost:8000`, prefisso `/api`. Swagger su `/docs`.
- JSON, date ISO `AAAA-MM-GG`, importi EUR come numero.
- Liste paginate: `?page=1&page_size=50` (max 200) → `{totale, page, page_size, risultati}`.
- Filtri periodo: `dal`/`al` inclusi, `dal <= al` (422 se invertiti).
- Errori: `404` risorsa inesistente, `422` parametri non validi.

## Endpoint

| Metodo | Percorso | Parametri principali |
|--------|----------|----------------------|
| GET | `/api/health` | — |
| GET | `/api/strutture` | `area` |
| GET | `/api/strutture/{id_struttura}` | — (dettaglio con camere e periodi di apertura) |
| GET | `/api/camere` | `struttura_id` |
| GET | `/api/canali` | — |
| GET | `/api/promozioni` | — |
| GET | `/api/listino` | `struttura_id`, `tipologia`, `dal`, `al` |
| GET | `/api/stagionalita` | `area`, `anno` |
| GET | `/api/eventi` | `area`, `dal`, `al` |
| GET | `/api/prenotazioni` | `struttura_id`, `dal`, `al`, `stato`, `canale`, `tipologia`, `page`, `page_size` |
| GET | `/api/prenotazioni/{id_prenotazione}` | — (dettaglio + recensioni) |
| GET | `/api/recensioni` | `struttura_id`, `dal`, `al`, `piattaforma`, `voto_min`, `voto_max`, `page`, `page_size` |
| GET | `/api/recensioni/{id_recensione}` | — |
| GET | `/api/kpi/occupazione` | `struttura_id`, `dal`, `al`, `granularita=giorno\|mese` |
| GET | `/api/kpi/reputazione` | `struttura_id`, `dal`, `al`, `granularita` |
| GET | `/api/kpi/domanda` | `struttura_id`, `dal`, `al` |
| GET | `/api/monitoraggio/runs` | `limit` |
| GET | `/api/monitoraggio/scarti` | `tabella`, `fonte`, `page`, `page_size` |
| GET | `/api/monitoraggio/fonti` | — |

Note KPI:

- **Occupazione**: tasso ponderato (Σ occupate / Σ disponibili), ADR = Σ ricavo / Σ occupate,
  RevPAR = Σ ricavo / Σ disponibili; `riepilogo` + `serie` per giorno/mese.
- **Domanda**: conteggi su tutte le prenotazioni, importi/notti sulle non cancellate;
  mix per canale/paese/trattamento con `quota_pct`.
- **Reputazione**: voto medio `voto_10`, fasce da 2 punti, breakdown per piattaforma
  e struttura, trend mensile. Il DW demo contiene 270 recensioni con sentiment: senza torch
  il sentiment arriva dal file precalcolato `pipeline/data/sentiment_precalcolato.json` (su git),
  quindi il run è `SUCCESS` (`PARTIAL` solo se il precalcolato manca/è corto con policy `skip`).
  Per ricalcolarlo col modello o col servizio: runbook in `pipeline/README.md`. L'API espone
  voto e testo; le colonne sentiment nel DW non sono ancora nei modelli di risposta.
