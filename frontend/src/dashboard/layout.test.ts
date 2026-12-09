import { describe, expect, it } from 'vitest'
import {
  aggiungi,
  COLONNE,
  layoutDefault,
  muovi,
  ordinaVisuale,
  presetTaglia,
  rimuovi,
  validaLayout,
  type Cella,
  type VincoliWidget,
} from './layout'

const catalogo: VincoliWidget[] = [
  { id: 'occupazione', defaultSize: { w: 6, h: 4 }, minSize: { w: 3, h: 2 }, maxSize: { w: 12, h: 8 } },
  { id: 'reputazione', defaultSize: { w: 3, h: 4 }, minSize: { w: 3, h: 2 }, maxSize: { w: 6, h: 6 } },
  { id: 'domanda', defaultSize: { w: 3, h: 4 }, minSize: { w: 3, h: 2 }, maxSize: { w: 6, h: 6 } },
]

const sovrapposte = (a: Cella, b: Cella) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('layoutDefault', () => {
  it('impacchetta tutti i widget senza sovrapposizioni', () => {
    const celle = layoutDefault(catalogo)
    expect(celle.map((c) => c.i)).toEqual(['occupazione', 'reputazione', 'domanda'])
    for (let i = 0; i < celle.length; i++)
      for (let j = i + 1; j < celle.length; j++)
        expect(sovrapposte(celle[i], celle[j])).toBe(false)
  })

  it('va a capo quando la riga è piena', () => {
    const largo: VincoliWidget[] = [
      { id: 'a', defaultSize: { w: 8, h: 2 }, minSize: { w: 1, h: 1 } },
      { id: 'b', defaultSize: { w: 8, h: 3 }, minSize: { w: 1, h: 1 } },
    ]
    const celle = layoutDefault(largo)
    expect(celle[1]).toMatchObject({ x: 0, y: 2 })
  })
})

describe('validaLayout', () => {
  it('scarta id sconosciuti e tiene il primo dei duplicati', () => {
    const raw = [
      { i: 'occupazione', x: 0, y: 0, w: 6, h: 4 },
      { i: 'fantasma', x: 0, y: 0, w: 4, h: 4 },
      { i: 'occupazione', x: 6, y: 0, w: 6, h: 4 },
    ]
    const celle = validaLayout(raw, catalogo)!
    expect(celle).toHaveLength(1)
    expect(celle[0]).toMatchObject({ i: 'occupazione', x: 0, w: 6 })
  })

  it('clampa dimensioni e coordinate fuori range', () => {
    const raw = [{ i: 'reputazione', x: 99, y: -5, w: 50, h: 0 }]
    const [c] = validaLayout(raw, catalogo)!
    expect(c.w).toBe(6) // max del widget
    expect(c.h).toBe(2) // min del widget
    expect(c.x).toBe(COLONNE - 6)
    expect(c.y).toBe(0)
  })

  it('clampa al minimo del widget', () => {
    const raw = [{ i: 'occupazione', x: 0, y: 0, w: 1, h: 1 }]
    const [c] = validaLayout(raw, catalogo)!
    expect(c.w).toBe(3)
    expect(c.h).toBe(2)
  })

  it('scarta voci non numeriche o malformate', () => {
    const raw = [null, 'x', { i: 'occupazione' }, { i: 'domanda', x: 0, y: 0, w: '3', h: 4 }]
    expect(validaLayout(raw, catalogo)).toEqual([])
  })

  it('ritorna null per dati non-array (→ default)', () => {
    expect(validaLayout({ i: 'occupazione' }, catalogo)).toBeNull()
    expect(validaLayout(null, catalogo)).toBeNull()
    expect(validaLayout('rotto', catalogo)).toBeNull()
  })

  it('accetta un array vuoto (utente ha rimosso tutto)', () => {
    expect(validaLayout([], catalogo)).toEqual([])
  })
})

describe('ordinaVisuale', () => {
  it('ordina per riga poi colonna', () => {
    const celle: Cella[] = [
      { i: 'c', x: 6, y: 0, w: 3, h: 2 },
      { i: 'a', x: 0, y: 4, w: 3, h: 2 },
      { i: 'b', x: 0, y: 0, w: 3, h: 2 },
    ]
    expect(ordinaVisuale(celle).map((c) => c.i)).toEqual(['b', 'c', 'a'])
  })
})

describe('muovi', () => {
  const base: Cella[] = [{ i: 'occupazione', x: 0, y: 0, w: 6, h: 4 }]

  it('sposta di una cella', () => {
    expect(muovi(base, 'occupazione', 1, 1)[0]).toMatchObject({ x: 1, y: 1 })
  })

  it('non esce dai bordi', () => {
    expect(muovi(base, 'occupazione', -1, -1)[0]).toMatchObject({ x: 0, y: 0 })
    const destra = muovi(base, 'occupazione', 99, 0)[0]
    expect(destra.x).toBe(COLONNE - 6)
  })

  it('non tocca gli altri widget', () => {
    const due: Cella[] = [...base, { i: 'domanda', x: 6, y: 0, w: 3, h: 4 }]
    expect(muovi(due, 'occupazione', 1, 0)[1]).toEqual(due[1])
  })
})

describe('presetTaglia', () => {
  const base: Cella[] = [{ i: 'occupazione', x: 6, y: 0, w: 6, h: 4 }]

  it('S → min, M → default, L → max', () => {
    expect(presetTaglia(base, 'occupazione', 'S', catalogo)[0]).toMatchObject({ w: 3, h: 2 })
    expect(presetTaglia(base, 'occupazione', 'M', catalogo)[0]).toMatchObject({ w: 6, h: 4 })
    expect(presetTaglia(base, 'occupazione', 'L', catalogo)[0]).toMatchObject({ w: 12, h: 8 })
  })

  it('L riallinea x quando il box occupa tutta la riga', () => {
    expect(presetTaglia(base, 'occupazione', 'L', catalogo)[0].x).toBe(0)
  })

  it('id sconosciuto → layout invariato', () => {
    expect(presetTaglia(base, 'fantasma', 'S', catalogo)).toEqual(base)
  })
})

describe('aggiungi / rimuovi', () => {
  it('aggiunge in fondo e non duplica', () => {
    const base = layoutDefault(catalogo.slice(0, 1))
    const conNuovo = aggiungi(base, catalogo[1])
    expect(conNuovo[1]).toMatchObject({ i: 'reputazione', x: 0, y: 4 })
    expect(aggiungi(conNuovo, catalogo[1])).toHaveLength(2)
  })

  it('rimuove solo il widget indicato', () => {
    const celle = layoutDefault(catalogo)
    expect(rimuovi(celle, 'reputazione').map((c) => c.i)).toEqual(['occupazione', 'domanda'])
  })
})