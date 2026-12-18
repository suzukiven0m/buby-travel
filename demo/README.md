# Demo SAL · vetrina neo-brutalista

`index.html` è la vetrina dello stato avanzamento lavori del 18 dicembre 2026.
Un file solo: si apre col doppio clic, funziona offline, senza backend e senza
rete. Nessuna dipendenza, nessuna build.

## Come si apre

Doppio clic su `index.html`, oppure trascinalo nel browser. Tutto qui.

## Cosa contiene

Otto sezioni più "Le scelte": numeri, architettura, viaggio dei dati, AI e
sentiment, schema del database, team e repo, perché il progetto è fatto così,
cosa manca, prova tu. I diagrammi sono riquadri HTML con frecce testo: si
adattano a ogni larghezza, anche al telefono, senza scorrere in orizzontale.

## Manutenzione

- I diagrammi della vetrina sono HTML scritto a mano, una fotografia di oggi.
  I sorgenti veri restano in `docs/diagrams/*.d2`: quando quelli cambiano,
  aggiorna a mano i riquadri qui (non c'è più nulla da rigenerare o reinserire).
- I numeri nella pagina (righe, prenotazioni, test) sono una fotografia del
  18 dicembre 2026, non si aggiornano da soli. Fonte: `docs/report_stato_progetto.md`.
- Stile e testi: modifica pure HTML e CSS nello stesso file. Niente em dash,
  frasi brevi, italiano semplice.
