# frontend/ - Buby Travel Control Room (team Web)

Interfaccia web per la direzione: React 19, Vite, TypeScript, Tailwind CSS v4,
Recharts. Mostra le 6 strutture reali della pipeline (`pipeline/data/strutture.csv`):

- Area Lago (86 unità): S01 Hotel Riva del Lago (36), S02 Hotel Belvedere (30),
  S03 Residence Le Palme (20).
- Area Montagna (76 unità): S04 Hotel Cime Bianche (32), S05 Chalet Alpino (18),
  S06 Hotel Monte Rosa (26).

## Avvio rapido

1. Node.js 22+ (`node --version`).
2. Backend FastAPI su porta 8000 (vedi `backend/README.md`). In sviluppo
   `vite.config.ts` inoltra `/api` a `http://localhost:8000`.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

Altri comandi:

- `npm run test`: test Vitest.
- `npm run build`: controllo tipi TypeScript + build di produzione.

## Le pagine

- Command Center: KPI reali di occupazione e domanda, filtri per area o
  struttura, confronto lago/montagna, grafici nel tempo, mix canali/paesi/
  trattamenti, simulatore What-If.
- Reputazione AI: voto medio e recensioni reali dal DW (270 nella demo),
  con sentiment esposto dall'API: badge per recensione e grafico per categoria.
- Booking Intelligence: ricerca paginata delle prenotazioni, filtri, export
  CSV della pagina, dettaglio.
- Smart Inbox: legge le email reali dal triage AI (`GET /api/guest-requests`).
  Le bozze di risposta e il login vero non ci sono ancora: il login è una demo
  dichiarata nell'interfaccia, le modifiche dell'Inbox vivono nel browser.
  Se lo schema AI manca, l'Inbox usa un fallback demo etichettato.
- Command Palette (Ctrl+K / Cmd+K): navigazione rapida tra viste e strutture.
