import { useState } from 'react'
import { useDati } from '../api/client'
import type { Canale, Pagina, Prenotazione } from '../api/tipi'
import { CampoData, SelectStruttura } from '../components/Filtri'
import TabellaDati, { type Colonna } from '../components/TabellaDati'
import { DEFAULT_FILTRI } from '../filtri'
import { euro } from '../format'

const STATI = ['confermata', 'cancellata', 'no-show'] as const

const colonne: Colonna<Prenotazione>[] = [
  { titolo: 'Prenotazione', render: (p) => p.id_prenotazione },
  { titolo: 'Struttura', render: (p) => p.id_struttura },
  { titolo: 'Check-in', render: (p) => p.check_in },
  { titolo: 'Check-out', render: (p) => p.check_out },
  { titolo: 'Notti', render: (p) => p.notti },
  { titolo: 'Canale', render: (p) => p.canale },
  { titolo: 'Stato', render: (p) => p.stato },
  { titolo: 'Importo', render: (p) => euro(p.importo_totale_eur) },
]

export default function Prenotazioni() {
  const [struttura, setStruttura] = useState('')
  const [dal, setDal] = useState(DEFAULT_FILTRI.dal)
  const [al, setAl] = useState(DEFAULT_FILTRI.al)
  const [stato, setStato] = useState('')
  const [canale, setCanale] = useState('')
  const [page, setPage] = useState(1)
  const canali = useDati<Canale[]>('/api/canali')

  const { dati, errore, caricamento } = useDati<Pagina<Prenotazione>>('/api/prenotazioni', {
    struttura_id: struttura || undefined,
    dal,
    al,
    stato: stato || undefined,
    canale: canale || undefined,
    page,
    page_size: 50,
  })

  const aggiorna = (f: () => void) => {
    f()
    setPage(1)
  }

  return (
    <section aria-label="Prenotazioni">
      <h1>Prenotazioni</h1>
      <fieldset className="filtri" aria-label="Filtri prenotazioni">
        <SelectStruttura value={struttura} onChange={(v) => aggiorna(() => setStruttura(v))} />
        <CampoData etichetta="Dal" value={dal} onChange={(v) => aggiorna(() => setDal(v))} />
        <CampoData etichetta="Al" value={al} onChange={(v) => aggiorna(() => setAl(v))} />
        <label>
          Stato
          <select value={stato} onChange={(e) => aggiorna(() => setStato(e.target.value))}>
            <option value="">Tutti</option>
            {STATI.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Canale
          <select value={canale} onChange={(e) => aggiorna(() => setCanale(e.target.value))}>
            <option value="">Tutti</option>
            {(canali.dati ?? []).map((c) => (
              <option key={c.canale} value={c.canale}>{c.canale}</option>
            ))}
          </select>
        </label>
      </fieldset>
      <TabellaDati
        caption="Prenotazioni nel periodo (check-in)"
        colonne={colonne}
        pagina={dati}
        errore={errore}
        caricamento={caricamento}
        onPage={setPage}
        chiaveRiga={(p) => p.id_prenotazione}
      />
    </section>
  )
}