# Buby Travel — Progetto Laboratorio Integrato

> Progetto didattico ITS Academy. Il cliente "Buby Group" è **fittizio**:
> serve a simulare un vero progetto con due team che devono collaborare.

## Chi fa cosa

| Team | Compito | Cartelle di lavoro |
|------|---------|--------------------|
| **Dati / AI** (Data Analyst e AI Specialist) | Pulire i dati, analizzarli, elaborare testi ed email | `data/`, `pipeline/`, `ai/` |
| **Web** (Web Solutions Architect) | Costruire il sito: database, API, interfaccia | `backend/`, `frontend/` |

I due team si parlano tramite il **contratto dati** (`contract/`):
un accordo scritto su *quali dati* vengono scambiati e *in quale formato*.

## Mappa delle cartelle

```
buby/
├── contract/     ← il contratto dati: schema + esempi (accordo tra i team)
├── data/         ← raw/clean/enriched: segnaposto vuoti (flusso storico, non implementato)
├── pipeline/     ← ETL Prefect (flow.py): 6 DB sorgente → DW PostgreSQL; CSV in pipeline/data/
├── ai/           ← sentiment analysis (Sentiment_v1) + tutorial triage (codice non nel repo)
├── backend/      ← API (FastAPI) in sola lettura sul DW PostgreSQL
├── frontend/     ← interfaccia web React: dashboard, reputazione, ricerca, inbox
└── docs/         ← dizionario dei dati, architettura, istruzioni
```

Il componente di analisi del testo del team Dati è la **sentiment analysis**
delle recensioni (`ai/Sentiment_v1/` + `pipeline/sentiment.py`), documentata in
[`pipeline/README.md`](pipeline/README.md). [`ai/README.md`](ai/README.md) è un
tutorial per costruire un triage di recensioni/email (mock → Jev): il codice di
quel triage **non è nel repo**, è una guida didattica, non un componente attivo.

## Diagrammi (il progetto a colpo d'occhio)

- [Architettura dell'app](docs/architettura.md) — componenti, una richiesta
  API passo per passo, flusso della pipeline, schema del database
- [Repo e collaborazione](docs/repo.md) — chi tocca cosa, workflow branch + PR
- [Mini guida D2](docs/diagrams/README.md) — come modificare i diagrammi

## Come si lavora, passo per passo

> **Stato attuale:** integrazione completata — frontend costruito, DW demo
> caricato con dati veri (270 recensioni con sentiment), API e pipeline
> funzionanti. Le settimane qui sotto descrivono il processo previsto, non lo
> stato corrente.

1. **Settimana 1–2:** tutti insieme decidono il contratto dati (`contract/CONTRATTO.md`).
   Il team Web intanto costruisce l'app usando i **dati finti** (mock) negli esempi.
2. **Settimana 3–6:** il team Dati riempie `data/raw/`, scrive gli script in `pipeline/`
   e produce i dati veri. Il team Web continua con i mock.
3. **Settimana 7–8:** si sostituiscono i mock con i dati veri. Se il contratto è stato
   rispettato, lo scambio è semplice. Poi: test, demo finale.

**Regola d'oro:** il contratto si congela il **30 dicembre** (termine concesso
dal cliente dopo il SAL 1 del 20 novembre). Fino ad allora si cambia solo con
l'accordo di entrambi i team; dopo, il contratto è congelato.

## Piccolo glossario

- **Contratto dati:** documento che dice "ti mando questi campi, in questo formato".
- **Mock:** dati finti ma con la forma giusta, per lavorare senza aspettare i dati veri.
- **JSONL:** un file di testo dove ogni riga è un oggetto JSON completo.
  Comodo per testi ed email elaborati: una riga = un messaggio.
- **Pipeline:** catena di script. Ogni passo prende un file, lo trasforma, lo salva.
- **KPI:** numeri che riassuntano l'andamento (es. tasso di occupazione, voto medio).

## Obiettivi del caso Buby Travel (riassunto)

1. Capire cosa influenza la soddisfazione e la reputazione degli ospiti.
2. Prevedere la domanda e aiutare le decisioni sui prezzi.
3. Dare alla direzione una dashboard (occupazione + reputazione) e un assistente
   che aiuta a rispondere alle richieste degli ospiti.
