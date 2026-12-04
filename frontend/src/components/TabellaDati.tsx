import type { ReactNode } from 'react'
import type { Pagina } from '../api/tipi'

export interface Colonna<T> {
  titolo: string
  render: (r: T) => ReactNode
}

interface Props<T> {
  caption: string
  colonne: Colonna<T>[]
  pagina?: Pagina<T> | null
  errore: string | null
  caricamento: boolean
  onPage: (page: number) => void
  chiaveRiga: (r: T) => string
}

// Tabella semantica paginata: caption, wrapper scorribile da tastiera,
// stato vuoto/errore espliciti.
export default function TabellaDati<T>({ caption, colonne, pagina, errore, caricamento, onPage, chiaveRiga }: Props<T>) {
  if (errore) return <p className="stato errore">{errore}</p>
  if (!pagina) return <p className="stato">{caricamento ? 'Caricamento…' : 'Nessun dato'}</p>

  const righe = pagina.risultati
  const pagine = Math.max(1, Math.ceil(pagina.totale / pagina.page_size))
  return (
    <div className="tabella">
      <section className="tabella-wrapper" aria-label={caption} tabIndex={0}>
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              {colonne.map((c) => (
                <th key={c.titolo} scope="col">{c.titolo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {righe.length === 0 && (
              <tr>
                <td colSpan={colonne.length} className="stato vuoto">
                  Nessun risultato nel periodo selezionato.
                </td>
              </tr>
            )}
            {righe.map((r) => (
              <tr key={chiaveRiga(r)}>
                {colonne.map((c) => (
                  <td key={c.titolo}>{c.render(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <nav className="paginazione" aria-label="Paginazione">
        <button type="button" disabled={pagina.page <= 1} onClick={() => onPage(pagina.page - 1)}>
          ← Precedente
        </button>
        <span className="tenue">
          Pagina {pagina.page} di {pagine} · {pagina.totale} risultati
        </span>
        <button type="button" disabled={pagina.page >= pagine} onClick={() => onPage(pagina.page + 1)}>
          Successiva →
        </button>
      </nav>
    </div>
  )
}