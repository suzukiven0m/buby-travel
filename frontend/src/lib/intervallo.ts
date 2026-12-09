// Intervallo di default della demo (estate 2025), condiviso fra le sezioni.
export const DEFAULT_FROM = "2025-06-01";
export const DEFAULT_TO = "2025-08-31";

// Validazione dell'intervallo date condivisa fra le sezioni (fix #4).
// Le date sono stringhe ISO (YYYY-MM-DD): il confronto lessicografico è cronologico.
// Restituisce un messaggio d'errore se l'intervallo non è valido, altrimenti null.
export function erroreIntervallo(dal: string, al: string): string | null {
  if (!dal || !al) {
    return "Seleziona sia la data iniziale sia quella finale.";
  }
  if (dal > al) {
    return "La data iniziale deve essere precedente o uguale a quella finale.";
  }
  return null;
}