# Dizionario dei dati — Buby Travel

> Segnaposto: una riga per ogni campo, da completare man mano che si puliscono
> i dati. Deve restare allineato al contratto (`contract/CONTRATTO.md`).

## Come si compila

Per ogni tabella, elencare i campi con: nome esatto, tipo, significato, esempio.

### Esempio di riga (sui nomi reali del DW)

| Tabella | Campo | Tipo | Significato | Esempio |
|---------|-------|------|-------------|---------|
| prenotazioni | check_in | date (ISO) | Primo giorno di soggiorno | 2025-06-01 |

## Tabelle (schema reale `buby_travel_dw`, DDL in `pipeline/config.py`)

- [ ] dominio: `aree`, `paesi`, `trattamenti`, `canali`
- [ ] anagrafiche: `strutture`, `periodi_apertura`, `camere`, `stagionalita`, `eventi`
- [ ] tariffe: `promozioni`, `promozioni_canali`, `listino`
- [ ] operativi: `prenotazioni`, `occupazione_giornaliera`, `recensioni`, `recensioni_motivi`
- [ ] qualità/log: `scarti`, `pipeline_logs`, `pipeline_runs`
- [ ] viste: `v_recensioni`, `v_sentiment_categorie`, `v_riepilogo_fonti`

I campi principali sono già descritti in `contract/CONTRATTO.md` §1; qui il team Dati
estende campo per campo (nome esatto, tipo, significato, esempio) sui nomi reali qui sopra.
