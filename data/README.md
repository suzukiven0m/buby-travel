# data/ — I dati in tre stadi

I dati attraversano tre cartelle, in ordine. Ogni cartella è un "passo" della pipeline. **Si va solo avanti, mai indietro.**

```
raw/  →  clean/  →  enriched/
```

## raw/ — Dati originali (NON si toccano)

Qui si copiano i file ricevuti dal "cliente": Excel, CSV, email, testi.
Regola: **nessuno modifica questi file.** Se un dato è sbagliato, si corregge
nel passo successivo, così si può sempre ripartire da capo.

Nota: questa cartella è esclusa da git (vedi `.gitignore`) perché i file
possono essere grandi. Il team condivide gli originali nel canale concordato.

## clean/ — Dati puliti (tabelle)

Output degli script di pulizia: CSV ordinati, con date uniformi, duplicati
rimossi, nomi dei campi uguali al contratto. Una tabella = un file.

## enriched/ — Testi elaborati (JSONL per la ML)

Output dell'elaborazione AI di recensioni, email e messaggi.
Formato **JSONL**: ogni riga è un oggetto JSON completo, per esempio:

```json
{"message_id": 42, "testo": "...", "categoria": "reclamo", "sentiment": "negativo", "sintesi": "..."}
```

Perché JSONL? Perché si legge una riga alla volta (comodo per dataset grandi)
ed è il formato standard per addestrare e valutare modelli di testo.

## Chi lavora qui

Il team **Dati / AI**, tramite gli script in `pipeline/`.
Il team Web non legge mai `raw/`: usa solo i dati serviti dal backend.