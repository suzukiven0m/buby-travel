#!/usr/bin/env bash
# Avvia DB + backend (:8000) + frontend (:5173) per lo sviluppo. Ctrl-C ferma tutto.
set -euo pipefail
cd "$(dirname "$0")"

# shortcut: se :5432 risponde il DB è già su (anche via buby-postgres-host); niente docker start
if ! ss -ltn | grep -q ':5432 '; then
  docker start buby-postgres >/dev/null 2>&1 \
    || echo "AVVISO: non riesco ad avviare buby-postgres (Docker o container mancante?)"
fi

if [[ ! -f .venv/bin/activate ]]; then
  echo "ERRORE: venv mancante. Crealo con: uv venv && uv pip install -r backend/requirements.txt" >&2
  exit 1
fi
source .venv/bin/activate

if [[ ! -f backend/.env ]]; then
  cp backend/.env.example backend/.env
  echo "AVVISO: creato backend/.env da .env.example — adatta DATABASE_URL al tuo Postgres."
fi

if ss -ltn | grep -q ':8000 '; then
  echo "ERRORE: porta 8000 già occupata (vecchia istanza di uvicorn?). Liberala e riprova." >&2
  exit 1
fi

pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
(cd backend && exec uvicorn app.main:app --reload) & pids+=($!)
(cd frontend && exec npm run dev -- --strictPort) & pids+=($!)
wait -n  # se uno dei due muore, il trap ferma anche l'altro
