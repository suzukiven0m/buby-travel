# Mini guida D2 — come modificare i diagrammi

I diagrammi del progetto sono scritti in **D2** (https://d2lang.com), un
linguaggio testuale: il file `.d2` è il sorgente, il file `.svg` accanto è
l'immagine renderizzata che si vede su GitHub.

| File | Cosa mostra |
|------|-------------|
| `architettura.d2` | vista d'insieme: frontend → API → DB ← pipeline |
| `richiesta.d2` | una richiesta API passo per passo (sequence) |
| `pipeline.d2` | il flusso ETL della pipeline Prefect |
| `schema.d2` | tabelle principali del DB e chiavi esterne |
| `repo.d2` | mappa del repo: chi tocca cosa |
| `git.d2` | workflow branch + Pull Request |

## 1. Installare d2 (una volta sola)

```bash
curl -fsSL https://d2lang.com/install.sh | sh -s --
d2 --version   # verifica
```

(Su questo macchina è già installato in `~/.local/bin/d2`. In alternativa:
`brew install d2` su macOS.)

## 2. Modificare un diagramma

Apri il `.d2` con un qualsiasi editor di testo (VS Code va benissimo; esiste
un'estensione "D2" per l'anteprima dal vivo). La sintassi base:

```d2
# commento
direction: right            # direzione del layout (right/down/...)

nodo: "Etichetta del nodo"  # un nodo
altro: "Altro nodo"
nodo -> altro: "etichetta della freccia"

contenitore: "Titolo" {     # un riquadro che contiene altri nodi
  dentro: "Nodo dentro"
}

db: "PostgreSQL" { shape: cylinder }   # forme: cylinder, person, document,
                                       # sql_table, sequence_diagram, ...
```

- Le etichette con spazi o caratteri speciali vanno tra virgolette; `\n`
  dentro le virgolette va a capo.
- I colori del progetto (ownership team) sono definiti in cima ai file con
  `classes:` e si applicano con `class: da` / `wsa` / `condiviso`.
- Per gli ER si usa `shape: sql_table` (vedi `schema.d2`); per le sequence
  `shape: sequence_diagram` (vedi `richiesta.d2`).

## 3. Rigenerare l'immagine

Dalla cartella `docs/diagrams/`:

```bash
d2 nome.d2 nome.svg     # SVG per il repo e GitHub
d2 nome.d2 nome.png     # PNG, se ti serve per slide/chat
```

Se d2 segnala un errore di sintassi, indica file e riga: correggi e rilancia.

## 4. Regola d'oro

**Commit sempre di `.d2` e `.svg` insieme.** GitHub non renderizza i `.d2`:
chi legge su GitHub vede solo l'SVG. Se cambi il sorgente senza rigenerare
l'SVG, la documentazione mostra un diagramma vecchio.

E come per tutto il resto del repo: branch + Pull Request, mai push diretti
su `master` — vedi [../repo.md](../repo.md).
