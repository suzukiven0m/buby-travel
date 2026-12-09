// Formattatori it-IT condivisi dai widget.
const numeri = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 })
const valuta = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })

export const num = (v: number | null | undefined) => (v == null ? '—' : numeri.format(v))
export const euro = (v: number | null | undefined) => (v == null ? '—' : valuta.format(v))
export const pct = (v: number | null | undefined) => (v == null ? '—' : `${numeri.format(v)}%`)