import { useEffect, useRef, useState } from 'react'
import { useDati } from '../api/client'
import type { OccupazioneKpi } from '../api/tipi'
import type { FiltriGlobali } from '../filtri'
import { euro, pct } from '../format'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// Il grafico si monta solo se il box è largo (stessa soglia della container query):
// ResponsiveContainer dentro un display:none misura 0×0 e Recharts lo segnala.
function useLargo(soglia = 420) {
  const ref = useRef<HTMLDivElement>(null)
  const [largo, setLargo] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setLargo(e.contentRect.width >= soglia))
    ro.observe(el)
    return () => ro.disconnect()
  }, [soglia])
  return { ref, largo }
}

export default function Occupazione({ filtri }: { filtri: FiltriGlobali }) {
  const { ref, largo } = useLargo()
  const { dati, errore, caricamento } = useDati<OccupazioneKpi>('/api/kpi/occupazione', {
    struttura_id: filtri.struttura_id,
    dal: filtri.dal,
    al: filtri.al,
    granularita: filtri.granularita,
  })
  if (errore) return <p className="stato errore">{errore}</p>
  if (!dati) return <p className="stato">{caricamento ? 'Caricamento…' : 'Nessun dato'}</p>
  const r = dati.riepilogo
  return (
    <div className="kpi" ref={ref}>
      <div className="kpi-sintesi">
        <p className="kpi-numero">{pct(r.tasso_occupazione_pct)}</p>
        <p className="kpi-etichetta">tasso di occupazione</p>
        <p className="kpi-secondari">
          ADR {euro(r.adr_eur)} · RevPAR {euro(r.revpar_eur)}
        </p>
      </div>
      <div className="kpi-grafico">
        {largo && (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={dati.serie} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="periodo" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
            <YAxis hide domain={[0, 100]} />
            <Tooltip formatter={(v) => pct(Number(v))} labelFormatter={(l) => `Periodo: ${l}`} />
            <Area
              type="monotone"
              dataKey="tasso_occupazione_pct"
              name="Occupazione"
              stroke="#2563eb"
              fill="#dbeafe"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}