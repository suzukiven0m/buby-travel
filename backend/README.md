# backend/ - API FastAPI + PostgreSQL (team Web)

Server di sola lettura sopra il data warehouse `buby_travel_dw`, caricato dalla
pipeline del team Dati. Espone anagrafiche, prenotazioni, recensioni, KPI e
monitoraggio al frontend. Niente ORM: psycopg2 e SQL parametrizzato. Il database
è di proprietà della pipeline: il backend non migra nulla.

## Avvio rapido

Dalla root del repo: `./dev.sh` avvia database, backend (:8000) e frontend
(:5173) insieme; Ctrl-C li ferma tutti. Prerequisiti: venv del repo creato e
DW demo caricato (vedi `pipeline/README.md`).

Solo backend, passo per passo:

1. Python 3.12 e virtualenv del repo attivo: `source .venv/bin/activate`
   dalla root (il venv è creato con `uv`, non ha `pip`).
2. Container del database acceso: `docker start buby-postgres`.
3. DW demo già caricato (`crea_database_demo.py` + `flow.py`, vedi `pipeline/README.md`).

```bash
# dalla root del repo, con il venv attivo
uv pip install -r backend/requirements.txt

cd backend
cp .env.example .env        # poi adatta DATABASE_URL al tuo Postgres
uvicorn app.main:app --reload
```

- API: <http://localhost:8000/api/health>
- Swagger: <http://localhost:8000/docs>
- Elenco endpoint e forma delle risposte: `contract/CONTRATTO.md`, sezione 3.

## Configurazione (.env)

| Variabile | Default | Significato |
|-----------|---------|-------------|
| `DATABASE_URL` | nessuna | `postgresql://utente:password@host:porta/db` |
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
errori 404/422, valori KPI confrontati con query SQL di controllo.

## Struttura

```
app/
├── main.py        app FastAPI, CORS, /api/health
├── db.py          pool psycopg2, helper per query paginate
├── schemas.py     modelli Pydantic di risposta
└── routers/       anagrafiche, prenotazioni, recensioni, kpi, monitoraggio, guest-requests
tests/             pytest contro il DW demo
```

## Regole

1. Le risposte hanno la forma promessa nel contratto (`contract/CONTRATTO.md`);
   gli esempi in `contract/esempi/` sono risposte reali del server.
2. SQL sempre parametrizzato (`%s`); identificatori solo via whitelist.
3. Un nuovo KPI = una query + una route in `app/routers/kpi.py` + modello in `schemas.py`.
4. Auth e bozze AI non sono in questa iterazione: l'API è di sola lettura.
