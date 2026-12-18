# Mini guida D2 - come modificare i diagrammi

I diagrammi sono scritti in D2 (<https://d2lang.com>): il file `.d2` è il
sorgente, il `.svg` accanto è l'immagine che si vede su GitHub.

| File | Cosa mostra |
|------|-------------|
| `architettura.d2` | vista d'insieme: frontend → API → DB ← pipeline |
| `richiesta.d2` | una richiesta API passo per passo |
| `pipeline.d2` | il flusso ETL della pipeline |
| `schema.d2` | tabelle principali del DB e chiavi esterne |
| `repo.d2` | mappa del repo: chi tocca cosa |
| `git.d2` | workflow branch + Pull Request |

## Installare d2 (una volta sola)

```bash
curl -fsSL https://d2lang.com/install.sh | sh -s --
d2 --version
```

Su questa macchina è già in `~/.local/bin/d2`. Su macOS: `brew install d2`.

## Modificare e rigenerare

Apri il `.d2` con un editor di testo (l'estensione D2 di VS Code dà
l'anteprima dal vivo). La sintassi base:

```d2
nodo: "Etichetta"
altro: "Altro nodo"
nodo -> altro: "etichetta della freccia"
db: "PostgreSQL" { shape: cylinder }
```

I colori dei team sono definiti in cima ai file con `classes:` e si applicano
con `class: da` / `wsa` / `condiviso`. Per gli ER: `shape: sql_table`
(vedi `schema.d2`).

Poi rigenera l'immagine dalla cartella `docs/diagrams/`:

```bash
d2 nome.d2 nome.svg
```

Se d2 segnala un errore di sintassi, indica file e riga: correggi e rilancia.

## Regola d'oro

Committa sempre `.d2` e `.svg` insieme: GitHub mostra solo l'SVG, quindi un
sorgente cambiato senza rigenerare l'immagine lascia in giro un diagramma
vecchio. E come per tutto il repo: branch + Pull Request, mai push diretti su
`master` (vedi [../repo.md](../repo.md)).
