import type { HTMLAttributes, ReactNode } from 'react'
import type { DescrittoreWidget } from '../widgets/registry'
import type { Taglia } from './layout'

interface Props extends HTMLAttributes<HTMLElement> {
  descrittore: DescrittoreWidget
  edit: boolean
  onRimuovi: () => void
  onMuovi: (dx: number, dy: number) => void
  onTaglia: (t: Taglia) => void
  children: ReactNode
}

// Card KPI: header con drag handle decorativo, corpo size-aware, controlli
// tastiera visibili solo in edit mode (unico percorso accessibile al movimento).
// className/style/handler extra arrivano da react-grid-layout e vanno inoltrati
// al nodo radice, altrimenti la griglia non posiziona la card.
export default function CardKpi({ descrittore, edit, onRimuovi, onMuovi, onTaglia, children, className, style, ...rest }: Props) {
  const titolo = descrittore.titolo
  return (
    <article className={`card ${className ?? ''}`} style={style} {...rest} aria-label={titolo}>
      <header className="card-header">
        {edit && (
          <span className="drag-handle" aria-hidden="true" title="Trascina per spostare">
            ⠿
          </span>
        )}
        <h2>{titolo}</h2>
        {edit && (
          <button type="button" className="rimuovi" onClick={onRimuovi} aria-label={`Rimuovi ${titolo}`}>
            ✕
          </button>
        )}
      </header>
      <div className="card-corpo">{children}</div>
      {edit && (
        <footer className="card-controlli">
          <button type="button" onClick={() => onMuovi(0, -1)} aria-label={`Sposta ${titolo} in alto`}>↑</button>
          <button type="button" onClick={() => onMuovi(0, 1)} aria-label={`Sposta ${titolo} in basso`}>↓</button>
          <button type="button" onClick={() => onMuovi(-1, 0)} aria-label={`Sposta ${titolo} a sinistra`}>←</button>
          <button type="button" onClick={() => onMuovi(1, 0)} aria-label={`Sposta ${titolo} a destra`}>→</button>
          <span className="separatore" aria-hidden="true" />
          {(['S', 'M', 'L'] as const).map((t) => (
            <button type="button" key={t} onClick={() => onTaglia(t)} aria-label={`Taglia ${t} per ${titolo}`}>
              {t}
            </button>
          ))}
        </footer>
      )}
    </article>
  )
}