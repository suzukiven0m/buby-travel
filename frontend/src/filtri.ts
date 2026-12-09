// Filtri globali della dashboard, propagati ai widget che li accettano.
export interface FiltriGlobali {
  struttura_id?: string
  dal: string
  al: string
  granularita: 'giorno' | 'mese'
}

// Default demo-specifico: il periodo dei dati nel DW demo (sempre visibile negli input).
export const DEFAULT_FILTRI: FiltriGlobali = {
  dal: '2025-06-01',
  al: '2025-08-31',
  granularita: 'mese',
}