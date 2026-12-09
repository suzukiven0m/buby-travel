# contract/ — Il contratto dati

Questa cartella contiene l'**accordo tra i due team**. È la cosa più importante
del progetto: se il contratto è chiaro, i team possono lavorare in parallelo
senza bloccarsi a vicenda.

## Cosa c'è qui

| File | A cosa serve |
|------|--------------|
| `CONTRATTO.md` | Lo schema dei dati: tabelle, campi, tipi, significato |
| `esempi/` | File di esempio (JSON e JSONL) con la forma esatta dei dati |

## Come si usa

1. Il team Dati propone lo schema guardando i dati originali.
2. Il team Web dice di quali campi ha bisogno per dashboard e assistente.
3. Si scrive tutto in `CONTRATTO.md` e si creano 2–3 file di esempio in `esempi/`.
4. Il team Web usa gli esempi come **mock** finché i dati veri non sono pronti.
5. **Il contratto si congela il 30 dicembre** (termine concesso dal cliente:
   il freeze previsto al SAL 1 del 20 novembre è stato posticipato). Fino ad
   allora si cambia solo con l'accordo di entrambi i team.

## Perché gli esempi sono importanti

Un esempio vale più di mille parole: il team Web può copiare un file da `esempi/`
e costruire l'interfaccia senza aspettare nessuno. Quando i dati veri arrivano,
devono avere **la stessa identica forma**.