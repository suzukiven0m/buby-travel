# Buby Travel — Stato del progetto: dove siamo e cosa manca

**Data del report:** 14 dicembre 2026 · **Revisione:** deep dive su tutto il repository (base originale `master` @ `8aeb77a`, PR #11)
**Aggiornamento:** 14 dicembre — PR #14 (recensioni sbloccate, 270 nel DW; **merged in `master` @ `c89482b`**) + PR #15 (`feat/sentiment-servizio`, merge `4e63ca9`, **sul branch `feat/recensioni-nuovo-formato`, non ancora in `master`**): sentiment **SUCCESS senza torch** via file precalcolato (`pipeline/data/sentiment_precalcolato.json`, 270/270 recensioni, 1189 motivi). Documentazione risanificata (frontend costruito, flusso dati reale, `ai/README.md` presente). Le attività completate sono barrate (~~testo~~); lo stato pre-PR #14/#15 resta nelle Appendici B/C/D come storia.
**Metodo:** lettura del codice + verifica live (database avviato, pipeline eseguita, test backend e frontend lanciati, API interrogate). Ogni affermazione tecnica è verificata; i comandi e gli output reali sono in [Appendice C](#appendice-c--verifiche-eseguite-14-dicembre-mattino--stato-pre-pr-14).
**Prossime scadenze:** presentazione finale **ven 18 dic** (4 giorni), congelamento contratto **mer 30 dic**.

---

## 1. Sintesi esecutiva

Il progetto è **più avanti di quanto sembri**: la pipeline dati funziona ed è robusta, le API sono complete e testate, il frontend è costruito e mostra dati veri. Con la PR #14 il blocco delle recensioni è risolto: **l'obiettivo 1 (soddisfazione ospiti) si dimostra con dati reali**. Il sentiment è popolato (270/270) via file precalcolato, senza torch. Restano il triage non riproducibile, i componenti mock (auth/Inbox) e l'obiettivo 2 (previsione):

| Componente | Stato | In una riga |
|---|---|---|
| Pipeline ETL (team Dati) | 🟢 funziona | Estrae 18.064 righe da 6 fonti (incluse 270 recensioni), scarta 6 righe incoerenti; run SUCCESS: sentiment dal precalcolato senza torch (PR #15) |
| Dati recensioni | 🟢 sbloccati (PR #14) | CSV rigenerato: **270 recensioni** nel DW, tutte collegate a prenotazioni reali; voto medio 7.62 |
| Backend API (team Web) | 🟢 completo | 19 endpoint read-only, SQL sicuro, 15 test verdi |
| Frontend (team Web) | 🟡 quattro pagine | Dashboard, Ricerca, Reputazione su dati reali ✅ (270 recensioni + sentiment); Inbox e login sono **demo simulate** |
| Sentiment analysis (team Dati) | 🟢 popolato (PR #15) | 270/270 recensioni con sentiment via file precalcolato (senza torch), 1189 motivi; ricalcolo col modello FT v3 opzionale, runbook `pipeline/README.md` (≥8 GB RAM) |
| Triage AI email/recensioni (team Dati) | 🔴 codice assente dal repo | Ha girato da qualche parte (300 righe classificate nel DB), ma il codice non è mai stato committato: **non riproducibile** |
| Previsione domanda / pricing | 🔴 assente | Obiettivo 2 del cliente: nessun componente predittivo, solo KPI descrittivi |
| Contratto + documentazione | 🟡 incompleti | Contratto allineato ma ancora BOZZA; dizionario dati scheletro (tabelle reali, mancano colonne/tipi); doc risanificate |

### Le 3 urgenze (team Dati): 1 ✅ completata, 2 ✅ sentiment popolato (precalcolato), 3 aperta

1. ~~**Rigenerare `pipeline/data/recensioni.csv` nel formato nuovo** (con `id_prenotazione`). Oggi il setup demo fallisce con questo file presente; senza, si carica tutto ma la reputazione resta vuota.~~ ✅ **Fatto (PR #14)**: `pipeline/rigenera_recensioni.py` ha convertito il CSV — 270/270 recensioni collegate a prenotazioni reali, setup e pipeline OK, reputazione popolata (voto medio 7.62). L'obiettivo 1 si dimostra con dati veri.
2. ~~**Sentiment: esecuzione su macchina capace**~~ ✅ **Popolato (PR #15)**: il file precalcolato `pipeline/data/sentiment_precalcolato.json` (su git, ~330 KB) alimenta il sentiment senza torch → run `SUCCESS`, 270/270 recensioni con sentiment, 1189 motivi (184 positivi / 66 negativi / 20 neutri). Il ricalcolo col modello FT v3 resta **opzionale** per il collega (runbook `pipeline/README.md`, macchina ≥8 GB RAM); il servizio live (`SENTIMENT_SERVICE_URL`) è l'alternativa per testi nuovi.
3. **Recuperare il codice del triage AI** (`ai/classifica.py`, `ai/jev_client.py`): `ai/README.md` è presente (tutorial, con banner che dichiara il codice non committato), ma il codice non è mai stato committato. Nel DB ci sono 300 testi già classificati che nessuno oggi può rigenerare.

> **Nota onesta per la demo del 18:** login e Inbox sono simulati e dichiarati come tali nell'interfaccia ("Auth demo"). Con 4 giorni non è realistico renderli veri *insieme* a previsioni e dizionario. I dati recensioni sono sbloccati (punto 1 ✅): l'obiettivo 1 si dimostra con dati veri; il sentiment è già popolato via precalcolato (punto 2 ✅). Resta il triage (punto 3): l'assistente si presenta come demo mock con integrazione pianificata — oppure con un endpoint minimo di sola lettura sui 300 testi già classificati (quick win, vedi §5).

---

## 2. Il progetto in breve

**Buby Travel** è un progetto didattico ITS Academy per un cliente fittizio (Buby Group): una catena di **6 strutture** — 3 sul lago (Hotel Riva del Lago, Hotel Belvedere, Residence Le Palme) e 3 in montagna (Hotel Cime Bianche, Chalet Alpino, Hotel Monte Rosa).

Due team lavorano su un contratto condiviso (`contract/CONTRATTO.md`):

- **DA/AI (Dati & AI):** pulisce i dati delle 6 strutture, li unifica in un data warehouse, costruisce i componenti di analisi del testo (sentiment, classificazione richieste).
- **WSA (Web Solutions Architect):** espone i dati via API e costruisce la web app per la direzione.

**I 3 obiettivi del cliente:**

1. Capire la **soddisfazione degli ospiti** (recensioni, reputazione per struttura/canale).
2. **Prevedere la domanda** e supportare il **pricing** (stagionalità, lead time, canali).
3. Una **dashboard direzionale** + un **assistente AI** che aiuti a gestire le richieste degli ospiti.

**Requisiti minimi del corso:** dati puliti e documentati secondo contratto; almeno un componente di analisi (KPI); almeno un componente di elaborazione testi; web app funzionante su dati veri; documentazione e demo. La checklist rispetto a questi requisiti è in §3.6.

---

## 3. A che punto siamo, componente per componente

### 3.1 Pipeline dati — 🟢 solida, blocco recensioni risolto (PR #14)

La pipeline (`pipeline/flow.py`, orchestrata con Prefect) fa esattamente quello che promette: legge 6 database sorgente (uno per struttura), unisce, profila, standardizza formati sporchi (date in 4 formati diversi, importi con `€`, virgole/punti, alias di canali e stati), gestisce nulli e outlier, applica regole di business, mette in quarantena le righe incoerenti, valida e carica nel DW.

**Verificato dal vivo (dopo PR #15):** esecuzione `SUCCESS` (sentiment dal file precalcolato, senza torch), 6/6 fonti OK, 18.064 righe estratte, 6 scartate (giorni di occupazione con più camere occupate che disponibili — quarantena corretta e motivata), 13.882 prenotazioni, 2.778 giorni di occupazione e **270 recensioni** nel DW, tutte con sentiment (1189 motivi). Il rilancio non duplica le recensioni. C'è anche la maschera GDPR: email e telefoni nel testo delle recensioni vengono sostituiti con `[email]`/`[telefono]` prima del caricamento.

**~~Il blocco~~ → Risolto (PR #14):** il CSV era nel formato vecchio (niente `id_prenotazione`, date `GG/MM/AAAA`, struttura per nome); il setup si fermava (`SystemExit`) e senza file `recensioni` restava a 0 righe. Ora `pipeline/rigenera_recensioni.py` (stdlib, one-shot) lo ha convertito: 270/270 recensioni abbinate a prenotazioni reali per struttura + mese soggiorno + data plausibile (0–13 giorni dopo il check-out, mediana 0), testi e voti invariati. Il setup stampa "270 recensioni, 270 assegnate"; la Reputazione mostra dati veri (voto medio 7.62). La "Nota demo" di `contract/CONTRATTO.md` è aggiornata di conseguenza.

### 3.2 Backend API — 🟢 completo e ben fatto

19 endpoint di sola lettura (anagrafiche, prenotazioni, recensioni, 3 gruppi KPI, monitoraggio pipeline). Scelte tecniche giuste: SQL sempre parametrizzato, identificatori solo via whitelist, connessioni in pool **read-only imposte dal server** con timeout 15 s, modelli Pydantic su ogni risposta, CORS limitato alle origini di sviluppo. I KPI sono calcolati correttamente (tasso ponderato, ADR e RevPAR da somme, non medie di medie) — confrontati oggi con query SQL di controllo: occupazione giu–ago 2025 = 66,28%, ADR 166,05 €, RevPAR 110,06 €. **15 test pytest, tutti verdi.**

Cosa non c'è (e il README lo dichiara): autenticazione e assistente AI. Oggi `/api/auth/login` e `/api/guest-requests` rispondono **404** (verificato).

### 3.3 Frontend — 🟡 costruito e funzionante, metà su dati veri

React 19 + TypeScript + Tailwind, 4 pagine (Dashboard, Ricerca, Reputazione, Inbox), routing negli URL, filtri condivisi per struttura/area, code splitting per pagina, 26 test vitest verdi, build pulita.

- **Dashboard e Ricerca: dati veri.** KPI, trend, mix canali, confronto lago/montagna arrivano dalle API e dal DW demo. ✅
- **Reputazione: dati veri ✅ (PR #14/#15).** 270 recensioni, voto medio 7.62, breakdown per struttura/piattaforma/fasce di voto; sentiment popolato (270/270) via precalcolato. Nota: l'API espone voto e testo, le colonne sentiment nel DW non sono ancora nei modelli di risposta.
- **Inbox (assistente HITL): simulata.** Le 6 richieste ospiti sono fittizie (`DEMO_GUEST_REQUESTS`), le modifiche vivono in memoria nel browser, il ruolo `property_manager` è rispettato ma solo lato client. Il fallback è etichettato (`isDemoFallback`).
- **Login: demo.** Prova l'endpoint reale, riceve 404, ripiega su un token demo con 3 account predefiniti (password `demo`); nell'interfaccia compare il badge "Auth demo". C'è anche un fallback offline.

In sintesi: la parte "vetrina sui dati" è pronta per la demo; la parte "assistente + auth" è un prototipo onesto ma non integrato.

### 3.4 Componenti AI — 🟢 sentiment popolato (precalcolato, PR #15); 🔴 triage non riproducibile

**Sentiment (`pipeline/sentiment.py`, 565 righe):** logica del notebook portata in pipeline senza stravolgerla. 3 modelli Hugging Face (XLM-R per il sentiment, nlptown per testi >175 caratteri, mDeBERTa zero-shot per 12 categorie), più il modello fine-tuned v3 quando disponibile (89% vs 79% della v2 sul gruppo etichettato a mano). Cache con impronta condivisa col notebook: si paga una volta sola. **Aggiornamento PR #15:** senza torch la pipeline usa il file precalcolato `pipeline/data/sentiment_precalcolato.json` (su git, ~330 KB) → run `SUCCESS` con 270/270 recensioni e 1189 motivi (184 positivi / 66 negativi / 20 neutri). Priorità delle fonti: servizio live (`SENTIMENT_SERVICE_URL`) → modello locale (torch) → precalcolato. Il ricalcolo col modello FT v3 (dipendenze in `pipeline/requirements-sentiment.txt`, modello in `ai/Sentiment_v1/modelli/`) resta opzionale: il runbook `pipeline/README.md` guida il collega su macchina ≥8 GB RAM. `PARTIAL` solo se il precalcolato manca/è corto con policy `skip` (il sentiment già salvato non viene cancellato).

**Triage (`ai/README.md`, 1086 righe):** il README descrive un classificatore di email/recensioni (mock oggi, Jev domani) con tabella `buby_travel_ai.testi_classificati`. **Il codice (`ai/classifica.py`, `ai/jev_client.py`) non è mai stato committato.** Nel database però la tabella esiste con **300 righe** (270 recensioni + 30 email): qualcuno l'ha fatto girare in locale. Oggi quel risultato non è riproducibile da chi clona il repo. `ai/README.md` è presente sul branch (con un banner che dichiara il codice non committato e rimanda al componente sentiment reale); resta da committare il codice del triage o documentare il descope.

### 3.5 Contratto e documentazione — 🟡 buoni ma incompleti

- `contract/CONTRATTO.md`: **BOZZA**, ma allineata allo schema reale e agli endpoint reali, con 3 esempi di risposta veri. Regole non spuntate: dizionario dati e congelamento (30 dic).
- `docs/api.md` e `contract/CONTRATTO.md`: aggiornati (PR #14/#15) — 270 recensioni nel DW demo con sentiment, run SUCCESS via precalcolato senza torch.
- `docs/architettura.md`, `README.md` root, `docs/repo.md`, diagrammi D2: **risanificati** — frontend costruito (React 19, 4 pagine), flusso dati reale (CSV → 6 DB Postgres → DW), cartelle `data/raw|clean|enriched` dichiarate come segnaposto vuoti.
- `docs/dizionario_dati.md`: allineato alle tabelle reali del DW (non più nomi inventati), ma ancora **scheletro**: mancano colonne, tipi e chiavi per tabella (B8).
- `ai/README.md`: presente, con banner che dichiara il codice triage non committato e rimanda al sentiment reale (`ai/Sentiment_v1/`).
- Niente CI: i test esistono ma si lanciano a mano.

### 3.6 Checklist rispetto ai requisiti minimi del corso

| Requisito | Stato |
|---|---|
| Dati puliti e documentati secondo contratto | 🟡 puliti sì (verificato), documentati in parte (dizionario scheletro su tabelle reali, contratto BOZZA) |
| ≥1 componente di analisi (KPI) | 🟢 occupazione + domanda + reputazione su dati veri (270 recensioni, PR #14) |
| ≥1 componente di elaborazione testi | 🟢 sentiment popolato (270/270, precalcolato PR #15); triage con codice assente |
| Web app funzionante su dati veri | 🟡 dashboard/ricerca/reputazione sì; inbox/auth mock |
| Documentazione e demo | 🟢 doc risanificate; demo fattibile (dati + sentiment reali); restano triage e auth/Inbox mock |

---

## 4. Cosa manca (in ordine di priorità)

### 🔴 Bloccanti per la demo (B1–B2 ✅ PR #14, B3 ✅ PR #15)

| # | Cosa | Dove | Chi |
|---|---|---|---|
| ~~B1~~ | ~~`recensioni.csv` nel formato nuovo con `id_prenotazione` (il setup demo oggi fallisce)~~ ✅ **Fatto (PR #14)**: `rigenera_recensioni.py`, 270/270 abbinate | `pipeline/data/recensioni.csv` | DA |
| ~~B2~~ | ~~Recensioni nel DW (0 righe, reputazione vuota)~~ ✅ **Fatto (PR #14)**: 270 righe, voto medio 7.62, reputazione popolata | `buby_travel_dw.recensioni` | DA |
| ~~B3~~ ✅ | ~~Ambiente sentiment~~ → **Fatto (PR #15)**: precalcolato su git → run SUCCESS, 270/270 con sentiment, 1189 motivi. Ricalcolo col modello FT v3 opzionale (runbook `pipeline/README.md`, ≥8 GB RAM) | `pipeline/data/sentiment_precalcolato.json` | DA |
| B4 | Codice triage AI nel repo (300 righe nel DB non riproducibili); `ai/README.md` già presente | `ai/` (codice mai committato) | DA |

### 🟠 Importanti (da decidere/pianificare, non tutti fattibili entro il 18)

| # | Cosa | Dove | Chi |
|---|---|---|---|
| B5 | Assistente/Inbox reale: endpoint `/api/guest-requests` + bozze AI (obiettivo 3) | `frontend/src/api/client.ts:583-644`, backend | WSA+DA |
| B6 | Auth vera: `/api/auth/login` + ruoli lato server (oggi decorativi, API aperta) | `frontend/src/api/client.ts:126-146`, backend | WSA |
| B7 | Previsione domanda/pricing (obiettivo 2): nessun componente predittivo | — | DA |
| B8 | Dizionario dati completo: tabelle reali già elencate, mancano colonne/tipi/chiavi (regola del contratto non spuntata) | `docs/dizionario_dati.md` | DA |
| ~~B9~~ ✅ | ~~Allineare le doc~~ → **Fatto (sanitize)**: architettura, README root, repo.md, diagrammi D2, api.md, CONTRATTO, dizionario, ai/README, struttura_analisi, contract/README allineati alla realtà verificata | `docs/`, `README.md`, `contract/`, `ai/README.md` | entrambi |

### 🟡 Minori / igiene

| # | Cosa | Dove |
|---|---|---|
| B10 | CI (GitHub Actions: pytest + vitest + build; serve un Postgres di servizio) | `.github/` assente |
| B11 | Contratto ancora BOZZA: decidere il freeze (30 dic è *dopo* la demo del 18) | `contract/CONTRATTO.md` |
| B12 | Messaggio d'errore credenziali solo PowerShell (il team usa Linux/uv) | `pipeline/config.py:50-56` |
| B13 | `StarletteDeprecationWarning`: httpx → httpx2 nei test backend | `backend/requirements-dev.txt` |
| B14 | Review PR #8 citata nel commit ma non nel repo (`plans/` è gitignored) | commit `8b4d9bd` |

---

## 5. Roadmap consigliata (14 → 18 dic, poi verso il 30)

**Giorno 1 (14–15 dic) — sbloccare i dati.**
- DA: ~~rigenerare `recensioni.csv` con `id_prenotazione`, date ISO, nomi struttura normalizzati~~ ✅ fatto (PR #14): 270/270 abbinate, varianti di nome risolte con mappa esplicita nello script. `ai/README.md` è presente; resta committare il codice del triage — oppure documentare il descope.
- WSA: ~~correggere le doc obsolete (B9)~~ ✅ fatto (sanitize): allineate alla realtà verificata.

**Giorno 2 (15–16 dic) — far girare l'AI.**
- DA: ~~sentiment~~ ✅ popolato via precalcolato (PR #15): run SUCCESS, 270/270, 1189 motivi. **Opzionale:** il collega ricalcola col modello FT v3 (runbook `pipeline/README.md`, macchina ≥8 GB RAM, ~1 h CPU) o usa il servizio live per testi nuovi; ritorno opzionale del DW (`pg_dump`/`pg_restore`).
- WSA+DA: decidere lo scope assistente per la demo. **Opzione A (onesta, costo zero):** tenere il mock etichettato. **Opzione B (quick win):** endpoint read-only minimo su `buby_travel_ai.testi_classificati` (le 300 righe esistono già) per mostrare output AI veri nell'Inbox — resta il problema di riproducibilità B4.

**Giorno 3 (17 dic) — prova generale.**
- `./dev.sh` end-to-end, verifica KPI incrociata, scaletta demo che mostri: dati reali → sentiment → monitoraggio pipeline. Prima stesura del dizionario dati dalle tabelle reali.

**Giorno 4 (18 dic) — demo.**

**Dopo la demo, verso il 30 dic:** auth vera (B6), previsione domanda almeno come baseline stagionalità+lead time o descope esplicito concordato (B7), CI (B10), dizionario completo (B8), **freeze del contratto** (B11 — consigliato congelare *prima* della demo se possibile, per stabilità).

> Capacità realistica: 4 giorni non bastano per auth + previsioni + assistente vero. B1–B2 (PR #14) e B3 (sentiment via precalcolato, PR #15) sono fatti: l'obiettivo 1 è su dati reali con sentiment. B4 (triage) resta il pezzo mancante dell'obiettivo 3; B7 (previsione) è l'obiettivo 2 assente.

---

## Appendice A — Architettura tecnica

### A.1 Stack

| Livello | Tecnologia | Note |
|---|---|---|
| Orchestratore ETL | Prefect 3.9.6 | flow `buby_travel_etl_multi_db`, server temporaneo locale |
| Pipeline | Python 3.12 (venv `uv`), pandas, psycopg2 | `pipeline/flow.py` 74 righe, `tasks.py` 1473, `config.py` 717 |
| Database | PostgreSQL (container `buby-postgres`, :5432, db `buby_travel`, user `buby`) | schemi `buby_travel_dw` + `buby_travel_ai` |
| Backend | FastAPI + psycopg2 (pool 1–8) + Pydantic | read-only imposto dal server, `statement_timeout=15s` (`backend/app/db.py:33`) |
| Frontend | React 19.2, Vite 7.3, TS 5.9, Tailwind 4.1, Recharts 3.11 | vitest 5.1; build = `tsc --noEmit && vite build` |
| Avvio | `./dev.sh` | DB + backend :8000 + frontend :5173, controlli porte, bootstrap `.env` |

### A.2 Flusso dati reale

```
pipeline/data/*.csv ──(crea_database_demo.py)──▶ 6 DB sorgente (db_riva_del_lago, …)
      ──(flow.py: extract→merge→profile→standardize→categoricals→missing→outliers
         →business rules→quarantine→sentiment→validate→load→log)──▶ buby_travel_dw
      ──(FastAPI read-only, 19 endpoint)──▶ frontend React
```

Il flusso `data/raw → data/clean → data/enriched` descritto nel README root **non è implementato**: quelle cartelle contengono solo `.gitkeep`.

### A.3 Inventario DW (conteggi verificati il 14 dic, aggiornati dopo PR #15 — stato pre-PR #14 in Appendici C/D)

| Tabella | Righe | | Tabella | Righe |
|---|---|---|---|---|
| aree | 2 | | listino | 591 |
| paesi | 13 | | prenotazioni | 13.882 |
| trattamenti | 4 | | occupazione_giornaliera | 2.778 |
| canali | 7 | | recensioni | **270** (sentiment 270/270, PR #15) |
| strutture | 6 | | recensioni_motivi | **1189** (PR #15) |
| periodi_apertura | 12 | | scarti | 6 |
| camere | 19 | | pipeline_runs | 6 (ultimo SUCCESS, fonte precalcolato) |
| stagionalita | 62 | | pipeline_logs | (audit) |
| eventi | 8 | | promozioni / promozioni_canali | 4 / 15 |

Viste: `v_recensioni`, `v_riepilogo_fonti`, `v_sentiment_categorie`.
Schema AI: `buby_travel_ai.testi_classificati` = **300 righe** (colonne: `id_testo, tipo, id_struttura, titolo, testo, lingua, ricevuto_il, sentiment, urgenza, categoria, confidence, classificatore, classificato_il`).

### A.4 Endpoint (19, tutti GET, prefisso `/api`)

`health` · `strutture`, `strutture/{id}`, `camere`, `canali`, `promozioni`, `listino`, `stagionalita`, `eventi` · `prenotazioni`, `prenotazioni/{id}` · `recensioni`, `recensioni/{id}` · `kpi/occupazione`, `kpi/reputazione`, `kpi/domanda` · `monitoraggio/runs`, `monitoraggio/scarti`, `monitoraggio/fonti`.
Convenzioni: paginazione `page/page_size` (max 200), filtri `dal/al` inclusi (422 se invertiti), errori 404/422. Dettaglio: `docs/api.md`.

### A.5 Sentiment: architettura

- `cardiffnlp/twitter-xlm-roberta-base-sentiment` per il sentiment (`pipeline/sentiment.py:58`); `nlptown/bert-base-multilingual-uncased-sentiment` per testi > `SOGLIA_LUNGO=175` caratteri (`:62`).
- Zero-shot `MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` su 12 categorie con descrizioni in inglese (F1 81% vs 64% con descrizioni italiane).
- FT v3 (`SENTIMENT_MODEL_FT`, default `modelli/sentiment_ft_v3` relativo a `pipeline/`, `config.py:305-306`): 89% vs 79% v2 sul gruppo etichettato a mano; 80% vs 79% su `online_10`.
- Soglie: categoria 0.2, delta seconda categoria 0.05, polarità 0.30; "misto" escluso dal sentiment complessivo.
- Cache `cache_analisi.json` con impronta condivisa col notebook; `SENTIMENT_DIR` default `pipeline/risultati_sentiment` (`config.py:302`).
- Policy errore `skip` (default): dati caricati comunque, run `PARTIAL` se il sentiment salta (`pipeline/flow.py:48-50`); `SENTIMENT_ENABLED=0` disattiva.
- GDPR: email/telefoni oscurati in `pipeline/tasks.py:801`.

> I valori di accuratezza (89%/79%, F1 81%/64%) e i tempi (~1 h/300 recensioni) sono **dichiarati nel codice/README del notebook, non rimisurati** in questa revisione.

### A.6 Postura di sicurezza

SQL parametrizzato + identificatori via `psycopg2.sql` e whitelist; transazioni read-only imposte dal server + timeout 15 s; CORS limitato a `localhost:5173/3000` (`backend/app/main.py:16`); password solo in `.env` (gitignored). **Manca l'autenticazione**: chiunque raggiunga :8000 legge tutto (mitigato dal read-only). I ruoli frontend (`admin/manager/property_manager`) sono enforced solo client-side.

---

## Appendice B — Finding dettagliati

Formato: severità · file:riga · evidenza · rimedio.

**~~B1 🔴 CSV recensioni formato vecchio → setup demo fallisce~~ ✅ RISOLTO (PR #14).**
`pipeline/crea_database_demo.py:82-84` cerca la colonna id prenotazione (alias in `RENAME['recensioni']`, `pipeline/config.py:137-148`); il CSV attuale ha header `id_recensione,piattaforma,data_recensione,struttura,…` senza nessuno degli alias. Esecuzione reale: exit 1, `SystemExit: recensioni.csv: non trovo la colonna con l'id della prenotazione`. Colonne richieste dal contratto: `id_recensione, id_prenotazione, data_recensione, voto, piattaforma, titolo, testo` (`pipeline/README.md:152`). **Risolto (PR #14):** `pipeline/rigenera_recensioni.py` (stdlib, one-shot) ha rigenerato il CSV: 270/270 recensioni collegate a prenotazioni reali (struttura, mese soggiorno, data 0–13 gg dopo il check-out), testi/voti invariati, voto `punteggio/scala`, date ISO. Setup: "270 recensioni, 270 assegnate". L'evidenza qui sopra è lo stato storico pre-fix.

**~~B2 🔴 Recensioni vuote nel DW~~ ✅ RISOLTO (PR #14).**
Verificato: `SELECT count(*) FROM buby_travel_dw.recensioni` → 0; `GET /api/kpi/reputazione` → 200 con `{"num_recensioni":0,"num_con_voto":0,"voto_medio":null}`. Conseguenza diretta di B1. **Risolto (PR #14):** setup+flow rilanciati → `recensioni` = 270 righe, `GET /api/kpi/reputazione` → `{num_recensioni:270, num_con_voto:270, voto_medio:7.62}`; "Nota demo" del contratto aggiornata. L'evidenza qui sopra è lo stato storico pre-fix.

**~~B3 🟡 Sentiment: runbook pronto, esecuzione su macchina capace~~ ✅ RISOLTO (PR #15).**
`torch`/`transformers` commentati in `pipeline/requirements.txt`; import lazy con try/except in `pipeline/tasks.py:1282`; `import torch` nel venv → `ModuleNotFoundError`. **Risolto (PR #15):** senza torch la pipeline usa il file precalcolato `pipeline/data/sentiment_precalcolato.json` (su git, ~330 KB) → run `SUCCESS`, 270/270 recensioni con sentiment, 1189 motivi (184 positivi / 66 negativi / 20 neutri), `v_sentiment_categorie` = 76 righe. Il ricalcolo col modello FT v3 (macchina ≥8 GB RAM, runbook `pipeline/README.md`) o il servizio live restano opzionali per testi nuovi. L'evidenza "PARTIAL senza torch" è lo stato storico pre-PR #15 (Appendice D).

**B4 🔴 Triage AI: codice assente, risultato non riproducibile.**
`git ls-files ai/` → solo `Sentiment_v1/` + `README.md`; `ai/classifica.py` e `ai/jev_client.py` descritti nel README (1086 righe, PR #2 `45097d7`) ma mai committati. `buby_travel_ai.testi_classificati` ha 300 righe (270 recensioni + 30 email). `ai/README.md` è presente sul branch (banner aggiunto: dichiara il codice non committato e rimanda al sentiment reale). **Rimedio:** committare il codice (anche solo il MockClassifier) oppure rimuovere la promessa e documentare il descope.

**B5 🟠 Inbox/assistente interamente mock.**
`GET /api/guest-requests` → 404 (verificato). Fallback in `frontend/src/api/client.ts:583-644`: `demoInboxStore` in memoria da `DEMO_GUEST_REQUESTS` (`frontend/src/data/corpusInsights.ts:25`, 6 richieste fittizie S01–S06 con bozze). PATCH simulata; 403 per `property_manager` solo client-side (`client.ts:632-636`, `Inbox.tsx:107`). Obiettivo 3 non dimostrato su dati reali. **Rimedio:** endpoint reale + generazione bozze AI; quick win: lettura di `testi_classificati` (300 righe già nel DB).

**B6 🟠 Auth demo, ruoli decorativi.**
`POST /api/auth/login` → 404 (verificato). Fallback `frontend/src/api/client.ts:126-146` (`demoToken`, `demo_mode:true`); account demo con password `demo` in `frontend/src/Login.tsx:9-24`; fallback offline `Login.tsx:52-60`; badge "Auth demo" `App.tsx:123-125`. API senza auth (mitigazioni: read-only server-side, CORS dev). **Rimedio:** endpoint login + verifica ruoli lato server; post-demo.

**B7 🟠 Obiettivo 2 (previsione/pricing) assente.**
Nessun componente predittivo nel repo; `kpi/domanda` è descrittivo (mix canali/paesi/trattamenti, lead time medio, `backend/app/routers/kpi.py`). **Rimedio:** baseline semplice (stagionalità × lead time) o descope esplicito concordato col cliente/mentor.

**B8 🟠 Dizionario dati scheletro.**
`docs/dizionario_dati.md` ora elenca le tabelle reali del DW (non più `dim_property`/`fact_booking` inventati) e rimanda al DDL (`pipeline/config.py`, CONTRATTO §1), ma mancano colonne, tipi e chiavi per tabella. Regola del contratto non spuntata. **Rimedio:** completarlo dalle tabelle reali (A.3) con colonne, tipi, chiavi, fonte.

**~~B9 🟡 Documentazione obsoleta~~ ✅ RISOLTO (sanitize).**
`docs/architettura.md:14` diceva frontend "ancora da costruire"; `README.md` root flusso `raw/clean/enriched`; riferimenti ad `ai/README.md`. **Risolto:** allineati `docs/architettura.md`, `README.md` root, `docs/repo.md`, `docs/api.md`, `contract/CONTRATTO.md` + `contract/README.md`, `docs/dizionario_dati.md`, `docs/struttura_analisi.md`, `ai/README.md`, `frontend/README.md`, `data/README.md`, `docs/README.md` e i diagrammi D2 (+SVG rigenerati) alla realtà verificata. `backend/README.md` verificato accurato.

**B10 🟡 Niente CI.** Test esistono (15 backend + 26 frontend) ma manuali. **Rimedio:** GitHub Actions con servizio Postgres + DW demo caricato, poi pytest/vitest/build.

**B11 🟡 Contratto BOZZA, freeze dopo la demo.** `contract/CONTRATTO.md` stato BOZZA; freeze 30 dic, demo 18 dic. **Rimedio:** congelare prima della demo se possibile, o accettare il rischio di modifiche post-demo.

**B12 🟡 Messaggio credenziali solo PowerShell.** `pipeline/config.py:50-56` istruisce `$env:DATABASE_URL=…`; su Linux serve `export`. **Rimedio:** aggiungere la variante bash.

**B13 🟡 Deprecazione httpx nei test.** `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead`. **Rimedio:** aggiornare `backend/requirements-dev.txt`.

**B14 🟡 Storia review persa.** Commit `8b4d9bd` cita `plans/pr8review.md` ma `plans/` è gitignored: il file non è nel repo. **Rimedio:** committare le review rilevanti o linkarle altrove.

---

## Appendice C — Verifiche eseguite (14 dicembre, mattino — stato pre-PR #14)

> Storico: queste verifiche fotografano lo stato **prima** del fix recensioni. Lo stato attuale è in Appendice D.

Ambiente: venv Python 3.12 del repo, container `buby-postgres` avviato per la verifica (`docker start buby-postgres`, :5432). `DATABASE_URL=postgresql://buby:buby@localhost:5432/buby_travel` esportata per la pipeline (il config legge solo env, non `.env`).

**C.1 Stato del DB prima della verifica**
```
recensioni: 0 · prenotazioni: 13882 · occupazione_giornaliera: 2778 · scarti: 6
buby_travel_ai.testi_classificati: 300 righe
pipeline_runs: 1 run (2 dic, SUCCESS, 17794 estratti / 6 scartati / 17403 inseriti, details senza sentiment)
```

**C.2 Setup demo con il CSV attuale → fallimento riproducibile**
```
$ cd pipeline && python crea_database_demo.py data
exit=1
recensioni.csv: non trovo la colonna con l'id della prenotazione. Colonne: ['id_recensione',
'piattaforma', 'data_recensione', 'struttura', 'periodo_soggiorno', 'tipo_viaggio', 'paese',
'lingua', 'punteggio', 'scala', 'titolo', 'testo', 'risposta_direzione', 'autore'].
Aggiungi il suo nome in RENAME['recensioni'] in config.py.
```
(Senza `DATABASE_URL` esportata: `RuntimeError: Credenziali PostgreSQL non impostate`, `config.py:53`.)

**C.3 Setup senza CSV + pipeline completa → successo, recensioni vuote**
```
$ mv data/recensioni.csv data/recensioni.csv.bak   # poi ripristinato, checksum verificato
$ python crea_database_demo.py data   → exit=0, "Database demo creati." (6 DB)
$ python flow.py                      → exit=0
Stato pipeline registrato: SUCCESS (fonti ok=6, fonti in errore=0, estratti=17794,
scartati=6, inseriti=0, aggiornati=17386)
Sentiment: nessuna recensione con testo da analizzare.
Validazione: … prenotazioni=13882, occupazione=2778, recensioni=0, recensioni_motivi=0
pipeline_runs id=2: SUCCESS, details->sentiment = {"stato":"nessun testo","con_testo":0,"recensioni":0}
```
Idempotenza confermata: secondo passaggio 0 inseriti / 17.386 aggiornati.

**C.4 Test backend**
```
$ cd backend && DATABASE_URL=… python -m pytest tests/ -q
15 passed, 1 warning in 0.25s   (warning: StarletteDeprecationWarning httpx → httpx2)
```

**C.5 Test e build frontend**
```
$ cd frontend && npm test     → Test Files 4 passed, Tests 26 passed (252ms)
$ npm run build               → tsc + vite OK in 2.85s
chunks: index 267.53 kB (gzip 82.97) · ComposedChart 469.84 kB (gzip 133.85)
Dashboard 40.20 kB · Reputazione 14.07 · Ricerca 13.39 · Inbox 10.58 · css 40.03 kB
```

**C.6 Sonde API (TestClient, DW demo caricato)**
```
GET /api/health                     → {"status":"ok","database":"up"}
GET /api/kpi/reputazione?dal=2025-01-01&al=2025-12-31
                                    → 200 {"num_recensioni":0,"num_con_voto":0,"voto_medio":null}
POST /api/auth/login                → 404
GET /api/guest-requests             → 404
GET /api/kpi/occupazione?dal=2025-06-01&al=2025-08-31
                                    → tasso 66.28% · ADR 166.05 € · RevPAR 110.06 €
```

**C.7 Ripristino ambiente**
`recensioni.csv` ripristinato: `md5sum -c` → OK. Nessun file di codice modificato. Il container `buby-postgres` è stato lasciato attivo (comodo per provare `./dev.sh`); il DW contiene la run di verifica (id=2). **C.1 è quindi uno stato storico:** interrogando oggi il DB si trovano 2 run in `pipeline_runs`, non 1.

---

## Appendice D — Verifiche PR #14 (14 dicembre, pomeriggio)

Branch `feat/recensioni-nuovo-formato` @ `243b16a` (PR #14), macchina locale senza torch (7 GB RAM).

**D.1 Conversione CSV** — `python3 rigenera_recensioni.py`: OK 270/270; gap check-out→recensione 0–13 gg (mediana 0); per struttura S01 62 · S02 46 · S03 36 · S04 56 · S05 30 · S06 40; testi/titoli/voti invariati (assert vs file originale).

**D.2 Setup + pipeline** — `crea_database_demo.py data` → "recensioni.csv: 270 recensioni, 270 assegnate a una struttura."; `flow.py` → `PARTIAL` (fonti ok=6, errori=0, estratti=18064, scartati=6, inseriti=270, aggiornati=17386). Log: "Sentiment saltata (ModuleNotFoundError: No module named 'torch') … policy 'skip'".

**D.3 DW** — `recensioni`=270 (con_sentiment=0), voto_medio 7.62 (min 3.7, max 10.0); `recensioni_motivi`=0; FK: 0 recensioni orfane (LEFT JOIN prenotazioni); flag: 4 `testo_molto_breve`; `pipeline_runs`: id=3 PARTIAL, errors="sentiment: ModuleNotFoundError: No module named 'torch'". Vista `v_recensioni` per struttura (n/voto medio): Riva del Lago 62/8.26 · Cime Bianche 56/7.29 · Belvedere 46/7.16 · Monte Rosa 40/7.91 · Le Palme 36/6.84 · Chalet Alpino 30/8.14.

**D.4 Test** — backend pytest 15/15 (3 test aggiornati al nuovo stato: recensioni 270, monitoraggio SUCCESS|PARTIAL con motivo sentiment, reputazione popolata); frontend vitest 26/26; build + typecheck puliti.

**D.5 API + smoke** — `GET /api/kpi/reputazione` → `{num_recensioni:270, num_con_voto:270, voto_medio:7.62}`; smoke full-stack (uvicorn :8000 + vite :5173, proxy /api) → stessi dati, SPA servita.

**D.6 Review** — advisor: sound; 6 sharpening applicati nel commit `243b16a` (test PARTIAL solo per motivo sentiment; `pg_restore --no-owner --no-acl`; invariante PARTIAL nel contratto; nota one-shot nel README; RAM ≥8 GB totali/≥6 liberi; nota gap mediana 0 + riconteggio FK nella PR).

**Aggiornamento PR #15 (verificato):** run sentiment via precalcolato → `SUCCESS`, 270/270 con sentiment, `recensioni_motivi`=1189, `v_sentiment_categorie`=76 righe, distribuzione 184 positivi / 66 negativi / 20 neutri (`pipeline_runs` id=6, fonte "precalcolato"). **Ancora non verificato:** ricalcolo col modello FT v3 su macchina reale (≥8 GB RAM), pin `transformers==5.23.0`, cache condivisa tra macchine, servizio live su testi nuovi.

---

*Report generato da revisione del codice + verifica live. Riferimenti `file:riga` relativi alla root del repo: base originale `master` @ `8aeb77a`; PR #14 (`243b16a`) **merged in `master` @ `c89482b`**; PR #15 (`feat/sentiment-servizio`, merge `4e63ca9`) su `feat/recensioni-nuovo-formato` (non ancora in `master`); documentazione risanificata. Stato DB verificato: `pipeline_runs` id=6 SUCCESS, 270/270 recensioni con sentiment, 1189 motivi.*
