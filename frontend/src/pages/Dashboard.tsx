import { useEffect, useState } from 'react'
import Griglia from '../dashboard/Griglia'
import ModificaLayout from '../dashboard/ModificaLayout'
import {
  aggiungi,
  caricaLayout,
  layoutDefault,
  muovi,
  presetTaglia,
  rimuovi,
  salvaLayout,
  type Cella,
  type Taglia,
} from '../dashboard/layout'
import { DEFAULT_FILTRI, type FiltriGlobali } from '../filtri'
import Filtri from '../components/Filtri'
import { REGISTRO, descrittore } from '../widgets/registry'

export default function Dashboard() {
  const [celle, setCelle] = useState<Cella[]>(() => caricaLayout(REGISTRO))
  const [edit, setEdit] = useState(false)
  const [annuncio, setAnnuncio] = useState('')
  const [filtri, setFiltri] = useState<FiltriGlobali>(DEFAULT_FILTRI)

  useEffect(() => salvaLayout(celle), [celle])

  const titolo = (id: string) => descrittore(id)?.titolo ?? id

  const muoviWidget = (id: string, dx: number, dy: number) => {
    const nuove = muovi(celle, id, dx, dy)
    const c = nuove.find((v) => v.i === id)!
    setCelle(nuove)
    setAnnuncio(`${titolo(id)} spostata in riga ${c.y + 1}, colonna ${c.x + 1}`)
  }

  const tagliaWidget = (id: string, t: Taglia) => {
    setCelle(presetTaglia(celle, id, t, REGISTRO))
    setAnnuncio(`${titolo(id)}: taglia ${t}`)
  }

  return (
    <section aria-label="Dashboard">
      <ModificaLayout
        edit={edit}
        onToggle={() => setEdit(!edit)}
        disponibili={REGISTRO.filter((w) => !celle.some((c) => c.i === w.id))}
        onAggiungi={(id) => {
          const v = REGISTRO.find((w) => w.id === id)!
          setCelle(aggiungi(celle, v))
          setAnnuncio(`${v.titolo} aggiunta alla dashboard`)
        }}
        onReset={() => {
          setCelle(layoutDefault(REGISTRO))
          setAnnuncio('Layout ripristinato')
        }}
      />
      <Filtri filtri={filtri} onChange={setFiltri} />
      <Griglia
        celle={celle}
        edit={edit}
        filtri={filtri}
        onLayout={setCelle}
        onRimuovi={(id) => {
          setCelle(rimuovi(celle, id))
          setAnnuncio(`${titolo(id)} rimossa dalla dashboard`)
        }}
        onMuovi={muoviWidget}
        onTaglia={tagliaWidget}
      />
      {edit && (
        <p className="tenue">
          Trascina dall'handle ⠿ o usa le frecce; ridimensiona dall'angolo o con S/M/L.
        </p>
      )}
      <div aria-live="polite" className="sr-only">{annuncio}</div>
    </section>
  )
}