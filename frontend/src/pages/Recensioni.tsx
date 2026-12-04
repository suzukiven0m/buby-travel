import { useState } from 'react'
import { useDati } from '../api/client'
import type { Pagina, Recensione } from '../api/tipi'
import { CampoData, SelectStruttura } from '../components/Filtri'
import TabellaDati, { type Colonna } from '../components/TabellaDati'
import { DEFAULT_FILTRI } from '../filtri'
import { num } from '../format'

const colonne: Colonna<Recensione>[] = [
  { titolo: 'Data', render: (r) => r.data_recensione },
  { titolo: 'Struttura', render: (r) => r.struttura },
  { titolo: 'Piattaforma', render: (r) => r.piattaforma },
  { titolo: 'Voto /10', render: (r) => num(r.voto_10) },
  { titolo: 'Titolo', render: (r) => r.titolo ?? '—' },
]

export default function Recensioni() {
  const [struttura, setStruttura] = useState('')
  const [dal, setDal] = useState(DEFAULT_FILTRI.dal)
  const [al, setAl] = useState(DEFAULT_FILTRI.al)
  const [piattaforma, setPiattaforma] = useState('')
  const [page, setPage] = useState(1)

  const { dati, errore, caricamento } = useDati<Pagina<Recensione>>('/api/recensioni', {
    struttura_id: struttura || undefined,
    dal,
    al,
    piattaforma: piattaforma || undefined,
    page,
    page_size: 50,
  })

  const aggiorna = (f: () => void) => {
    f()
    setPage(1)
  }

  return (
    <section aria-label="Recensioni">
      <h1>Recensioni</h1>
      <fieldset className="filtri" aria-label="Filtri recensioni">
        <SelectStruttura value={struttura} onChange={(v) => aggiorna(() => setStruttura(v))} />
        <CampoData etichetta="Dal" value={dal} onChange={(v) => aggiorna(() => setDal(v))} />
        <CampoData etichetta="Al" value={al} onChange={(v) => aggiorna(() => setAl(v))} />
        <label>
          Piattaforma
          <input
            type="text"
            value={piattaforma}
            placeholder="es. booking"
            onChange={(e) => aggiorna(() => setPiattaforma(e.target.value))}
          />
        </label>
      </fieldset>
      <p className="tenue">Il DB demo non contiene recensioni: lo stato vuoto è reale, non un errore.</p>
      <TabellaDati
        caption="Recensioni nel periodo"
        colonne={colonne}
        pagina={dati}
        errore={errore}
        caricamento={caricamento}
        onPage={setPage}
        chiaveRiga={(r) => r.id_recensione}
      />
    </section>
  )
}