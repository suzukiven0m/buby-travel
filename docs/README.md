# docs/ — La documentazione (consegna obbligatoria)

La documentazione è uno dei criteri di valutazione: va scritta **durante**
il progetto, non tutta alla fine.

## Cosa c'è qui (e cosa manca)

| File | Contenuto | Chi lo cura |
|------|-----------|-------------|
| `dizionario_dati.md` | Ogni campo: nome, tipo, significato, esempio (in completamento sui nomi reali del DW) | Team Dati |
| `architettura.md` | Schema dell'app: componenti e come si parlano (con diagrammi D2) | Team Web |
| `api.md` | Riferimento endpoint API + note KPI | Team Web |
| `repo.md` | Mappa del repo e workflow git: branch + PR | Entrambi |
| `struttura_analisi.md` | Schema delle analisi da mostrare nella Control Room | Team Dati |
| `diagrams/` | Sorgenti D2 + SVG dei diagrammi, con mini guida per modificarli | Team Web |
| [`ai/Sentiment_v1/README.md`](../ai/Sentiment_v1/README.md) | Pipeline sentiment delle recensioni (componente AI implementato) | Team Dati |
| [`ai/README.md`](../ai/README.md) | Triage AI: mappa facile del componente (stato reale, come funziona, AI responsabile) | Team Dati |

Da creare: `istruzioni_installazione.md` (avvio da zero — oggi le istruzioni sono in
`backend/README.md`, `frontend/README.md`, `pipeline/README.md` e `dev.sh`) e
`report_analisi.md` (risultati e limiti della AI).

## Regola

Ogni volta che si aggiunge un campo o si cambia una scelta tecnica,
si aggiorna il documento corrispondente. Bastano poche righe, ma subito.
