import { useDati } from '../api/client'
import type { DomandaKpi } from '../api/tipi'
import type { FiltriGlobali } from '../filtri'
import { num, pct } from '../format'

export default function Domanda({ filtri }: { filtri: FiltriGlobali }) {
  const { dati, errore, caricamento } = useDati<DomandaKpi>('/api/kpi/domanda', {
    struttura_id: filtri.struttura_id,
    dal: filtri.dal,
    al: filtri.al,
  })
  if (errore) return <p className="stato errore">{errore}</p>
  if (!dati) return <p className="stato">{caricamento ? 'Caricamento…' : 'Nessun dato'}</p>
  const r = dati.riepilogo
  return (
    <div className="kpi">
      <div className="kpi-sintesi">
        <p className="kpi-numero">{num(r.num_prenotazioni)}</p>
        <p className="kpi-etichetta">prenotazioni</p>
        <p className="kpi-secondari">
          cancellate {pct(r.tasso_cancellazione_pct)} · lead time {num(r.lead_time_medio_giorni)} gg
        </p>
      </div>
      <div className="kpi-grafico">
        <ul className="kpi-lista barre">
          {dati.mix_canale.map((m) => (
            <li key={m.canale}>
              <span>{m.canale}</span>
              <span className="barra" aria-hidden="true">
                <span style={{ width: `${m.quota_pct}%` }} />
              </span>
              <strong>{pct(m.quota_pct)}</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}