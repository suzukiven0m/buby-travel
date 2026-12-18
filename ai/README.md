# Triage AI dei testi ospiti

Leggiamo recensioni ed email degli ospiti e le etichettiamo con tono
(sentiment), urgenza e argomento (categoria), così lo staff le trova già
ordinate nell'app.

Stato: il triage è reale, 300 testi classificati col modello vero (270 recensioni
+ 30 email fittizie). I numeri nel [report di stato](../docs/report_stato_progetto.md).

## Come funziona

```text
recensioni + email  →  ai/classifica.py  →  tabella testi_classificati  →  app
                       sentiment + categoria: modello vero
                       urgenza: regole sulle parole chiave (non un modello)
```

- Sentiment: tono emotivo, positivo / neutro / negativo.
- Urgenza: quanto in fretta va letta una richiesta. 0 nessuna risposta,
  1 questa settimana, 2 oggi. Decisa da regole, non da un modello.
- Categoria: argomento dominante, una delle 12 categorie dei motivi
  (camera, pulizia, prezzo, wi-fi...) più "altro". Elenco nel
  [dizionario dati](../docs/dizionario_dati.md).

Il sentiment arriva da tre fonti, in ordine: servizio live (Space HF
`suzukiven0m/buby-sentiment`) → modello locale (se hai torch) → file
precalcolato su git. Se un testo non è coperto viene contato come mancante:
non si inventa nulla.

> Demo del 18 dicembre: non rilanciare `ai/classifica.py` dal vivo. Il database
> è già popolato e la demo legge, non ricalcola. Lo Space gratuito può dormire:
> se non risponde, basta il precalcolato.

## I file

| File | A cosa serve |
|------|--------------|
| `classifica.py` | legge, classifica, scrive nel database (rilancio sicuro) |
| `urgenza.py` | regole per l'urgenza (0/1/2) |
| `schema.sql` | tabella `testi_classificati`, schema AI separato dal DW |
| `genera_testi_demo.py` + `data/` | le 30 email fittizie e il sentiment precalcolato |
| `space/` + `deploy_space.py` | kit del servizio sentiment live (Space HF) |
| `Sentiment_v1/` | notebook del modello sentiment |
| `jev_client.py` | client Jev, oggi uno stub |

## AI responsabile

- Ogni riga dichiara chi l'ha classificata (`classificatore` e `fonte`).
- Il modello può sbagliare (sarcasmo, negazioni, altre lingue): confidence
  bassa significa "da rivedere a mano".
- Se il servizio dà errore, la riga si salta e si conta: niente risultati inventati.
- Oggi solo testi sintetici. Con testi veri: anonimizzare, elaborare in locale,
  mai committare output reale (il repo è pubblico).
- Il triage supporta lo staff, non risponde da solo agli ospiti.

## Cosa manca

Bozze di risposta AI (B5), login vero (B6), previsioni (B7), set di verifica
del sentiment (20 testi etichettati, soglia 80%). Dettaglio nel
[report di stato](../docs/report_stato_progetto.md).

## Per approfondire

- [Sentiment_v1/README.md](Sentiment_v1/README.md): il modello sentiment.
- [pipeline/README.md](../pipeline/README.md): il sentiment nella pipeline e il runbook.
- [CONTRATTO.md](../contract/CONTRATTO.md): il confine API tra i team.
