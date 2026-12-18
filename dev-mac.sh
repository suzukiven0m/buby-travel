#!/usr/bin/env bash
# Versione per Mac di dev.sh: avvia DB + backend (:8000) + frontend (:5173). Ctrl-C ferma tutto.
set -uo pipefail
cd "$(dirname "$0")"

# true se qualcuno ascolta sulla porta
in_ascolto() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

# database
if ! in_ascolto 5432; then
  if ! docker info >/dev/null 2>&1; then
    echo "Docker spento, lo apro..."
    open -a Docker
    for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
  fi
  docker start buby-postgres >/dev/null 2>&1 \
    || echo "AVVISO: non riesco ad avviare buby-postgres (Docker o container mancante?)"
  for _ in $(seq 1 15); do in_ascolto 5432 && break; sleep 1; done
fi

# venv python
if [[ ! -f .venv/bin/activate ]]; then
  echo "ERRORE: venv mancante. Crealo con: uv venv && uv pip install -r backend/requirements.txt" >&2
  exit 1
fi
source .venv/bin/activate

if [[ ! -f backend/.env ]]; then
  cp backend/.env.example backend/.env
  echo "AVVISO: creato backend/.env da .env.example, controlla DATABASE_URL."
fi

# pacchetti del frontend: installo se mancano o se package-lock.json è cambiato dopo un pull
if [[ ! -f frontend/node_modules/.package-lock.json \
   || frontend/package-lock.json -nt frontend/node_modules/.package-lock.json ]]; then
  echo "Installo i pacchetti del frontend..."
  (cd frontend && npm ci) || exit 1   # ci non modifica package-lock.json
fi

for porta in 8000 5173; do
  if in_ascolto $porta; then
    echo "ERRORE: porta $porta già occupata. Liberala con: kill \$(lsof -t -iTCP:$porta -sTCP:LISTEN)" >&2
    exit 1
  fi
done

pids=()
# fermo anche i figli (vite parte sotto npm, il worker sotto il reloader di uvicorn)
uccidi() { local f; for f in $(pgrep -P "$1"); do uccidi "$f"; done; kill "$1" 2>/dev/null; }
ferma() { local p; for p in "${pids[@]}"; do uccidi "$p"; done; wait 2>/dev/null; }
trap ferma EXIT
trap 'exit 0' INT TERM

(cd backend && exec uvicorn app.main:app --reload) & pids+=($!)
(cd frontend && exec npm run dev -- --strictPort) & pids+=($!)

echo
echo "Backend:  http://localhost:8000/docs"
echo "Frontend: http://localhost:5173"
echo "Ctrl-C per fermare tutto."
echo

# la bash del Mac non ha "wait -n": controllo ogni 2 secondi se uno dei due è morto
while kill -0 "${pids[0]}" 2>/dev/null && kill -0 "${pids[1]}" 2>/dev/null; do
  sleep 2
done
echo "Uno dei due si è fermato, chiudo anche l'altro."
