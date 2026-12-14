# Il repository e come collaborare

Guida per chi non ha mai gestito un repo condiviso. Il repo è su GitHub:
`github.com/suzukiven0m/buby-travel`, branch principale **`master`**.

## Chi tocca cosa

![Mappa del repository con ownership](diagrams/repo.svg)

| Cartella | Team | Cosa contiene |
|----------|------|---------------|
| `data/` | DA | raw/clean/enriched (segnaposto vuoti; dati reali in `pipeline/data/` → DW) |
| `pipeline/` | DA | ETL Prefect, database demo, CSV |
| `docs/dizionario_dati.md` | DA | significato di ogni campo |
| `backend/` | WSA | API FastAPI + test |
| `frontend/` | WSA | interfaccia web React (Control Room: dashboard, reputazione, ricerca, inbox) |
| `docs/api.md`, `docs/architettura.md` | WSA | documentazione API e architettura |
| `contract/` | **insieme** | il patto su schema e formato dei dati |
| `README.md`, `PROJECT_OBJECTIVES.md` | **insieme** | obiettivi e regole |

**Regola d'oro:** ogni team lavora nelle proprie cartelle. Il contratto si
cambia solo insieme, mai da soli: è il confine tra i due team. Se ti serve
una modifica nella zona dell'altro team, se ne parla prima (issue o PR).

## Il flusso di lavoro: branch + Pull Request

Non si lavora mai direttamente su `master`. Ogni attività sta su un branch
e arriva su `master` solo tramite una Pull Request (PR) revisionata
dall'altro team.

![Workflow git: branch + PR](diagrams/git.svg)

I comandi, nell'ordine:

```bash
# 1. solo la prima volta: copia il repo sul tuo computer
git clone git@github.com:suzukiven0m/buby-travel.git
cd buby-travel

# 2. ogni volta che inizi: parti aggiornato
git pull origin master

# 3. un branch per la tua attività
git checkout -b feature/mio-lavoro

# 4. modifica i file nelle cartelle del tuo team

# 5. salva le modifiche con un messaggio chiaro
git add .
git commit -m "cosa ho fatto"

# 6. pubblica il branch su GitHub
git push -u origin feature/mio-lavoro
```

> **Se `git clone` (o `git push`) dà `Permission denied (publickey)`:** la tua
> chiave SSH non è caricata. O la carichi con `ssh-add ~/.ssh/id_ed25519`
> (serve un ssh-agent attivo), oppure passi a HTTPS: `gh auth login`, poi
> `git clone https://github.com/suzukiven0m/buby-travel.git`.

7. Su GitHub: apri una **Pull Request** verso `master` e descrivi cosa hai
   fatto e perché.
8. L'altro team **revisiona**: se chiede modifiche, fai commit extra sullo
   stesso branch e push — la PR si aggiorna da sola.
9. Quando è approvata: **Merge pull request** su GitHub.
10. Sul tuo computer: `git checkout master && git pull` — il tuo lavoro (e
    quello degli altri) ora è nel branch principale.

## Diagrammi

I diagrammi di questo progetto sono sorgenti D2 in `docs/diagrams/`.
Per modificarli e rigenerare gli SVG: [mini guida D2](diagrams/README.md).
