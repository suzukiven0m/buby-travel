import { useEffect, useState } from 'react'
import GridLayout, { WidthProvider, type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import type { FiltriGlobali } from '../filtri'
import { REGISTRO, descrittore } from '../widgets/registry'
import CardKpi from './CardKpi'
import { COLONNE, ordinaVisuale, type Cella, type Taglia } from './layout'

const GrigliaRgl = WidthProvider(GridLayout)

function useMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const ascolta = (e: MediaQueryListEvent) => setMobile(e.matches)
    mq.addEventListener('change', ascolta)
    return () => mq.removeEventListener('change', ascolta)
  }, [])
  return mobile
}

interface Props {
  celle: Cella[]
  edit: boolean
  filtri: FiltriGlobali
  onLayout: (celle: Cella[]) => void
  onRimuovi: (id: string) => void
  onMuovi: (id: string, dx: number, dy: number) => void
  onTaglia: (id: string, t: Taglia) => void
}

export default function Griglia({ celle, edit, filtri, onLayout, onRimuovi, onMuovi, onTaglia }: Props) {
  const mobile = useMobile()
  // Ordine DOM = ordine visivo: RGL posiziona con transform, non riordina i figli.
  const ordinate = ordinaVisuale(celle)

  const cards = ordinate.map((c) => {
    const d = descrittore(c.i)!
    const Widget = d.componente
    return (
      <CardKpi
        key={c.i}
        descrittore={d}
        edit={edit && !mobile}
        onRimuovi={() => onRimuovi(c.i)}
        onMuovi={(dx, dy) => onMuovi(c.i, dx, dy)}
        onTaglia={(t) => onTaglia(c.i, t)}
      >
        <Widget filtri={filtri} />
      </CardKpi>
    )
  })

  // Sotto 768px: stack verticale in sola lettura, niente griglia.
  if (mobile) return <div className="stack">{cards}</div>

  const layout: Layout[] = celle.map((c) => {
    const d = REGISTRO.find((w) => w.id === c.i)!
    return {
      ...c,
      minW: d.minSize.w,
      minH: d.minSize.h,
      maxW: d.maxSize?.w ?? COLONNE,
      maxH: d.maxSize?.h ?? 12,
    }
  })

  return (
    <GrigliaRgl
      className="griglia"
      layout={layout}
      cols={COLONNE}
      rowHeight={80}
      margin={[12, 12]}
      isDraggable={edit}
      isResizable={edit}
      draggableHandle=".drag-handle"
      onLayoutChange={(l: Layout[]) => onLayout(l.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })))}
    >
      {cards}
    </GrigliaRgl>
  )
}