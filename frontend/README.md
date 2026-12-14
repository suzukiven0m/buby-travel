# frontend/ — Buby Travel Control Room (team Web)

Interfaccia web della direzione di Buby Travel in **React 19 + Vite + TypeScript + Tailwind CSS v4 + Recharts**, allineata alle **6 strutture reali della pipeline** (`pipeline/data/strutture.csv`):

- **Area Lago (3 strutture · 86 unità)**:
  - `S01` — Hotel Riva del Lago (Orta San Giulio, NO · 36 u.)
  - `S02` — Hotel Belvedere (Stresa, VB · 30 u.)
  - `S03` — Residence Le Palme (Cannobio, VB · 20 u.)
- **Area Montagna (3 strutture · 76 unità)**:
  - `S04` — Hotel Cime Bianche (Bardonecchia, TO · 32 u.)
  - `S05` — Chalet Alpino (Limone Piemonte, CN · 18 u.)
  - `S06` — Hotel Monte Rosa (Macugnaga, VB · 26 u.)

## Avvio rapido

1. **Node.js 22+** (`node --version`).
2. **Backend FastAPI** su porta `8000` (vedi `backend/README.md`). In dev `vite.config.ts` inoltra `/api` a `http://localhost:8000`.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

Altri comandi:

- `npm run test` — esegue i test Vitest (`properties.test.ts`, `client.test.ts`, `session.test.ts`, `intervallo.test.ts`)
- `npm run build` — controllo tipi TypeScript (`tsc --noEmit`) + build produzione Vite

## Sezioni della Control Room

- **Command Center**: KPI reali da `/api/kpi/occupazione` e `/api/kpi/domanda`, filtro rapido per Portafoglio (6), Area Lago (3), Area Montagna (3) o singola struttura (`S01`–`S06`), confronto live Lago vs Montagna, grafici temporali (`mese`/`giorno`), mix canali/paesi/trattamenti e simulatore What-If.
- **Reputazione AI**: legge `/api/kpi/reputazione` e `/api/recensioni` (DW demo: 270 recensioni reali con voto e testo; il sentiment è nel DW ma non ancora esposto dall'API).
- **Booking Intelligence**: ricerca paginata su `/api/prenotazioni`, filtri per area/struttura/stato/canale/tipologia, export CSV pagina e drawer di dettaglio.
- **Smart Inbox HITL & Login**: pronti per i futuri endpoint backend del collega (`POST /api/auth/login`, `GET/PATCH /api/guest-requests`), con fallback automatico in modalità dimostrativa sulle 6 strutture reali finché quegli endpoint non sono attivi.
- **Command Palette (`Ctrl+K` / `Cmd+K`)**: navigazione rapida tra viste, aree e singole strutture.
