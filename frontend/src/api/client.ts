import { useEffect, useState } from 'react'

/** Errore API con status HTTP e messaggio leggibile (404/422/500 gestiti qui). */
export class ErroreApi extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ErroreApi'
  }
}

export type Parametri = Record<string, string | number | undefined | null>

function querystring(params: Parametri): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

function messaggioErrore(status: number, corpo: unknown): string {
  // FastAPI: {"detail": "..."} oppure {"detail": [{msg, loc, ...}]} per il 422
  const detail = (corpo as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const err = d as { msg?: string; loc?: unknown[] }
        const campo = Array.isArray(err.loc) ? err.loc.filter((x) => x !== 'query').join('.') : ''
        return campo ? `${campo}: ${err.msg ?? 'valore non valido'}` : (err.msg ?? 'valore non valido')
      })
      .join('; ')
  }
  if (status === 404) return 'Risorsa non trovata (404).'
  if (status === 422) return 'Parametri non validi (422).'
  return `Errore del server (${status}).`
}

/** GET tipizzata verso /api (proxy Vite → backend :8000). */
export async function get<T>(path: string, params: Parametri = {}, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${path}${querystring(params)}`, { signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ErroreApi(0, 'Backend non raggiungibile: avvia uvicorn su porta 8000.')
  }
  const corpo: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new ErroreApi(res.status, messaggioErrore(res.status, corpo))
  return corpo as T
}

export interface StatoDati<T> {
  dati: T | null
  errore: string | null
  caricamento: boolean
}

/**
 * Carica un endpoint con i parametri dati; ogni widget ricarica in modo
 * indipendente. `path = null` → nessuna chiamata (widget segnaposto).
 * I dati precedenti restano visibili durante il ricaricamento.
 */
export function useDati<T>(path: string | null, params: Parametri = {}): StatoDati<T> {
  const [stato, setStato] = useState<StatoDati<T>>({ dati: null, errore: null, caricamento: path !== null })
  const paramsJson = JSON.stringify(params)

  useEffect(() => {
    if (path === null) {
      setStato({ dati: null, errore: null, caricamento: false })
      return
    }
    const controller = new AbortController()
    setStato((s) => ({ ...s, caricamento: true, errore: null }))
    get<T>(path, JSON.parse(paramsJson) as Parametri, controller.signal)
      .then((dati) => setStato({ dati, errore: null, caricamento: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setStato({ dati: null, errore: e instanceof Error ? e.message : 'Errore sconosciuto.', caricamento: false })
      })
    return () => controller.abort()
  }, [path, paramsJson])

  return stato
}
