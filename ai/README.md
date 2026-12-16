# Triage AI dei testi ospiti (team DA)

> **Stato nel repo (aggiornato):** il codice del triage descritto da questo
> tutorial è ora **presente nel repo** — `ai/classifica.py`, `ai/urgenza.py`,
> `ai/jev_client.py`, `ai/schema.sql`, `ai/genera_testi_demo.py`,
> `ai/requirements.txt`, `ai/.env.example`, più il kit del servizio live
> `ai/deploy_space.py` + `ai/space/`. Il triage è **riproducibile da un clone**:
> `ai/classifica.py` applica `ai/schema.sql` e classifica col **sentiment reale**
> della pipeline (`pipeline/fonte_sentiment.py`: servizio live → modello locale
> torch → file precalcolato), non con le regole keyword del mock didattico.
>
> **Servizio live + batch reale eseguito:** il servizio sentiment è deployato
> come **Space HF pubblico** `suzukiven0m/buby-sentiment` (kit `ai/space/` +
> `ai/deploy_space.py`): il modello FT v3 vive nel model repo
> `suzukiven0m/buby-sentiment-ft` e viene scaricato a build-time nel Docker
> (il repo Space ha un tetto di 1 GB, il model repo no). `ai/classifica.py` ha
> eseguito il batch **via Space**: **300 righe** in `buby_travel_ai.testi_classificati`
> (270 recensioni + 30 email), tutte `fonte='servizio'`,
> `classificatore='sentiment-reale'` — le **30 email non sono più mock**.
>
> **Riproducibilità offline:** gli stessi risultati sono su git come precalcolato —
> `pipeline/data/sentiment_precalcolato.json` (270 recensioni) +
> `ai/data/sentiment_precalcolato_email.json` (30 email, esportato dal batch via
> Space). Un clone senza Space né torch riclassifica tutte le **300 righe** dal
> merge dei due file (`pipeline/fonte_sentiment.py`: servizio live → torch →
> precalcolato); i mancanti vanno conteggiati e riportati (oggi **0**).
>
> **Nota demo (18 dic):** lo Space free `cpu-basic` può dormire (già successo una
> volta: `/salute` non-JSON). **Non rilanciare `ai/classifica.py` live durante la
> demo**: il DB è già popolato (300 righe) e il precalcolato offline copre il resto.
> La demo legge il DB, non ricalcola.
>
> Il tutorial qui sotto resta la **guida didattica** (percorso mock → Jev) che
> spiega come è fatto il codice. La **sentiment analysis** delle recensioni è il
> componente di analisi del testo di riferimento: vedi
> [`ai/Sentiment_v1/README.md`](Sentiment_v1/README.md) (notebook) e
> `pipeline/sentiment.py` + [`pipeline/README.md`](../pipeline/README.md)
> (integrazione nella pipeline, file precalcolato, servizio live).

Ciao! Questa guida ti porta da zero a un piccolo componente di analisi del
testo che classifica recensioni e email degli ospiti: sentiment (positivo,
neutro, negativo), urgenza (da 0 a 2) e categoria (pulizia, prezzo, posizione,
servizi, accoglienza, altro). I risultati finiscono in una tabella del
database, pronti per essere esposti dal backend.

È pensata per chi non ha mai scritto codice in questo repo: ogni file ha
una frase che spiega a cosa serve, le righe importanti commentate, il codice
intero da copiare in appendice, e un comando per capire se ha funzionato.
Tutti gli output che vedi qui sono reali, catturati eseguendo davvero i
comandi sul database demo.

**Oggi usiamo un mock** (regole keyword deterministiche, non un modello).
**Domani potrete collegare Jev**, il classificatore di TypeSafe, cambiando
una sola riga di configurazione. Il codice è già organizzato per questo.

## Cosa costruiamo

```
pipeline/data/recensioni.csv (270 testi del demo, sola lettura)
ai/data/richieste_demo.csv   (30 email fittizie generate)
        |
        v
ai/classifica.py  --->  ai/jev_client.py  (MockClassifier OGGI | JevClassifier DOMANI)
        |
        +---> data/enriched/testi_classificati.jsonl   (convenzione già nel README root)
        +---> buby_travel_ai.testi_classificati        (schema NUOVO, tutto vostro)
```

Due punti importanti:

- **Non si tocca `pipeline/` né `backend/`.** Sono zone di altri team; il
  contratto si congela il 30 dicembre e ogni modifica va concordata tra team. Il vostro schema AI (`buby_travel_ai`) sta nello
  stesso database ma è separato dal DW (`buby_travel_dw`): la pipeline può
  ricaricare i suoi dati senza cancellare il vostro lavoro (usa solo
  `CREATE SCHEMA IF NOT EXISTS`, nessun DROP).
- Le recensioni del CSV hanno il nome della struttura (es. "Chalet Alpino"),
  non l'id. Il codice fa un lookup in sola lettura sulla tabella `strutture`
  del DW, dove il nome è univoco, per ottenere `id_struttura`.
  Il match è esatto: se un nome non è nel DW, la riga viene scritta con
  `id_struttura` NULL e il run stampa un avviso. I nomi nel demo sono già
  normalizzati (PR #14): il lookup risolve **270/270** recensioni. L'upsert
  aggiorna anche `id_struttura` al rilancio, così una normalizzazione successiva
  sanifica le righe già scritte (il finding storico delle 37 varianti è risolto).
  Il lookup resta esatto (non usa la mappa alias della pipeline): un futuro nome
  variante non normalizzato produrrebbe ancora NULL.

## Prima di iniziare

Ti servono tre cose, tutte già presenti se hai seguito le istruzioni del repo:

1. Il repo clonato e il virtualenv attivo: `source .venv/bin/activate` dalla
   root del repo.
2. Il container del database acceso: `docker start buby-postgres` (se è già
   acceso non fa nulla di male).
3. Il DW demo caricato dal team DA (`pipeline/crea_database_demo.py` +
   `pipeline/flow.py`). Verifica con:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT count(*) FROM buby_travel_dw.prenotazioni;"
```

Output atteso: `13882`. Se la tabella non esiste, caricate prima il demo con
la pipeline, poi tornate qui.

## I sei file, uno alla volta

Create la cartella `ai/` nella root del repo. Dentro ci vanno questi sei
file. Per ognuno: a cosa serve, le righe che contano, dove copiare il codice
intero, come verificare.

### 1. `ai/requirements.txt`

**A cosa serve:** elenca le librerie Python che il componente usa, così
chiunque può installarle con un comando.

**Le righe che contano:**

```text
psycopg2-binary   # parla con PostgreSQL
python-dotenv     # legge la configurazione dal file .env
requests          # servirà per la chiamata HTTP a Jev (domani)
```

**Codice completo:** appendice A.

**Come capire che ha funzionato:**

```bash
uv pip install -r ai/requirements.txt
```

Output reale (il path dipende da dove avete il repo):

```text
Using Python 3.12.8 environment at: /home/suzuki/code/buby/.venv
Audited 3 packages in 1ms
```

La prima volta vedrete `Installed 3 packages` invece di `Audited`. Nota: il
venv del repo è creato con `uv` e non ha `pip`; se usate un venv vostro con
pip, va bene anche `pip install -r ai/requirements.txt`.

### 2. `ai/.env.example`

**A cosa serve:** è il modello della configurazione. Lo copiate in `ai/.env`
(che resta sul vostro computer, non si committa) e lì mettete i valori veri.

**Le righe che contano:**

```text
DATABASE_URL=postgresql://buby:buby@localhost:5432/buby_travel
JEV_PROVIDER=mock        # oggi mock; domani jev-latest oppure jev-1.13
JEV_MAX_CALLS=500        # tetto di chiamate a pagamento, per il budget del lab
```

`JEV_API_KEY` e `JEV_BASE_URL` restano vuoti finché non avete l'accesso al
provider. Il `.env` con la chiave non va mai committato.

**Codice completo:** appendice B.

**Come capire che ha funzionato:**

```bash
cp ai/.env.example ai/.env
```

Nessun output significa successo. Aprite `ai/.env` e controllate che
`DATABASE_URL` punti al vostro database.

### 3. `ai/schema.sql`

**A cosa serve:** crea lo schema e la tabella dove finiscono i risultati.
Lo esegue in automatico `classifica.py` al primo avvio, non dovete lanciarlo
a mano.

**Le righe che contano:**

```sql
CREATE SCHEMA IF NOT EXISTS buby_travel_ai;   -- vostro, separato dal DW
id_testo TEXT PRIMARY KEY,                    -- 'rec:REC-0001' / 'req:REQ-0001'
classificatore TEXT NOT NULL CHECK (classificatore IN ('mock','jev-latest','jev-1.13')),
classificato_il TIMESTAMPTZ NOT NULL DEFAULT now()
```

Il prefisso `rec:` / `req:` nel primary key evita collisioni tra recensioni
e richieste, anche se un giorno caricherete id di recensioni reali.
`confidence` è JSONB con una forma fissa, commentata nel DDL:
`{"sentiment":{"label","prob"},"urgenza":{"score","confidence"},"categoria":{"label","prob"}}`.

**Codice completo:** appendice C.

**Come capire che ha funzionato:** dopo il primo run di `classifica.py`:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT count(*) FROM buby_travel_ai.testi_classificati;"
```

Output reale: `300`.

### 4. `ai/genera_testi_demo.py`

**A cosa serve:** genera 30 email fittizie di ospiti (reclami, domande,
complimenti) in `ai/data/richieste_demo.csv`. Sono inventate: nessun dato
reale, nessun ospite vero.

**Le righe che contano:**

```python
EMAIL = [
    ("Rimborso urgente", "La camera era sporca e il bagno aveva muffa. ..."),
    ...
]
# poi, per ogni email:
w.writerow([f"REQ-{i:04d}", titolo, testo, "it", (inizio + timedelta(days=i)).isoformat()])
```

Niente casualità: la lista è fissa, quindi ogni run produce lo stesso file.
Potete aggiungere o modificare email nella lista: sono la vostra palestra
per il golden set.

**Codice completo:** appendice D.

**Come capire che ha funzionato:**

```bash
python ai/genera_testi_demo.py
```

Output reale:

```text
30 email fittizie scritte in data/richieste_demo.csv
```

### 5. `ai/jev_client.py`

**A cosa serve:** contiene il "cervello" del componente, con due facce della
stessa medaglia: `MockClassifier` (oggi) e `JevClassifier` (domani).
`classifica.py` non sa quale delle due sta usando: chiama sempre
`classifica(testo)` e riceve lo stesso dizionario di risultati.

**Le righe che contano:**

```python
def crea_classificatore():
    provider = os.getenv("JEV_PROVIDER", "mock")   # legge dal .env
    if provider == "mock":
        return MockClassifier()                    # regole keyword
    if provider in ("jev-latest", "jev-1.13"):
        return JevClassifier(provider)             # stub, da implementare
```

Il mock conta le keyword italiane nel testo: più parole negative che
positive vuol dire sentiment negativo, e così via. Urgenza 2 scatta con
parole come "urgente", "subito", "rimborso". La categoria è quella con più
keyword corrispondenti. Tutto deterministico e ispezionabile: le liste sono
in cima al file, potete editarle.

`JevClassifier` per ora è uno **stub**: il suo metodo `classifica` solleva
`NotImplementedError` con un messaggio chiaro. Dentro il docstring trovate
un esempio completo di come sarà la chiamata (forma dell'SDK pi: `state` +
`questions` con criteri in italiano). Quando arriva la chiave, implementate
lì la chiamata reale e mappate la risposta nelle stesse chiavi del mock:
`classifica.py` non si tocca.

**Codice completo:** appendice E.

**Come capire che ha funzionato:**

```bash
python -c "import sys; sys.path.insert(0, 'ai'); from jev_client import MockClassifier; print(MockClassifier().classifica('Camera sporca, chiedo il rimborso subito'))"
```

Output reale:

```text
{'sentiment': 'negativo', 'urgenza': 2, 'categoria': 'pulizia', 'confidence': {'sentiment': {'label': 'negativo', 'prob': 0.65}, 'urgenza': {'score': 2, 'confidence': 0.9}, 'categoria': {'label': 'pulizia', 'prob': 0.65}}, 'classificatore': 'mock'}
```

### 6. `ai/classifica.py`

**A cosa serve:** legge i testi, li classifica e salva i risultati nel
database. È il regista: input CSV, output JSONL + tabella.

**Le righe che contano:**

```python
for t in testi:                              # un testo alla volta
    try:
        esito = classificatore.classifica(t["testo"])   # mock oggi, Jev domani
    except Exception:
        errori += 1                          # fail-open: salta e conta, non si blocca
        continue
    cur.execute(UPSERT, (...))               # upsert: rilanciare non duplica
```

E l'upsert, il cuore dell'idempotenza:

```sql
ON CONFLICT (id_testo) DO UPDATE SET
    sentiment = EXCLUDED.sentiment, ..., classificato_il = now()
```

Se la riga esiste già, si aggiorna (e `classificato_il` segna il nuovo run);
se non esiste, si inserisce. Rilancio sicuro, sempre.

**Codice completo:** appendice F.

**Come capire che ha funzionato:** il run completo, nella sezione prossima.

## Lanciamo tutto

Dalla root del repo, in ordine:

```bash
source .venv/bin/activate
uv pip install -r ai/requirements.txt
cp ai/.env.example ai/.env
python ai/genera_testi_demo.py
python ai/classifica.py
```

Output reale dell'ultimo comando:

```text
attenzione: 37 recensioni con nome struttura non nel DW ['Belvedere Stresa', 'Chalet Alpino Limone', 'Cime Bianche Bardonecchia', 'Le Palme Cannobio', 'Monte Rosa Macugnaga', 'Riva del Lago']: id_struttura NULL
270 recensioni + 30 richieste → 300 righe scritte (mock)
MOCK: regole keyword, non un modello
sentiment: {'positivo': 110, 'neutro': 177, 'negativo': 13}
```

La riga "MOCK" è voluta e resta sempre: nessuno deve poter scambiare questi
risultati per analisi AI reale.

## Verifichiamo i risultati

Nel database:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT sentiment, count(*) FROM buby_travel_ai.testi_classificati GROUP BY sentiment ORDER BY 2 DESC;"
```

Output reale:

```text
 sentiment | count
-----------+-------
 neutro    |   177
 positivo  |   110
 negativo  |    13
(3 rows)
```

E le chiavi, per vedere il namespace:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT left(id_testo,4) AS ns, count(*) FROM buby_travel_ai.testi_classificati GROUP BY 1;"
```

Output reale:

```text
  ns  | count
------+-------
 req: |    30
 rec: |   270
(2 rows)
```

Nel file JSONL (la convenzione `data/enriched/` del README root):

```bash
wc -l data/enriched/testi_classificati.jsonl
```

Output reale: `300`. Ogni riga è un messaggio completo con le etichette,
ad esempio (troncato):

```json
{"id_testo": "rec:REC-0001", "tipo": "recensione", "titolo": "Un posto da ricordare", "testo": "Soggiorno di 4 notti in coppia. Ottima colazione...", "lingua": "it", "ricevuto_il": "2025-01-09", "id_struttura": "S05", "sentiment": "positivo", "urgenza": 0, "categoria": "servizi", "confidence": {...}, "classificatore": "mock"}
```

## Rilancio senza paura

```bash
python ai/classifica.py
```

Stesso output del primo run, e nel database:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT count(*), max(classificato_il) FROM buby_travel_ai.testi_classificati;"
```

Il count resta `300` (nessun duplicato), mentre `max(classificato_il)`
avanza: nel dry-run è passato da `2026-12-02 21:59:05` a `2026-12-02 21:59:24`.
I vostri valori saranno diversi, il concetto è quello.

Nota tecnica: il JSONL viene riscritto da capo a ogni run, mentre il commit
sul database avviene a fine batch. Se il processo muore a metà, i due output
possono divergere: rilanciate e l'upsert riallinea tutto (per 300 righe è
il compromesso giusto, niente transazioni distribuite).

## Golden set: misuriamo se il classificatore ci azzecca

Un classificatore, anche vero, va misurato. Il protocollo:

1. Scegliete **20 testi** (10 recensioni + 10 richieste) dal vostro materiale.
2. Etichettateli **a mano** (sentiment e urgenza) **prima** di guardare
   l'output del classificatore: così non vi fate ancorare dalle sue risposte.
3. Scrivete `ai/data/golden_set.csv` con colonne `id_testo,sentiment,urgenza`.
4. Lanciate `python ai/classifica.py --golden`.
5. Soglia: **80% o più di exact-match su sentiment E urgenza insieme**.
   Sotto soglia, il mock resta etichettato "baseline demo": documentate il
   gap con esempi di errori in `docs/report_analisi.md`, e ripetete il test
   quando collegherete Jev, confrontando mock e Jev sullo stesso golden set.

`--golden` classifica solo le righe del golden CSV (20 righe = circa 20
chiamate al provider con Jev attivo) e non scrive nulla in
`testi_classificati`: è un test, non un batch.

Esempio reale con 6 righe (il protocollo vero ne chiede 20), per mostrare
il meccanismo:

```text
  req:REQ-0001: OK (atteso negativo/2, ottenuto negativo/2)
  req:REQ-0003: OK (atteso positivo/0, ottenuto positivo/0)
  req:REQ-0002: OK (atteso neutro/1, ottenuto neutro/1)
  req:REQ-0010: DIFF (atteso negativo/2, ottenuto neutro/2)
  rec:REC-0001: OK (atteso positivo/0, ottenuto positivo/0)
  req:REQ-0005: DIFF (atteso neutro/1, ottenuto negativo/1)
concordanza: 4/6 (67%)
sotto soglia: il mock resta 'baseline demo'; documenta il gap con esempi di errori in docs/report_analisi.md e ripeti il test con Jev.
```

I due DIFF sono istruttivi: "non c'è acqua calda" è una lamentela vera ma
il mock non ha keyword per la negazione, e "rumore" per lui è negativo
mentre un umano può giudicare il tono neutro. Sono esattamente i limiti che
il capitolo Responsible AI vi chiede di dichiarare.

## Da mock a Jev (quando arriva l'accesso)

Jev è un classificatore economico di TypeSafe (`typesafe/jev-latest`, oppure
`openrouter/typesafe/jev-1.13`): gli date criteri in linguaggio naturale e
lui risponde con l'etichetta e la probabilità. Il pattern è "classificatore
cheap prima, LLM costoso solo se serve".

Passi, nell'ordine:

1. Ottenete chiave e endpoint (requisito del lab: "access to AI services and
   their costs"). Metteteli in `ai/.env`: `JEV_API_KEY`, `JEV_BASE_URL`,
   `JEV_PROVIDER=jev-latest` (o `jev-1.13`).
2. Aprite `ai/jev_client.py`, classe `JevClassifier`: nel docstring c'è un
   esempio worked di input (`state` + `questions`) e output atteso. Quella
   è la forma dell'SDK pi, **non** un contratto HTTP documentato: il
   wire-format reale (probabile rotta OpenRouter con JSON schema) va
   verificato con la chiave in mano, con una chiamata di prova.
3. Implementate `classifica` lì: chiamata al provider, mappa la risposta
   nelle stesse chiavi del mock (`sentiment`, `urgenza`, `categoria`,
   `confidence`, `classificatore`), e aggiungete `usage` con token e costo.
4. `classifica.py` non si tocca: rileggete il `.env` e basta. Il tetto
   `JEV_MAX_CALLS` e il log `ai/data/usage_log.csv` sono già pronti.
5. Rifate il golden set e confrontate mock vs Jev nel report.

Finché lo stub non è implementato, lanciare con `JEV_PROVIDER=jev-latest`
produce questo output reale (fail-open, il batch completa comunque):

```text
attenzione: 37 recensioni con nome struttura non nel DW ['Belvedere Stresa', 'Chalet Alpino Limone', 'Cime Bianche Bardonecchia', 'Le Palme Cannobio', 'Monte Rosa Macugnaga', 'Riva del Lago']: id_struttura NULL
  errore su rec:REC-0001: Jev non è ancora configurato: serve la chiave del provider. Per la demo usa JEV_PROVIDER=mock.
  errore su rec:REC-0002: Jev non è ancora configurato: serve la chiave del provider. Per la demo usa JEV_PROVIDER=mock.
  errore su rec:REC-0003: Jev non è ancora configurato: serve la chiave del provider. Per la demo usa JEV_PROVIDER=mock.
270 recensioni + 30 richieste → 0 righe scritte (jev-latest)
errori provider: 300 righe saltate (fail-open)
sentiment: {}
```

## Responsible AI

Il lab lo chiede esplicitamente ("responsible AI use"), e qui lo prendiamo
sul serio. Otto punti, tutti già riflessi nel codice o nel protocollo.

### 1. Trasparenza sul mock

Il mock a keyword **non è AI**. Lo dicono tre cose: il campo
`classificatore='mock'` in ogni riga, la riga "MOCK: regole keyword, non un
modello" nell'output del terminale, e questo capitolo. Nei report e nella
demo, presentatelo come baseline, mai come analisi reale.

### 2. Golden set

Il protocollo della sezione precedente: 20 testi etichettati a mano prima
di guardare l'output, soglia 80% exact-match su sentiment e urgenza, gap
documentato. È la vostra misura di "usefulness and reliability", criterio
di valutazione del corso.

### 3. Limiti e bias dichiarati

Da riportare nel report, senza sconti:

- Il mock conosce solo keyword italiane: testi in altra lingua finiscono
  quasi sempre neutro/altro.
- Le negazioni lo ingannano ("non c'è acqua calda" non contiene keyword
  negative).
- I criteri di Jev, quando li scriverete, riflettono le vostre scelte e i
  vostri pregiudizi: revisionateli in coppia.
- Una confidence sotto 0.6 significa "da rivedere a mano", non verità.

La lista da rivedere si estrae con una query:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT count(*) FROM buby_travel_ai.testi_classificati WHERE (confidence->'sentiment'->>'prob')::float < 0.6;"
```

Output reale: `177` (tutti i neutri del mock, prob 0.5). Per vederne alcuni:

```bash
docker exec buby-postgres psql -U buby -d buby_travel -c \
  "SELECT id_testo, confidence->'sentiment'->>'prob' AS prob FROM buby_travel_ai.testi_classificati WHERE (confidence->'sentiment'->>'prob')::float < 0.6 ORDER BY id_testo LIMIT 5;"
```

Output reale:

```text
   id_testo   | prob
--------------+------
 rec:REC-0002 | 0.5
 rec:REC-0003 | 0.5
 rec:REC-0006 | 0.5
 rec:REC-0007 | 0.5
 rec:REC-0008 | 0.5
(5 rows)
```

### 4. Fail-open

Errore del provider o timeout: la riga si salta e si conta negli errori del
riepilogo finale. Il batch non si blocca mai e non scrive risultati parziali
o inventati. Avete visto l'output reale sopra: 300 errori, batch completato.

### 5. Costi

Con Jev attivo, ogni chiamata logga token e costo in `ai/data/usage_log.csv`
(il codice è già pronto in `classifica.py`, si attiva quando lo stub ritorna
`usage`), e il tetto `JEV_MAX_CALLS` nel `.env` ferma le chiamate oltre
budget: le righe restanti si contano come "saltate per tetto" e NON entrano
nella tabella (le ritroverete solo nel riepilogo): alzate il tetto e
rilanciate, l'upsert completa quelle mancanti. Il mock non consuma budget e
ignora il tetto. Il budget del lab è un requisito del progetto, non un optional.

### 6. GDPR e dati reali

Oggi solo testi sintetici con autori fittizi. Se un giorno arrivano testi
veri: anonimizzate prima (nomi, email, riferimenti), elaborate in locale, e
**non committate mai output con testo reale** in `data/enriched/`: il repo è
pubblico. Dentro il repo solo dati fittizi.

### 7. Human-in-the-loop

Il triage **supporta** lo staff, non risponde da solo. Nessuna risposta
automatica agli ospiti in questo scope. Urgenza 2 significa "da leggere
oggi", non "invia ora".

### 8. Handoff

Quando la tabella è popolata, avvisate il team WSA (sezione prossima). È
l'unico punto di contatto col backend in questa guida: l'esposizione API è
loro competenza, non vostra.

## Troubleshooting

| Sintomo | Causa probabile | Rimedio |
|---|---|---|
| `pip: command not found` | il venv del repo è creato con uv, senza pip | usate `uv pip install -r ai/requirements.txt` |
| `Manca ai/data/richieste_demo.csv` | non avete generato le email | `python ai/genera_testi_demo.py` |
| `connection refused` sul DATABASE_URL | container spento | `docker start buby-postgres` |
| `schema "buby_travel_dw" does not exist` | DW demo non caricato | caricate il demo con la pipeline del team DA |
| `ModuleNotFoundError: psycopg2` | librerie non nel venv attivo | attivate il venv e reinstallate i requirements |
| `Jev non è ancora configurato` | provider jev senza stub implementato | per la demo: `JEV_PROVIDER=mock` nel `.env` |
| count diverso da 300 | recensioni.csv mancante o genera non eseguito | 270 recensioni + 30 richieste: controllate entrambi gli input |
| `id_struttura` NULL su alcune recensioni | varianti del nome non presenti nel DW (37 nel demo) | normalizzate i nomi nella preparazione dati, o accettate NULL e documentatelo |

## Glossario

- **Classificatore:** componente che assegna etichette a un testo (qui:
  sentiment, urgenza, categoria).
- **Sentiment:** tono emotivo del testo: positivo, neutro, negativo.
- **Urgenza:** quanto in fretta va letta una richiesta: 0 nessuna risposta
  necessaria, 1 questa settimana, 2 oggi.
- **Confidence:** quanto il classificatore è sicuro della propria etichetta,
  da 0 a 1. Sotto 0.6: rivedere a mano.
- **Mock:** implementazione finta ma onesta, per demo e test. Qui: regole
  keyword, non un modello.
- **Stub:** scheletro di codice che dichiara l'interfaccia ma non è ancora
  implementato (il `JevClassifier` di oggi).
- **Keyword:** parole chiave cercate nel testo dal mock.
- **Batch:** elaborazione di tanti testi in un colpo solo, non interattiva.
- **DW (data warehouse):** il database analitico del team DA, schema
  `buby_travel_dw`.
- **Schema:** namespace di tabelle dentro PostgreSQL. Il vostro è
  `buby_travel_ai`.
- **Upsert:** insert oppure update se la riga esiste già. Rilancio sicuro.
- **Idempotente:** operazione che puoi ripetere senza cambiare il risultato
  finale (qui: niente duplicati).
- **JSONL:** file con un oggetto JSON per riga. La convenzione del repo per
  `data/enriched/`.
- **Golden set:** testi etichettati a mano usati come verità di riferimento
  per misurare il classificatore.
- **Fail-open:** in caso di errore si salta la riga e si continua, invece di
  bloccare tutto.

## Handoff al team WSA

Quando la tabella è popolata, mandate a Facundo (WSA) un messaggio tipo:

> Tabella pronta: `buby_travel_ai.testi_classificati`, 300 righe
> (270 recensioni + 30 richieste), `classificatore='mock'`,
> `classificato_il` = (data del vostro ultimo run). Schema e DDL in
> `ai/schema.sql`. Quando volete esporla via API, parliamone: il backend
> è vostro, noi non lo tocchiamo.

L'esposizione API non è in questa guida: è lavoro WSA, da concordare nel
contratto tra team.

## Appendici: codice completo da copiare

Copiate ogni appendice nel file indicato, identica. I listing sono quelli
eseguiti nel dry-run che ha prodotto gli output di questa guida.

### Appendice A: `ai/requirements.txt`

```text
psycopg2-binary
python-dotenv
requests
```

### Appendice B: `ai/.env.example`

```text
# Copia questo file in .env e adatta i valori.
DATABASE_URL=postgresql://buby:buby@localhost:5432/buby_travel
# Oggi: mock (regole keyword, non un modello). Domani: jev-latest oppure jev-1.13
JEV_PROVIDER=mock
JEV_API_KEY=
JEV_BASE_URL=
# Tetto di chiamate al provider a pagamento, per non sforare il budget del lab
JEV_MAX_CALLS=500
```

### Appendice C: `ai/schema.sql`

```sql
-- Schema AI del team DA. Separato dal DW (buby_travel_dw, zona contratto).
-- Eseguito automaticamente da classifica.py al primo avvio.
CREATE SCHEMA IF NOT EXISTS buby_travel_ai;
CREATE TABLE IF NOT EXISTS buby_travel_ai.testi_classificati (
    id_testo        TEXT PRIMARY KEY,              -- 'rec:REC-0001' / 'req:REQ-0001'
    tipo            TEXT NOT NULL CHECK (tipo IN ('recensione','richiesta')),
    id_struttura    CHAR(3),                       -- nullable: lookup da strutture (nome UNIQUE)
    titolo          TEXT,
    testo           TEXT NOT NULL,
    lingua          TEXT NOT NULL DEFAULT 'it',
    ricevuto_il     DATE,
    sentiment       TEXT CHECK (sentiment IN ('positivo','neutro','negativo')),
    urgenza         INT  CHECK (urgenza BETWEEN 0 AND 2),
    categoria       TEXT,                          -- pulizia/prezzo/posizione/servizi/accoglienza/altro
    confidence      JSONB,                         -- {"sentiment":{"label":"...","prob":0.0},"urgenza":{"score":1,"confidence":0.0},"categoria":{...}}
    classificatore  TEXT NOT NULL CHECK (classificatore IN ('mock','jev-latest','jev-1.13')),
    classificato_il TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_testi_sentiment ON buby_travel_ai.testi_classificati (sentiment);
CREATE INDEX IF NOT EXISTS idx_testi_struttura ON buby_travel_ai.testi_classificati (id_struttura);
```

### Appendice D: `ai/genera_testi_demo.py`

```python
"""Genera 30 email ospiti fittizie (REQ-0001...REQ-0030) in data/richieste_demo.csv.

Tutto deterministico: nessuna casualità, stesso output a ogni run.
I testi sono inventati per la demo: nessun dato reale di ospiti.
"""

import csv
from datetime import date, timedelta
from pathlib import Path

BASE = Path(__file__).resolve().parent

# (titolo, testo): 30 email fittizie, mix di reclami, domande e complimenti.
EMAIL = [
    ("Rimborso urgente", "La camera era sporca e il bagno aveva muffa. Chiedo il rimborso subito, è inaccettabile."),
    ("Info prezzo weekend", "Vorrei sapere il prezzo per due notti in camera doppia nel weekend del 20 agosto."),
    ("Soggiorno splendido", "Staff gentilissimo e vista mozzafiato sul lago. Torneremo sicuramente, grazie di tutto."),
    ("Arrivo tardi", "Il nostro volo arriva alle 23. Per favore confermate che il check-in notturno è possibile."),
    ("Rumore notturno", "Non abbiamo dormito per il rumore in corridoio. Per favore rispondete, vorremmo un cambio camera."),
    ("Parcheggio", "Il parcheggio è incluso nella tariffa? Abbiamo un'auto grande, serve un posto coperto."),
    ("Colazione fredda", "La colazione era fredda e con poca scelta. Deluso, mi aspettavo di meglio."),
    ("Sconto lungo soggiorno", "Restiamo tre settimane: è previsto uno sconto sul prezzo totale?"),
    ("Vista incantevole", "La posizione è perfetta, a due passi dal centro e con una vista splendida. Ottimo soggiorno."),
    ("Acqua calda assente", "Da due giorni non c'è acqua calda. Urgente: abbiamo bambini piccoli, intervenite subito."),
    ("Lenzuola da cambiare", "I lenzuola non erano puliti all'arrivo. Segnalo il problema per la pulizia."),
    ("Domanda spiaggia", "La spiaggia convenzionata è lontana? Vorrei informazioni per organizzare le giornate."),
    ("Wifi lento", "Il wifi non funzionava in camera. Servizio da rivedere, peccato perché il resto era ottimo."),
    ("Grazie mille", "Accoglienza eccellente e personale disponibile. Consiglio questo hotel a tutti."),
    ("Conferma prenotazione", "Potete confermare la prenotazione di settembre? Restiamo in attesa di una vostra risposta."),
    ("Riscaldamento rotto", "Il riscaldamento era rotto e la camera fredda. Pessima esperienza, mai più."),
    ("Tariffa bambini", "I bambini pagano la tariffa intera? Vorrei capire il costo finale per la famiglia."),
    ("Spa chiusa", "La spa era chiusa senza avviso. Deluso, avevamo scelto l'hotel proprio per quello."),
    ("Check-out posticipato", "Possiamo fare il check-out alle 14 invece che alle 10? Partiamo nel pomeriggio."),
    ("Camera meravigliosa", "Camera pulitissima e balcone fantastico. Soggiorno perfetto, complimenti allo staff."),
    ("Reclamo prenotazione persa", "All'arrivo la prenotazione non risultava. Vergogna, abbiamo aspettato un'ora. Chiedo un rimborso."),
    ("Navetta aeroporto", "C'è una navetta dall'aeroporto? Quanto costa e con che frequenza passa?"),
    ("Animali ammessi", "Possiamo portare un cane di taglia piccola? Vorrei informazioni prima di prenotare."),
    ("Rumore lavori", "Lavori edili dalle 7 del mattino, impossibile riposare. Inaccettabile, segnalate subito il problema."),
    ("Colazione superba", "Colazione superba e personale attento. Una vacanza meravigliosa, torneremo."),
    ("Fattura", "Potete inviare la fattura del soggiorno? Serve per la nostra contabilità, appena possibile."),
    ("Letto scomodo", "Il materasso era scomodo e abbiamo dormito male. Peccato, la posizione era ottima."),
    ("Prezzo troppo alto", "Il prezzo pagato era troppo alto rispetto ai servizi offerti. Chiedo un partial rimborso."),
    ("Escursioni consigliate", "Quali escursioni consigliate in zona? Vorremmo organizzare qualcosa per questa settimana."),
    ("Tutto impeccabile", "Pulizia impeccabile, cena eccellente e staff accogliente. Grazie, soggiorno bellissimo."),
]


def main():
    out = BASE / "data" / "richieste_demo.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    inizio = date(2025, 6, 1)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id_richiesta", "titolo", "testo", "lingua", "ricevuto_il"])
        for i, (titolo, testo) in enumerate(EMAIL, start=1):
            w.writerow([
                f"REQ-{i:04d}",
                titolo,
                testo,
                "it",
                (inizio + timedelta(days=i)).isoformat(),
            ])
    print(f"{len(EMAIL)} email fittizie scritte in {out.relative_to(BASE)}")


if __name__ == "__main__":
    main()
```

### Appendice E: `ai/jev_client.py`

```python
"""Classificatore di testi ospiti: interfaccia unica, due implementazioni.

- MockClassifier: regole keyword deterministiche. NON è AI, è una baseline
  per la demo e per il golden set.
- JevClassifier: stub. Quando arriva l'accesso al provider si implementa qui
  la chiamata reale (forma dell'SDK pi nell'esempio sotto), senza toccare
  classifica.py.

Interfaccia: classifica(testo) -> dict con chiavi
  sentiment, urgenza, categoria, confidence, classificatore
"""

import os

# Liste keyword del mock (italiano). Il DA può editarle: sono la "conoscenza"
# della baseline, non un modello addestrato.
NEGATIVE = [
    "sporco", "sporca", "pessimo", "pessima", "mai più", "deluso", "delusa",
    "rumore", "schifo", "vergogna", "arrabbiat", "inaccettabile", "rotto",
    "rotta", "fredda", "freddo", "muffa", "scomodo", "non funzionava",
]
POSITIVE = [
    "splendido", "splendida", "ottimo", "ottima", "fantastico", "fantastica",
    "meraviglioso", "meravigliosa", "consiglio", "torneremo", "grazie",
    "eccellente", "perfetto", "perfetta", "accogliente", "pulitissimo",
    "pulitissima", "mozzafiato", "superba", "impeccabile", "gentilissimo",
    "bellissimo", "bellissima", "incantevole",
]
URGENTE = ["urgente", "subito", "rimborso", "immediatamente", "non posso aspettare"]
RISPONDERE = [
    "rispondete", "conferma", "confermate", "disponibile", "prenotazione",
    "informazione", "informazioni", "per favore", "appena possibile",
    "questa settimana", "vorrei sapere", "potete",
]
CATEGORIE = {
    "pulizia": ["pulizia", "sporco", "sporca", "pulito", "puliti", "polvere",
                "bagno", "asciugamani", "lenzuola", "muffa", "pulitissimo",
                "pulitissima", "impeccabile"],
    "prezzo": ["prezzo", "costo", "tariffa", "sconto", "rimborso", "economico",
               "caro", "budget", "fattura", "pagato"],
    "posizione": ["posizione", "vista", "lago", "centro", "spiaggia",
                  "montagna", "distanza", "passeggiata", "lontana", "zona"],
    "servizi": ["colazione", "wifi", "parcheggio", "piscina", "spa",
                "ristorante", "aria condizionata", "riscaldamento",
                "acqua calda", "navetta", "cena", "skiroom"],
    "accoglienza": ["staff", "reception", "accoglienza", "gentile",
                    "gentilissimo", "maleducazione", "check-in", "check-out",
                    "personale", "disponibile"],
}


def _conta(testo, parole):
    t = testo.lower()
    return sum(1 for p in parole if p in t)


class MockClassifier:
    """Baseline deterministica a keyword. Etichettata 'mock': non è AI."""

    nome = "mock"

    def classifica(self, testo):
        neg, pos = _conta(testo, NEGATIVE), _conta(testo, POSITIVE)
        if neg > pos:
            sentiment, prob_s = "negativo", min(0.95, 0.5 + 0.15 * neg)
        elif pos > neg:
            sentiment, prob_s = "positivo", min(0.95, 0.5 + 0.15 * pos)
        else:
            sentiment, prob_s = "neutro", 0.5

        if _conta(testo, URGENTE):
            urgenza, conf_u = 2, 0.9
        elif _conta(testo, RISPONDERE):
            urgenza, conf_u = 1, 0.8
        else:
            urgenza, conf_u = 0, 0.6

        punteggi = {cat: _conta(testo, kw) for cat, kw in CATEGORIE.items()}
        migliore = max(punteggi, key=punteggi.get)
        if punteggi[migliore] == 0:
            categoria, prob_c = "altro", 0.5
        else:
            categoria, prob_c = migliore, min(0.95, 0.5 + 0.15 * punteggi[migliore])

        return {
            "sentiment": sentiment,
            "urgenza": urgenza,
            "categoria": categoria,
            "confidence": {
                "sentiment": {"label": sentiment, "prob": round(prob_s, 2)},
                "urgenza": {"score": urgenza, "confidence": conf_u},
                "categoria": {"label": categoria, "prob": round(prob_c, 2)},
            },
            "classificatore": self.nome,
        }


class JevClassifier:
    """STUB: da implementare quando arriva l'accesso al provider.

    Forma dell'SDK pi (docs codemode.md), NON un contratto HTTP documentato:
    il wire-format reale (probabile rotta OpenRouter typesafe/jev-1.13) si
    verifica con la chiave in mano.

    Esempio worked (input):
        state = {"testo": "La camera era sporca, chiedo il rimborso subito."}
        questions = {
            "sentiment": {"type": "choice", "criteria": {
                "positivo": "ospite soddisfatto o felice",
                "neutro": "tono fattivo, né soddisfatto né insoddisfatto",
                "negativo": "insoddisfatto, frustrato o arrabbiato"}},
            "urgenza": {"type": "score", "criteria": [
                "nessuna risposta necessaria",
                "rispondere questa settimana",
                "rispondere oggi"]},
            "categoria": {"type": "choice", "criteria": {
                "pulizia": "camere, bagni, biancheria",
                "prezzo": "tariffe, sconti, rimborsi",
                "posizione": "distanze, vista, zona",
                "servizi": "colazione, wifi, spa, parcheggio",
                "accoglienza": "staff, check-in, check-out",
                "altro": "nessuna delle precedenti"}},
        }
    Esempio worked (output atteso):
        {"sentiment": {"choice": "negativo", "probabilities": {...}, "confidence": 0.9},
         "urgenza": {"score": 2, "confidence": 0.85},
         "categoria": {"choice": "pulizia", "probabilities": {...}, "confidence": 0.8}}
    """

    def __init__(self, nome):
        self.nome = nome  # 'jev-latest' oppure 'jev-1.13'

    def classifica(self, testo):
        # TODO(team DA): chiamata reale al provider con JEV_API_KEY/JEV_BASE_URL,
        # mappa le risposte nella forma del MockClassifier (stesse chiavi),
        # aggiungi "usage" con token e costo per il log in classifica.py.
        raise NotImplementedError(
            "Jev non è ancora configurato: serve la chiave del provider. "
            "Per la demo usa JEV_PROVIDER=mock."
        )


def crea_classificatore():
    """Scegle l'implementazione in base a JEV_PROVIDER nel .env."""
    provider = os.getenv("JEV_PROVIDER", "mock")
    if provider == "mock":
        return MockClassifier()
    if provider in ("jev-latest", "jev-1.13"):
        return JevClassifier(provider)
    raise ValueError(f"JEV_PROVIDER non valido: {provider!r} (mock, jev-latest, jev-1.13)")
```

### Appendice F: `ai/classifica.py`

```python
"""Triage dei testi ospiti: legge i CSV, classifica, scrive JSONL + database.

Uso (dalla root del repo):
    python ai/classifica.py            # batch completo
    python ai/classifica.py --golden   # confronto con ai/data/golden_set.csv

Rilanciare è sicuro: upsert su id_testo, nessun duplicato.
"""

import argparse
import csv
import json
import os
from datetime import datetime
from pathlib import Path

import psycopg2
from psycopg2.extras import Json
from dotenv import load_dotenv

from jev_client import crea_classificatore

BASE = Path(__file__).resolve().parent          # cartella ai/
ROOT = BASE.parent                              # root del repo
load_dotenv(BASE / ".env")

DW = "buby_travel_dw"   # schema del contratto: sola lettura, per il lookup nome->id


def parse_data(s):
    """Accetta dd/mm/yyyy (recensioni) e yyyy-mm-dd (richieste demo)."""
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s.strip(), fmt).date()
        except (ValueError, AttributeError):
            continue
    return None


def leggi_testi():
    """Ritorna la lista dei record da classificare, dai due CSV."""
    recensioni = ROOT / "pipeline" / "data" / "recensioni.csv"
    richieste = BASE / "data" / "richieste_demo.csv"
    if not richieste.exists():
        raise SystemExit("Manca ai/data/richieste_demo.csv: esegui prima python ai/genera_testi_demo.py")
    testi = []
    with recensioni.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            testi.append({
                "id_testo": "rec:" + r["id_recensione"],
                "tipo": "recensione",
                "struttura_nome": r["struttura"],
                "titolo": r["titolo"],
                "testo": r["testo"],
                "lingua": r["lingua"] or "it",
                "ricevuto_il": parse_data(r["data_recensione"]),
            })
    with richieste.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            testi.append({
                "id_testo": "req:" + r["id_richiesta"],
                "tipo": "richiesta",
                "struttura_nome": None,
                "titolo": r["titolo"],
                "testo": r["testo"],
                "lingua": r["lingua"] or "it",
                "ricevuto_il": parse_data(r["ricevuto_il"]),
            })
    return testi


UPSERT = """
INSERT INTO buby_travel_ai.testi_classificati
    (id_testo, tipo, id_struttura, titolo, testo, lingua, ricevuto_il,
     sentiment, urgenza, categoria, confidence, classificatore)
VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
ON CONFLICT (id_testo) DO UPDATE SET
    sentiment = EXCLUDED.sentiment,
    urgenza = EXCLUDED.urgenza,
    categoria = EXCLUDED.categoria,
    confidence = EXCLUDED.confidence,
    classificatore = EXCLUDED.classificatore,
    classificato_il = now()
"""


def run_batch(classificatore, testi, mappa_strutture, conn):
    errori, saltate_tetto = 0, 0
    chiamate = 0
    tetto = int(os.getenv("JEV_MAX_CALLS", "500"))
    jsonl = ROOT / "data" / "enriched" / "testi_classificati.jsonl"
    jsonl.parent.mkdir(parents=True, exist_ok=True)
    usage_log = BASE / "data" / "usage_log.csv"
    risultati = []
    with jsonl.open("w", encoding="utf-8") as out:
        for t in testi:
            if classificatore.nome != "mock" and chiamate >= tetto:
                saltate_tetto += 1
                continue
            try:
                esito = classificatore.classifica(t["testo"])
            except Exception as e:
                # Fail-open: la riga si salta e si conta, il batch non si blocca.
                errori += 1
                if errori <= 3:
                    print(f"  errore su {t['id_testo']}: {e}")
                continue
            chiamate += 1
            id_struttura = mappa_strutture.get(t["struttura_nome"])
            riga = {**t, "id_struttura": id_struttura, **esito}
            riga.pop("struttura_nome")
            with conn.cursor() as cur:
                cur.execute(UPSERT, (
                    riga["id_testo"], riga["tipo"], id_struttura, riga["titolo"],
                    riga["testo"], riga["lingua"], riga["ricevuto_il"],
                    esito["sentiment"], esito["urgenza"], esito["categoria"],
                    Json(esito["confidence"]), esito["classificatore"],
                ))
            out.write(json.dumps(riga, ensure_ascii=False, default=str) + "\n")
            risultati.append(riga)
            if esito.get("usage"):
                nuovo = not usage_log.exists()
                with usage_log.open("a", newline="", encoding="utf-8") as ul:
                    w = csv.writer(ul)
                    if nuovo:
                        w.writerow(["id_testo", "classificatore", "token_input", "token_output", "costo_eur"])
                    u = esito["usage"]
                    w.writerow([riga["id_testo"], esito["classificatore"],
                                u.get("token_input"), u.get("token_output"), u.get("costo_eur")])
    conn.commit()
    return risultati, len(risultati), errori, saltate_tetto


def run_golden(classificatore, testi):
    golden = BASE / "data" / "golden_set.csv"
    if not golden.exists():
        raise SystemExit(
            "Manca ai/data/golden_set.csv. Protocollo: scegli 20 testi (10 recensioni + "
            "10 richieste), etichettali A MANO (colonne: id_testo,sentiment,urgenza) "
            "PRIMA di guardare l'output del classificatore, poi rilancia con --golden."
        )
    per_id = {t["id_testo"]: t for t in testi}
    ok, tot = 0, 0
    with golden.open(encoding="utf-8") as f:
        for g in csv.DictReader(f):
            t = per_id.get(g["id_testo"])
            if t is None:
                print(f"  {g['id_testo']}: non trovato nei testi, salto")
                continue
            esito = classificatore.classifica(t["testo"])
            match = (esito["sentiment"] == g["sentiment"]
                     and str(esito["urgenza"]) == g["urgenza"].strip())
            ok += match
            tot += 1
            print(f"  {g['id_testo']}: {'OK' if match else 'DIFF'} "
                  f"(atteso {g['sentiment']}/{g['urgenza']}, "
                  f"ottenuto {esito['sentiment']}/{esito['urgenza']})")
    pct = 100.0 * ok / tot if tot else 0.0
    print(f"concordanza: {ok}/{tot} ({pct:.0f}%)")
    if pct >= 80:
        print("soglia raggiunta (>=80% exact-match su sentiment E urgenza)")
    else:
        print("sotto soglia: il mock resta 'baseline demo'; documenta il gap con "
              "esempi di errori in docs/report_analisi.md e ripeti il test con Jev.")


def main():
    ap = argparse.ArgumentParser(description="Triage testi ospiti (mock oggi, Jev domani)")
    ap.add_argument("--golden", action="store_true", help="confronto con golden_set.csv")
    args = ap.parse_args()

    classificatore = crea_classificatore()
    testi = leggi_testi()

    if args.golden:
        run_golden(classificatore, testi)
        return

    conn = psycopg2.connect(os.environ["DATABASE_URL"])
    try:
        with conn.cursor() as cur:
            cur.execute((BASE / "schema.sql").read_text(encoding="utf-8"))
            cur.execute(f"SELECT nome, id_struttura FROM {DW}.strutture")
            mappa_strutture = dict(cur.fetchall())
        conn.commit()
        sconosciute = sorted({t["struttura_nome"] for t in testi if t["struttura_nome"]}
                             - set(mappa_strutture))
        if sconosciute:
            n = sum(1 for t in testi if t["struttura_nome"] in sconosciute)
            print(f"attenzione: {n} recensioni con nome struttura non nel DW "
                  f"{sconosciute}: id_struttura NULL")
        risultati, scritte, errori, saltate_tetto = run_batch(
            classificatore, testi, mappa_strutture, conn)
    finally:
        conn.close()

    n_rec = sum(1 for t in testi if t["tipo"] == "recensione")
    n_req = sum(1 for t in testi if t["tipo"] == "richiesta")
    print(f"{n_rec} recensioni + {n_req} richieste → {scritte} righe scritte ({classificatore.nome})")
    if classificatore.nome == "mock":
        print("MOCK: regole keyword, non un modello")
    if errori:
        print(f"errori provider: {errori} righe saltate (fail-open)")
    if saltate_tetto:
        print(f"tetto JEV_MAX_CALLS raggiunto: {saltate_tetto} righe saltate")
    dist = {}
    for r in risultati:
        dist[r["sentiment"]] = dist.get(r["sentiment"], 0) + 1
    print(f"sentiment: {dist}")


if __name__ == "__main__":
    main()
```
