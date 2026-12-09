// Catalogo widget: aggiungere un KPI = aggiungere una voce qui.
// Griglia e layout non si toccano.
import type { ComponentType } from 'react'
import type { FiltriGlobali } from '../filtri'
import type { VincoliWidget } from '../dashboard/layout'
import Occupazione from './Occupazione'
import Reputazione from './Reputazione'
import Domanda from './Domanda'
import Segnaposto from './Segnaposto'

export interface DescrittoreWidget extends VincoliWidget {
  titolo: string
  categoria: 'vendite' | 'reputazione' | 'previsioni'
  stato: 'pronto' | 'in_arrivo'
  endpoint?: string
  componente: ComponentType<{ filtri: FiltriGlobali }>
}

export const REGISTRO: DescrittoreWidget[] = [
  {
    id: 'occupazione',
    titolo: 'Occupazione',
    categoria: 'vendite',
    stato: 'pronto',
    endpoint: '/api/kpi/occupazione',
    defaultSize: { w: 6, h: 4 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 12, h: 8 },
    componente: Occupazione,
  },
  {
    id: 'reputazione',
    titolo: 'Reputazione',
    categoria: 'reputazione',
    stato: 'pronto',
    endpoint: '/api/kpi/reputazione',
    defaultSize: { w: 3, h: 4 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 6, h: 6 },
    componente: Reputazione,
  },
  {
    id: 'domanda',
    titolo: 'Domanda',
    categoria: 'vendite',
    stato: 'pronto',
    endpoint: '/api/kpi/domanda',
    defaultSize: { w: 3, h: 4 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 6, h: 6 },
    componente: Domanda,
  },
  {
    id: 'forecast',
    titolo: 'Forecast occupazione',
    categoria: 'previsioni',
    stato: 'in_arrivo',
    defaultSize: { w: 3, h: 3 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 6, h: 6 },
    componente: () => (
      <Segnaposto owner="team Dati" nota="Previsione della domanda futura: modelli in sviluppo nel modulo pipeline." />
    ),
  },
  {
    id: 'sentiment',
    titolo: 'Sentiment recensioni',
    categoria: 'reputazione',
    stato: 'in_arrivo',
    defaultSize: { w: 3, h: 3 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 6, h: 6 },
    componente: () => (
      <Segnaposto owner="team Dati (modulo ai/)" nota="Analisi del testo delle recensioni: urgenza e temi ricorrenti." />
    ),
  },
  {
    id: 'prezzo',
    titolo: 'Prezzo dinamico',
    categoria: 'previsioni',
    stato: 'in_arrivo',
    defaultSize: { w: 6, h: 3 },
    minSize: { w: 3, h: 2 },
    maxSize: { w: 12, h: 6 },
    componente: () => (
      <Segnaposto owner="team Dati" nota="Listino consigliato per struttura e stagione; base dati: /api/listino." />
    ),
  },
]

export const descrittore = (id: string) => REGISTRO.find((w) => w.id === id)