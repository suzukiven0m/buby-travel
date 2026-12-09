# backend/ — API FastAPI + PostgreSQL (team Web)

Server read-only sopra il data warehouse `buby_travel_dw` caricato dalla pipeline
del team Dati (`pipeline/flow.py`). Espone anagrafiche, prenotazioni, recensioni,
KPI e monitoraggio pipeline al frontend. Niente ORM: psycopg2 + SQL parametrizzato,
il DB è di proprietà della pipeline e il backend non migra nulla.

## Avvio rapido

Dalla root del repo: `./dev.sh` avvia DB (`docker start buby-postgres`, se non già in ascolto su :5432), backend
(:8000) e frontend (:5173) insieme; Ctrl-C li ferma tutti. Prerequisiti: venv del
repo creato e DW demo caricato (vedi sotto).

Avvio manuale del solo backend — prerequisiti (come in `ai/README.md`):

1. Python 3.12 e virtualenv del repo attivo: `source .venv/bin/activate`
   dalla root del repo (il venv è creato con `uv` e non ha `pip`).
2. Il container del database acceso: `docker start buby-postgres`.
3. Il DW demo già caricato (vedi `pipeline/README.md`:
   `crea_database_demo.py` + `flow.py`).

```bash
# dalla root del repo, con il venv attivo
uv pip install -r backend/requirements.txt

cd backend
cp .env.example .env        # poi adatta DATABASE_URL al tuo Postgres
uvicorn app.main:app --reload
```

- API: <http://localhost:8000/api/health>
- Swagger: <http://localhost:8000/docs>
- Riferimento endpoint: `docs/api.md` e `contract/CONTRATTO.md`

## Configurazione (`.env`)

| Variabile | Default | Significato |
|-----------|---------|-------------|
| `DATABASE_URL` | — | `postgresql://utente:password@host:porta/db` (stessa convenzione della pipeline) |
| `DB_SCHEMA` | `buby_travel_dw` | Schema del DW |

Le connessioni sono in pool, in sola lettura (`default_transaction_read_only=on`,
`statement_timeout=15s`). Le password stanno in `.env`, mai nel codice.

## Test

```bash
# dalla root del repo, con il venv attivo
uv pip install -r backend/requirements-dev.txt
cd backend && python -m pytest tests/
```

I test girano contro il DW demo: forma delle risposte, filtri, paginazione,
errori 404/422 e valori KPI confrontati con query SQL di controllo.

## Struttura

```
app/
├── main.py        # FastAPI app, CORS, /api/health
├── db.py          # pool psycopg2, dependency, helper query paginate
├── schemas.py     # modelli Pydantic di risposta
└── routers/       # anagrafiche, prenotazioni, recensioni, kpi, monitoraggio
tests/             # pytest + TestClient contro il DW demo
```

## Regole

1. Gli endpoint restituiscono la forma promessa nel contratto (`contract/CONTRATTO.md`);
   gli esempi in `contract/esempi/` sono risposte reali del server.
2. SQL sempre parametrizzato (`%s`); identificatori solo via `psycopg2.sql` e whitelist.
3. Un nuovo KPI = una query + una route in `app/routers/kpi.py` + modello in `schemas.py`.
4. Auth e assistente AI non sono in questa iterazione (scope concordato: API read-only).

## Chi lavora qui

Il team **Web Solutions Architect**.