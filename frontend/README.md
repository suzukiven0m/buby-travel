# frontend/ — L'interfaccia web (team Web)

La dashboard della direzione di Buby Travel. L'idea è semplice: **ogni KPI sta
in un box (una "card") che puoi spostare e ridimensionare**, così ognuno si
costruisce la dashboard che preferisce. Stile minimalista: card bianche, un
accento blu, niente framework CSS.

Non serve sapere React per provarla: segui l'avvio qui sotto e clicca in giro.
Se invece vuoi metterci mano, la sezione "Aggiungere un widget" è il punto di
partenza.

## Avvio rapido

Prerequisiti:

1. **Node.js 22 o superiore** (`node --version` per controllare).
2. **Il backend già acceso** con il DB demo caricato: segui `backend/README.md`
   (a sua volta punta a `pipeline/README.md` per `crea_database_demo.py` + `flow.py`).
   Senza backend la dashboard si apre lo stesso, ma ogni card mostra un errore
   leggibile — niente schermate bianche.

```bash
cd frontend
npm install        # solo la prima volta: scarica le dipendenze
npm run dev        # apre http://localhost:5173
```

Il server di sviluppo inoltra le chiamate `/api` al backend su porta 8000
(proxy): per questo il backend va acceso prima, ma non devi configurare nulla.

Altri comandi utili:

| Comando | Cosa fa |
|---------|---------|
| `npm run build` | controlla i tipi TypeScript e prepara la versione di produzione |
| `npm test` | esegue i test sulle funzioni di layout (vitest) |

## Cosa puoi fare

- **Dashboard** (`/`): la griglia dei KPI. Premi **Modifica layout** e poi:
  - trascina una card dalla maniglia ⠿ per spostarla;
  - tira l'angolo in basso a destra per ridimensionarla;
  - oppure usa i pulsanti sotto la card: frecce per muoverla, **S/M/L** per le
    taglie, **✕** per rimuoverla (funziona anche senza mouse, da tastiera);
  - il pannello **Aggiungi widget** rimette in dashboard ciò che hai tolto;
  - **Ripristina default** torna alla disposizione iniziale.
  Il contenuto si adatta al box: piccolo → solo il numero, largo → anche il
  grafico. I filtri in alto (struttura, periodo, granularità) valgono per tutte
  le card.
- **Prenotazioni** (`/prenotazioni`): cerca e filtra le prenotazioni
  (struttura, periodo, stato, canale), con paginazione.
- **Recensioni** (`/recensioni`): stessa cosa per le recensioni.

## Cosa c'è e cosa manca (onestamente)

| Stato | Cosa |
|-------|------|
| ✅ Funzionante | Occupazione, Reputazione, Domanda: numeri e grafici veri dal backend |
| ✅ Funzionante | Sposta/ridimensiona/aggiungi/rimuovi card, salvataggio del layout |
| ✅ Funzionante | Ricerca prenotazioni e recensioni con filtri e paginazione |
| 🚧 Segnaposto | **Forecast, Sentiment, Prezzo dinamico**: card "in arrivo" con scritto chi le deve riempire (team Dati) e quale endpoint arriverà. I modelli ML non esistono ancora |
| 🚧 Dati demo | Il DB demo ha **0 recensioni**: la pagina recensioni è vuota per davvero, non è un bug. Il periodo di default dei filtri è l'estate 2025, dove stanno i dati demo |
| ❌ Non in questa iterazione | **Login e layout per utente**: il layout è salvato nel browser (localStorage), vedi sotto. Niente assistente AI (scope concordato col backend) |
| ❌ Solo desktop | Sotto 768px (telefono) la dashboard diventa una colonna in **sola lettura**: si guarda, non si sposta. Drag e resize sono pensati per desktop/tablet |

### Il limite del localStorage, spiegato facile

Il tuo layout personalizzato vive in **localStorage**: una piccola memoria che
il browser tiene per questo sito, su questo computer. Vuol dire che:

- se cancelli i dati del browser, la dashboard torna quella di default;
- se apri il sito da un altro computer (o un altro browser), non ritrovi il
  tuo layout;
- non c'è un "tuo account": chiunque usi questo browser vede lo stesso layout.

Upgrade previsto (`plans/frontend-wireframe.md`): login + endpoint
`/api/preferenze` per salvare il layout per utente. La chiave `buby.layout.v1`
è già pensata per essere letta e inviata al server al primo login, non buttata.

## Struttura del codice

```
src/
  api/          client.ts (fetch + errori + hook useDati), tipi.ts (forme API)
  dashboard/    layout.ts (funzioni pure + test), Griglia, CardKpi, ModificaLayout
  widgets/      registry.tsx (catalogo) + un file per widget
  components/   Filtri, TabellaDati
  pages/        Dashboard, Prenotazioni, Recensioni
  filtri.ts     FiltriGlobali + default (periodo demo 2025-06-01 → 2025-08-31)
  format.ts     numeri/valute in formato italiano
  styles.css    token CSS + tutti gli stili
```

## Aggiungere un widget

1. Crea `src/widgets/MioKpi.tsx`: usa l'hook `useDati` per chiamare l'endpoint
   (gestisce da solo caricamento ed errori).
2. Aggiungi una voce a `REGISTRO` in `src/widgets/registry.tsx`: id, titolo,
   categoria, stato, endpoint, taglie default/min/max, componente.
3. Fatto: griglia e layout non si toccano. Il widget compare nel pannello
   "Aggiungi widget". Se l'endpoint non esiste ancora, usa `Segnaposto` come
   i widget "in arrivo".

## Piccolo glossario

- **Widget / card:** un box della dashboard con dentro un KPI.
- **KPI:** un numero che riassume l'andamento (es. tasso di occupazione).
- **localStorage:** memoria del browser, per sito e per computer (vedi sopra).
- **Proxy:** il server di sviluppo gira le chiamate `/api` al backend, così
  il browser parla con un solo indirizzo.
- **Container query:** regola CSS che adatta il contenuto alla larghezza del
  box, non a quella dello schermo.

## Regole

1. Il frontend parla **solo col backend**, mai direttamente col database o coi file.
2. Semplice e leggibile prima che bello: è una demo didattica.
3. Accessibilità: movimento da tastiera coi pulsanti visibili (la maniglia ⠿ è
   decorativa), annunci per screen reader, tabelle scorribili da tastiera,
   animazioni disattivate se il sistema chiede `prefers-reduced-motion`.

## Chi lavora qui

Il team **Web Solutions Architect**.