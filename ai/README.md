# Triage AI dei testi ospiti

Leggiamo recensioni ed email degli ospiti e le etichettiamo — **tono**
(sentiment), **urgenza**, **argomento** (categoria) — così lo staff le trova già
ordinate nell'app. Questa pagina è la mappa facile del componente: cosa fa, a
che punto è, dove guardare.

## A che punto siamo

✅ **Fatto e verificato (16 dic 2026).** Il triage è reale, non più un mock.

- **300 testi classificati**: 270 recensioni + 30 email (fittizie, nessun ospite vero).
- Li classifica il **modello sentiment vero** della pipeline: ogni riga lo
  dichiara (`classificatore='sentiment-reale'`).
- Tono: **190 positivi, 82 negativi, 28 neutri**.
- Urgenza delle email: **16** normali, **9** da leggere questa settimana, **5** oggi.
- **270/270 recensioni** abbinate alla struttura giusta (0 senza struttura).
- **Esposto nell'app**: **Reputazione** (recensioni col sentiment) e **Inbox**
  (richieste triaggiate).
- **Riproducibile offline**: un clone senza rete riclassifica tutte le 300 righe
  dai file precalcolati su git.

Il servizio sentiment è uno Space Hugging Face pubblico
(`suzukiven0m/buby-sentiment`, modello FT v3).

## Come funziona

```text
recensioni + email  ─►  ai/classifica.py  ─►  tabella testi_classificati  ─►  app
                        sentiment + categoria: modello vero
                        urgenza: regole keyword (non un modello)
```

- **Sentiment** = tono emotivo (positivo / neutro / negativo).
- **Urgenza** = quanto in fretta va letta una richiesta: 0 nessuna risposta,
  1 questa settimana, 2 oggi. Regola keyword deterministica, **non** un modello.
- **Categoria** = argomento dominante (pulizia, prezzo, posizione, servizi,
  accoglienza, altro).

Il sentiment arriva da tre fonti, in ordine: **servizio live** (Space HF) →
**modello locale** (se hai torch) → **file precalcolato** (su git, per quando non
c'è rete). Se un testo non è coperto, viene conteggiato come mancante: non si
inventa nulla.

> ⚠️ **Demo (18 dic): non rilanciare `ai/classifica.py` live.** Il DB è già
> popolato e la demo **legge**, non ricalcola. Lo Space free può dormire: se non
> risponde, basta il precalcolato.

## I file

| File | A cosa serve |
|---|---|
| `ai/classifica.py` | orchestratore: legge, classifica, scrive nel DB (rilancio sicuro) |
| `ai/urgenza.py` | regole keyword per l'urgenza (0/1/2) |
| `ai/schema.sql` | tabella `testi_classificati` (schema AI separato dal DW) |
| `ai/genera_testi_demo.py` + `ai/data/` | le 30 email fittizie + sentiment precalcolato |
| `ai/space/` + `ai/deploy_space.py` | kit del servizio sentiment live (Space HF) |
| `ai/Sentiment_v1/` | notebook del modello sentiment |
| `ai/jev_client.py` | client Jev (stub: oggi il sentiment viene dalla pipeline) |

## AI responsabile

Il lab lo chiede e lo prendiamo sul serio, in breve:

- **Trasparenza:** ogni riga dichiara chi l'ha classificata. Il sentiment è un
  modello vero; l'urgenza è ancora regole keyword, non AI: lo diciamo.
- **Limiti:** il modello può sbagliare (lingue non italiane, sarcasmo, negazioni).
  Confidence bassa = "da rivedere a mano", non verità.
- **Fail-open:** se il servizio dà errore, la riga si salta e si conta: niente
  risultati inventati, il batch non si blocca.
- **Dati:** oggi solo testi sintetici. Con testi veri: anonimizzare, elaborare in
  locale, mai committare output reale (repo pubblico).
- **Human-in-the-loop:** il triage supporta lo staff, non risponde da solo.
  Nessuna risposta automatica agli ospiti.
- **Costi:** sentiment via Space gratuito; quando Jev sarà attivo, ogni chiamata
  loggherà token/costo con un tetto di budget.

## Cosa manca

Allineato a [`docs/report_stato_progetto.md`](../docs/report_stato_progetto.md):

- **Jev:** lo stub non è implementato (manca la chiave del provider).
- **Golden set:** la misura di affidabilità (20 testi etichettati a mano, soglia
  80%) non è ancora eseguita: manca `ai/data/golden_set.csv`.
- **B5 — Bozze AI:** l'Inbox mostra il triage, ma le bozze di risposta non ci sono.
- **B6 — Auth vera:** ruoli lato server (oggi decorativi, API aperta).
- **B7 — Previsione domanda/pricing:** nessun componente predittivo.

## Per approfondire

- [`Sentiment_v1/README.md`](Sentiment_v1/README.md) — il modello sentiment.
- [`../pipeline/README.md`](../pipeline/README.md) — il sentiment nella pipeline + runbook del servizio live.
- [`../docs/report_stato_progetto.md`](../docs/report_stato_progetto.md) — stato del progetto, componente per componente.
- [`../contract/CONTRATTO.md`](../contract/CONTRATTO.md) — il confine API tra team DA e WSA.
