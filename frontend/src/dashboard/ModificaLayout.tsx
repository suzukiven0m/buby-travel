import type { DescrittoreWidget } from '../widgets/registry'

interface Props {
  edit: boolean
  onToggle: () => void
  disponibili: DescrittoreWidget[]
  onAggiungi: (id: string) => void
  onReset: () => void
}

// Barra della dashboard: toggle edit mode + pannello aggiungi/ripristina.
export default function ModificaLayout({ edit, onToggle, disponibili, onAggiungi, onReset }: Props) {
  return (
    <div className="dashboard-bar">
      <h1>Dashboard</h1>
      <div className="bar-azioni">
        {edit && (
          <button type="button" onClick={onReset}>Ripristina default</button>
        )}
        <button type="button" className={edit ? '' : 'primario'} onClick={onToggle} aria-pressed={edit}>
          {edit ? 'Fine modifica' : 'Modifica layout'}
        </button>
      </div>
      {edit && (
        <fieldset className="pannello-aggiungi" aria-label="Aggiungi widget">
          <span className="tenue">Aggiungi widget:</span>
          {disponibili.length === 0 && <span className="tenue">tutti i widget sono in dashboard</span>}
          {disponibili.map((w) => (
            <button type="button" key={w.id} onClick={() => onAggiungi(w.id)}>
              + {w.titolo}
              {w.stato === 'in_arrivo' && <span className="badge-arrivo">in arrivo</span>}
            </button>
          ))}
        </fieldset>
      )}
    </div>
  )
}