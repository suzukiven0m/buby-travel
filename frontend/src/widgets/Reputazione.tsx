import { useDati } from '../api/client'
import type { ReputazioneKpi } from '../api/tipi'
import type { FiltriGlobali } from '../filtri'
import { num } from '../format'

export default function Reputazione({ filtri }: { filtri: FiltriGlobali }) {
  const { dati, errore, caricamento } = useDati<ReputazioneKpi>('/api/kpi/reputazione', {
    struttura_id: filtri.struttura_id,
    dal: filtri.dal,
    al: filtri.al,
    granularita: filtri.granularita,
  })
  if (errore) return <p className="stato errore">{errore}</p>
  if (!dati) return <p className="stato">{caricamento ? 'Caricamento…' : 'Nessun dato'}</p>
  const r = dati.riepilogo
  if (r.num_recensioni === 0)
    return <p className="stato vuoto">Nessuna recensione nel periodo: il voto medio arriverà con i dati reali.</p>
  return (
    <div className="kpi">
      <div className="kpi-sintesi">
        <p className="kpi-numero">{num(r.voto_medio)}</p>
        <p className="kpi-etichetta">voto medio / 10</p>
        <p className="kpi-secondari">{r.num_recensioni} recensioni</p>
      </div>
      <div className="kpi-grafico">
        <ul className="kpi-lista">
          {dati.fasce.map((f) => (
            <li key={f.fascia}>
              <span>{f.fascia}</span> <strong>{num(f.num_recensioni)}</strong>
            </li>
          ))}
          {dati.per_piattaforma.map((p) => (
            <li key={p.piattaforma}>
              <span>{p.piattaforma}</span>{' '}
              <strong>{num(p.voto_medio)}</strong> ({p.num_recensioni})
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}