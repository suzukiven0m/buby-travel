import { useDati } from '../api/client'
import type { Struttura } from '../api/tipi'
import type { FiltriGlobali } from '../filtri'

// Select struttura riusato da dashboard e pagine di ricerca.
export function SelectStruttura({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { dati } = useDati<Struttura[]>('/api/strutture')
  return (
    <label>
      Struttura
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Tutte</option>
        {(dati ?? []).map((s) => (
          <option key={s.id_struttura} value={s.id_struttura}>
            {s.nome}
          </option>
        ))}
      </select>
    </label>
  )
}

export function CampoData({ etichetta, value, onChange }: { etichetta: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      {etichetta}
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

// Filtri globali della dashboard: propagati ai widget che li accettano.
export default function Filtri({ filtri, onChange }: { filtri: FiltriGlobali; onChange: (f: FiltriGlobali) => void }) {
  return (
    <fieldset className="filtri" aria-label="Filtri dashboard">
      <SelectStruttura
        value={filtri.struttura_id ?? ''}
        onChange={(v) => onChange({ ...filtri, struttura_id: v || undefined })}
      />
      <CampoData etichetta="Dal" value={filtri.dal} onChange={(v) => onChange({ ...filtri, dal: v })} />
      <CampoData etichetta="Al" value={filtri.al} onChange={(v) => onChange({ ...filtri, al: v })} />
      <label>
        Granularità
        <select
          value={filtri.granularita}
          onChange={(e) => onChange({ ...filtri, granularita: e.target.value as FiltriGlobali['granularita'] })}
        >
          <option value="giorno">Giorno</option>
          <option value="mese">Mese</option>
        </select>
      </label>
    </fieldset>
  )
}