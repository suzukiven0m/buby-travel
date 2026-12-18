# Stato del progetto

Aggiornato al 18 dicembre 2026. Una pagina: cosa funziona, cosa manca, quando.
La storia completa delle modifiche è nella cronologia git.

## In breve

La catena demo di 6 strutture ha dati veri nel database, un'API che li espone e
una web app che li mostra. Il sentiment delle recensioni è reale, il triage delle
email è reale. Restano fuori: le bozze di risposta AI, il login vero e le
previsioni di domanda.

## Cosa funziona

| Componente | Stato |
|------------|-------|
| Pipeline dati (DA) | Gira senza modelli: 6 fonti, 18.064 righe lette, 6 scartate e motivate, 13.882 prenotazioni, 2.778 giorni di occupazione, 270 recensioni. Email e telefoni oscurati nei testi |
| Sentiment (DA) | 270 recensioni su 270 con sentiment, 1.189 motivi estratti. Nella demo arriva dal file precalcolato su git, senza torch. Il servizio vero è lo Space `suzukiven0m/buby-sentiment` |
| Triage AI (DA) | 300 testi classificati col sentiment reale (270 recensioni + 30 email). Riproducibile offline dai file precalcolati. Urgenza a regole, categoria dal modello |
| API (WSA) | 21 endpoint di sola lettura, SQL parametrizzato, 19 test verdi. KPI ponderati corretti |
| Web app (WSA) | 4 pagine: Dashboard, Ricerca, Reputazione, Inbox. 28 test verdi. Dashboard, Ricerca e Reputazione su dati veri; Inbox legge le email reali dal triage |
| Contratto e dizionario | Contratto concordato tra i team, dizionario dati completo campo per campo |

## Cosa manca

| Cosa | Note |
|------|------|
| Bozze di risposta AI (B5) | L'Inbox mostra le richieste ma non genera risposte. Il client Jev è uno stub |
| Login vero (B6) | Oggi è una demo dichiarata nell'interfaccia: l'endpoint risponde 404 e il frontend usa account finti |
| Previsioni di domanda (B7) | Obiettivo 2 del cliente: oggi ci sono solo KPI descrittivi, nessun modello predittivo. Anche la home personalizzabile è un'idea non implementata |
| Set di verifica del sentiment | 20 testi etichettati a mano con soglia 80%: file non ancora presente |
| CI (B10) | I test esistono ma si lanciano a mano |
| Congelamento contratto (B11) | Previsto il 30 dicembre |

## Scadenze

- Presentazione finale: venerdì 18 dicembre.
- Congelamento del contratto: mercoledì 30 dicembre. Da lì si cambia solo insieme.

## Dove approfondire

- Come provare tutto: README nella root e README di `pipeline/`, `backend/`, `frontend/`.
- Ricalcolare il sentiment col modello vero: runbook in `pipeline/README.md`.
- Dati e API: `contract/CONTRATTO.md` e `docs/dizionario_dati.md`.
