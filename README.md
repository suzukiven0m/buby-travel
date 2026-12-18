# Buby Travel

Progetto didattico ITS Academy. Il cliente "Buby Group" è fittizio: serve a
simulare un vero progetto con due team che devono collaborare. Una catena di
6 strutture, 3 sul lago e 3 in montagna.

Stato attuale del progetto: [report in una pagina](docs/report_stato_progetto.md).

## Chi fa cosa

| Team | Compito | Cartelle |
|------|---------|----------|
| Dati / AI (DA) | Pulire i dati, analizzarli, elaborare recensioni ed email | `data/`, `pipeline/`, `ai/` |
| Web (WSA) | Esporre i dati con un'API e costruire l'interfaccia | `backend/`, `frontend/` |

I due team si parlano tramite il [contratto dati](contract/CONTRATTO.md):
un accordo scritto su quali dati vengono scambiati e in quale formato.

## Mappa delle cartelle

```
buby/
├── contract/     il contratto dati: schema + esempi (accordo tra i team)
├── data/         enriched: output JSONL del triage AI
├── pipeline/     ETL Prefect: 6 database sorgente → DW PostgreSQL; CSV demo in pipeline/data/
├── ai/           triage AI (sentiment, urgenza, categoria) + modello sentiment
├── backend/      API FastAPI in sola lettura sul DW
├── frontend/     interfaccia React: dashboard, ricerca, reputazione, inbox
└── docs/         dizionario dei dati, architettura, stato del progetto
```

## Il progetto a colpo d'occhio

- [Architettura](docs/architettura.md): componenti, una richiesta API passo per
  passo, flusso della pipeline, schema del database (con diagrammi).
- [Repo e collaborazione](docs/repo.md): chi tocca cosa, workflow branch + PR.
- [Mini guida D2](docs/diagrams/README.md): come modificare i diagrammi.

## Come si lavora

1. I due team scrivono insieme il contratto. Il team Web intanto costruisce
   l'app con dati finti (mock) presi dagli esempi.
2. Il team Dati prepara i dati veri con la pipeline. Il team Web continua con i mock.
3. Si sostituiscono i mock con i dati veri. Se il contratto è stato rispettato,
   lo scambio è semplice. Poi test e demo.

Oggi l'integrazione è completa: il DW demo ha dati veri, 270 recensioni con
sentiment, API e frontend funzionanti.

Regola d'oro: il contratto si congela il 30 dicembre. Fino ad allora si cambia
solo con l'accordo di entrambi i team.

## Piccolo glossario

- Contratto dati: documento che dice "ti mando questi campi, in questo formato".
- Mock: dati finti ma con la forma giusta, per lavorare senza aspettare i dati veri.
- JSONL: file di testo dove ogni riga è un oggetto JSON. Una riga = un messaggio.
- Pipeline: catena di script. Ogni passo prende dati, li trasforma, li salva.
- KPI: numeri che riassumono l'andamento, come tasso di occupazione e voto medio.

## Obiettivi del cliente

1. Capire cosa influenza la soddisfazione e la reputazione degli ospiti.
2. Prevedere la domanda e aiutare le decisioni sui prezzi.
3. Dare alla direzione una dashboard e un assistente per le richieste degli ospiti.
