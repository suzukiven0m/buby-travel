# contract/ - Il contratto dati

Questa cartella contiene l'accordo tra i due team. Se il contratto è chiaro,
i team lavorano in parallelo senza bloccarsi a vicenda.

## Cosa c'è qui

| File | A cosa serve |
|------|--------------|
| `CONTRATTO.md` | Tabelle, campi, formato di scambio, endpoint API |
| `esempi/` | Risposte JSON reali del server, con la forma esatta dei dati |

Il significato di ogni campo è nel [dizionario dati](../docs/dizionario_dati.md).

## Come si usa

1. Il team Dati propone lo schema guardando i dati originali.
2. Il team Web dice di quali campi ha bisogno per dashboard e assistente.
3. Si scrive tutto in `CONTRATTO.md`, con gli esempi in `esempi/`.
4. Il team Web usa gli esempi come mock finché i dati veri non sono pronti.
5. Il contratto si congela il 30 dicembre (termine concesso dal cliente).
   Fino ad allora si cambia solo con l'accordo di entrambi i team.

## Perché gli esempi sono importanti

Il team Web può copiare un file da `esempi/` e costruire l'interfaccia senza
aspettare nessuno. Quando i dati veri arrivano, devono avere la stessa identica
forma.
