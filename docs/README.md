# docs/ - La documentazione

Indice dei documenti del progetto. La documentazione è un criterio di
valutazione: si scrive durante il progetto, non tutta alla fine.

| File | Contenuto | Chi lo cura |
|------|-----------|-------------|
| `dizionario_dati.md` | ogni campo del database: tipo, significato, esempio | Team Dati |
| `architettura.md` | com'è fatta l'app, con diagrammi | Team Web |
| `report_stato_progetto.md` | una pagina: cosa funziona, cosa manca, scadenze | Entrambi |
| `repo.md` | mappa del repo e workflow git (branch + PR) | Entrambi |
| `diagrams/` | sorgenti D2 + SVG dei diagrammi, con mini guida | Team Web |
| [`../contract/CONTRATTO.md`](../contract/CONTRATTO.md) | il patto sui dati e sulle API tra i team | Entrambi |
| [`../ai/README.md`](../ai/README.md) | triage AI: come funziona e cosa manca | Team Dati |
| [`../ai/Sentiment_v1/README.md`](../ai/Sentiment_v1/README.md) | notebook del modello sentiment | Team Dati |

L'avvio da zero è nei README di `backend/`, `frontend/`, `pipeline/` e nello
script `dev.sh`: non serve un documento in più.

## Regola

Ogni volta che si aggiunge un campo o si cambia una scelta tecnica, si
aggiorna il documento corrispondente. Bastano poche righe, ma subito.
