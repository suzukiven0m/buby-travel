// Funzioni pure sul layout della griglia: default, validazione, mosse tastiera, preset.
// Il catalogo entra come parametro: niente import di componenti, tutto testabile.

export const COLONNE = 12
export const CHIAVE_STORAGE = 'buby.layout.v1'

export interface Cella {
  i: string
  x: number
  y: number
  w: number
  h: number
}

export interface Dimensioni {
  w: number
  h: number
}

export interface VincoliWidget {
  id: string
  defaultSize: Dimensioni
  minSize: Dimensioni
  maxSize?: Dimensioni
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

/** Impacchetta i widget in righe da 12 colonne, nell'ordine del catalogo. */
export function layoutDefault(catalogo: VincoliWidget[]): Cella[] {
  const celle: Cella[] = []
  let x = 0
  let y = 0
  let altezzaRiga = 0
  for (const w of catalogo) {
    const larghezza = clamp(w.defaultSize.w, 1, COLONNE)
    if (x + larghezza > COLONNE) {
      x = 0
      y += altezzaRiga
      altezzaRiga = 0
    }
    celle.push({ i: w.id, x, y, w: larghezza, h: Math.max(1, w.defaultSize.h) })
    x += larghezza
    altezzaRiga = Math.max(altezzaRiga, w.defaultSize.h)
  }
  return celle
}

/**
 * Valida il JSON letto da localStorage: id sconosciuti scartati, duplicati
 * (tenuto il primo), valori fuori range clampati. Le sovrapposizioni residue
 * le risolve la compaction verticale di react-grid-layout.
 * Ritorna null se il dato non è un array utilizzabile → chi chiama usa il default.
 */
export function validaLayout(raw: unknown, catalogo: VincoliWidget[]): Cella[] | null {
  if (!Array.isArray(raw)) return null
  const vincoli = new Map(catalogo.map((w) => [w.id, w]))
  const visti = new Set<string>()
  const celle: Cella[] = []
  for (const voce of raw) {
    if (typeof voce !== 'object' || voce === null) continue
    const { i, x, y, w, h } = voce as Record<string, unknown>
    if (typeof i !== 'string' || visti.has(i) || !vincoli.has(i)) continue
    if (![x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) continue
    const v = vincoli.get(i)!
    const maxW = Math.min(v.maxSize?.w ?? COLONNE, COLONNE)
    const maxH = v.maxSize?.h ?? 12
    const cw = clamp(Math.round(w as number), Math.max(1, v.minSize.w), maxW)
    const ch = clamp(Math.round(h as number), Math.max(1, v.minSize.h), maxH)
    celle.push({
      i,
      x: clamp(Math.round(x as number), 0, COLONNE - cw),
      y: Math.max(0, Math.round(y as number)),
      w: cw,
      h: ch,
    })
    visti.add(i)
  }
  return celle
}

/** Ordine visivo (riga, colonna): i children React vanno renderizzati così. */
export function ordinaVisuale(celle: Cella[]): Cella[] {
  return [...celle].sort((a, b) => a.y - b.y || a.x - b.x || a.i.localeCompare(b.i))
}

/** Sposta di 1 cella; clamp ai bordi. Le collisioni le compatta RGL. */
export function muovi(celle: Cella[], id: string, dx: number, dy: number): Cella[] {
  return celle.map((c) =>
    c.i === id
      ? { ...c, x: clamp(c.x + dx, 0, COLONNE - c.w), y: Math.max(0, c.y + dy) }
      : c,
  )
}

export type Taglia = 'S' | 'M' | 'L'

/** Preset accessibile al resize da tastiera: S=min, M=default, L=max. */
export function presetTaglia(
  celle: Cella[],
  id: string,
  taglia: Taglia,
  catalogo: VincoliWidget[],
): Cella[] {
  const v = catalogo.find((w) => w.id === id)
  if (!v) return celle
  const dim =
    taglia === 'S'
      ? v.minSize
      : taglia === 'M'
        ? v.defaultSize
        : (v.maxSize ?? { w: v.defaultSize.w * 2, h: v.defaultSize.h * 2 })
  return celle.map((c) => {
    if (c.i !== id) return c
    const w = clamp(dim.w, Math.max(1, v.minSize.w), COLONNE)
    const h = Math.max(1, dim.h)
    return { ...c, w, h, x: clamp(c.x, 0, COLONNE - w) }
  })
}

/** Aggiunge un widget dal catalogo in fondo alla griglia. */
export function aggiungi(celle: Cella[], v: VincoliWidget): Cella[] {
  if (celle.some((c) => c.i === v.id)) return celle
  const fondo = celle.reduce((max, c) => Math.max(max, c.y + c.h), 0)
  return [
    ...celle,
    {
      i: v.id,
      x: 0,
      y: fondo,
      w: clamp(v.defaultSize.w, 1, COLONNE),
      h: Math.max(1, v.defaultSize.h),
    },
  ]
}

export function rimuovi(celle: Cella[], id: string): Cella[] {
  return celle.filter((c) => c.i !== id)
}

export function caricaLayout(catalogo: VincoliWidget[]): Cella[] {
  try {
    const testo = localStorage.getItem(CHIAVE_STORAGE)
    if (testo !== null) {
      const validato = validaLayout(JSON.parse(testo), catalogo)
      if (validato !== null) return validato
    }
  } catch {
    // JSON corrotto o storage non disponibile → default
  }
  return layoutDefault(catalogo)
}

export function salvaLayout(celle: Cella[]): void {
  try {
    localStorage.setItem(CHIAVE_STORAGE, JSON.stringify(celle))
  } catch {
    // storage pieno o bloccato: il layout resta in memoria per la sessione
  }
}