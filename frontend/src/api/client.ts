import {
  CANONICAL_STRUTTURE,
  LAGO_IDS,
  MONTAGNA_IDS,
} from "../data/properties";
import { DEMO_GUEST_REQUESTS } from "../data/corpusInsights";
import { loadSession } from "../session";
import type {
  Canale,
  DomandaKpi,
  Evento,
  GuestRequest,
  GuestRequestUpdate,
  LoginResponse,
  OccupazioneKpi,
  OccupazioneMetriche,
  OccupazionePunto,
  Pagina,
  Prenotazione,
  Recensione,
  ReputazioneKpi,
  SentimentCategoria,
  Stagionalita,
  Struttura,
} from "./types";

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? "";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let token: string | null = null;
export const SESSION_EXPIRED = "buby:session-expired";

export function setToken(value: string | null) {
  token = value;
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

function queryString(params: QueryParams): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      qs.set(key, String(value));
    }
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

function extractFastApiError(status: number, body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const err = d as { msg?: string; loc?: unknown[] };
        const field = Array.isArray(err.loc)
          ? err.loc.filter((x) => x !== "query").join(".")
          : "";
        return field ? `${field}: ${err.msg ?? "valore non valido"}` : (err.msg ?? "valore non valido");
      })
      .join("; ");
  }
  const nestedMsg = (body as { error?: { message?: string } } | null)?.error?.message;
  if (nestedMsg) return nestedMsg;
  if (status === 404) return "Risorsa non trovata (404).";
  if (status === 422) return "Parametri non validi (422).";
  return fallback || `Errore del server (${status}).`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(
      0,
      "network_error",
      "Backend non raggiungibile: verifica che uvicorn sia attivo su :8000.",
    );
  }

  const body: unknown = await res.json().catch(() => null);
  if (res.status === 401 && path !== "/api/auth/login") {
    token = null;
    if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED));
  }
  if (!res.ok) {
    const code =
      (body as { error?: { code?: string } } | null)?.error?.code ?? `http_${res.status}`;
    throw new ApiError(res.status, code, extractFastApiError(res.status, body, res.statusText));
  }
  return body as T;
}

function inferRoleFromEmail(email: string): string {
  const lower = email.toLowerCase();
  if (lower.startsWith("admin@")) return "admin";
  if (lower.startsWith("property")) return "property_manager";
  return "manager";
}

/**
 * Tenta POST /api/auth/login (quando il collega lo aggiungerà al backend).
 * Se il backend di buby-travel risponde 404/405 (non ancora implementato)
 * o il proxy Vite restituisce 5xx (backend spento), attiva una sessione demo
 * locale per poter usare subito la Control Room.
 */
export async function login(email: string, password: string): Promise<LoginResponse> {
  try {
    const result = await request<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    token = result.access_token;
    return result;
  } catch (err) {
    if (
      err instanceof ApiError &&
      (err.status === 404 || err.status === 405 || err.status >= 500)
    ) {
      const demoToken = `demo-${Date.now()}`;
      token = demoToken;
      return {
        access_token: demoToken,
        token_type: "bearer",
        role: inferRoleFromEmail(email),
        demo_mode: true,
      };
    }
    throw err;
  }
}

export async function getStrutture(area?: string): Promise<Struttura[]> {
  try {
    return await request<Struttura[]>(`/api/strutture${queryString({ area })}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      return area
        ? CANONICAL_STRUTTURE.filter((s) => s.area.toLowerCase() === area.toLowerCase())
        : CANONICAL_STRUTTURE;
    }
    throw err;
  }
}

export function getCanali(): Promise<Canale[]> {
  return request<Canale[]>("/api/canali");
}

export function getStagionalita(params: { area?: string; anno?: number } = {}): Promise<Stagionalita[]> {
  return request<Stagionalita[]>(`/api/stagionalita${queryString(params)}`);
}

export function getEventi(params: { area?: string; dal?: string; al?: string } = {}): Promise<Evento[]> {
  return request<Evento[]>(`/api/eventi${queryString(params)}`);
}

export type Granularita = "giorno" | "mese";

export function getOccupazioneKpi(params: {
  struttura_id?: string | null;
  dal?: string;
  al?: string;
  granularita?: Granularita;
}): Promise<OccupazioneKpi> {
  return request<OccupazioneKpi>(`/api/kpi/occupazione${queryString(params)}`);
}

export function getDomandaKpi(params: {
  struttura_id?: string | null;
  dal?: string;
  al?: string;
}): Promise<DomandaKpi> {
  return request<DomandaKpi>(`/api/kpi/domanda${queryString(params)}`);
}

export function getReputazioneKpi(params: {
  struttura_id?: string | null;
  dal?: string;
  al?: string;
  granularita?: Granularita;
}): Promise<ReputazioneKpi> {
  return request<ReputazioneKpi>(`/api/kpi/reputazione${queryString(params)}`);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function combineMetriche(items: OccupazioneMetriche[]): OccupazioneMetriche {
  const giorni = items.reduce((m, x) => Math.max(m, x.giorni), 0);
  const camere_disponibili = items.reduce((s, x) => s + x.camere_disponibili, 0);
  const camere_occupate = items.reduce((s, x) => s + x.camere_occupate, 0);
  const camere_fuori_servizio = items.reduce((s, x) => s + x.camere_fuori_servizio, 0);
  const ricavo_camere_eur = round2(items.reduce((s, x) => s + x.ricavo_camere_eur, 0));
  const arrivi = items.reduce((s, x) => s + x.arrivi, 0);
  const partenze = items.reduce((s, x) => s + x.partenze, 0);
  const ospiti_presenti = items.reduce((s, x) => s + x.ospiti_presenti, 0);

  return {
    giorni,
    camere_disponibili,
    camere_occupate,
    camere_fuori_servizio,
    tasso_occupazione_pct:
      camere_disponibili > 0 ? round2((100 * camere_occupate) / camere_disponibili) : null,
    ricavo_camere_eur,
    adr_eur: camere_occupate > 0 ? round2(ricavo_camere_eur / camere_occupate) : null,
    revpar_eur: camere_disponibili > 0 ? round2(ricavo_camere_eur / camere_disponibili) : null,
    arrivi,
    partenze,
    ospiti_presenti,
  };
}

function areaIdsForScope(scope: string): readonly string[] | null {
  if (scope === "area:lago") return LAGO_IDS;
  if (scope === "area:montagna") return MONTAGNA_IDS;
  return null;
}

/**
 * Aggrega le metriche per scope:
 * "" (tutte le 6), "area:lago" (S01-S03), "area:montagna" (S04-S06) o "S01".."S06".
 */
export async function getOccupazioneScope(params: {
  scope: string;
  dal: string;
  al: string;
  granularita: Granularita;
}): Promise<OccupazioneKpi> {
  const ids = areaIdsForScope(params.scope);
  if (!ids) {
    return getOccupazioneKpi({
      struttura_id: params.scope || undefined,
      dal: params.dal,
      al: params.al,
      granularita: params.granularita,
    });
  }

  const results = await Promise.all(
    ids.map((id) =>
      getOccupazioneKpi({
        struttura_id: id,
        dal: params.dal,
        al: params.al,
        granularita: params.granularita,
      }),
    ),
  );

  const riepilogo = combineMetriche(results.map((r) => r.riepilogo));
  const byPeriodo = new Map<string, OccupazioneMetriche[]>();
  for (const res of results) {
    for (const pt of res.serie) {
      const list = byPeriodo.get(pt.periodo) ?? [];
      list.push(pt);
      byPeriodo.set(pt.periodo, list);
    }
  }
  const serie: OccupazionePunto[] = Array.from(byPeriodo.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periodo, items]) => ({ periodo, ...combineMetriche(items) }));

  return { riepilogo, serie };
}

export async function getDomandaScope(params: {
  scope: string;
  dal: string;
  al: string;
}): Promise<DomandaKpi> {
  const ids = areaIdsForScope(params.scope);
  if (!ids) {
    return getDomandaKpi({
      struttura_id: params.scope || undefined,
      dal: params.dal,
      al: params.al,
    });
  }

  const results = await Promise.all(
    ids.map((id) => getDomandaKpi({ struttura_id: id, dal: params.dal, al: params.al })),
  );

  const num_prenotazioni = results.reduce((s, r) => s + r.riepilogo.num_prenotazioni, 0);
  const num_cancellate = results.reduce((s, r) => s + r.riepilogo.num_cancellate, 0);
  const notti_totali = results.reduce((s, r) => s + r.riepilogo.notti_totali, 0);
  const importo_totale_eur = round2(
    results.reduce((s, r) => s + r.riepilogo.importo_totale_eur, 0),
  );
  const validCount = num_prenotazioni - num_cancellate;
  const weightedLead = results.reduce(
    (s, r) => s + (r.riepilogo.lead_time_medio_giorni ?? 0) * r.riepilogo.num_prenotazioni,
    0,
  );

  const canaliMap = new Map<string, { num_prenotazioni: number; notti: number; importo_eur: number }>();
  const paesiMap = new Map<string, number>();
  const trattMap = new Map<string, number>();

  for (const r of results) {
    for (const c of r.mix_canale) {
      const prev = canaliMap.get(c.canale) ?? { num_prenotazioni: 0, notti: 0, importo_eur: 0 };
      canaliMap.set(c.canale, {
        num_prenotazioni: prev.num_prenotazioni + c.num_prenotazioni,
        notti: prev.notti + c.notti,
        importo_eur: round2(prev.importo_eur + c.importo_eur),
      });
    }
    for (const p of r.mix_paese) {
      paesiMap.set(p.codice_paese, (paesiMap.get(p.codice_paese) ?? 0) + p.num_prenotazioni);
    }
    for (const t of r.mix_trattamento) {
      trattMap.set(
        t.codice_trattamento,
        (trattMap.get(t.codice_trattamento) ?? 0) + t.num_prenotazioni,
      );
    }
  }

  return {
    riepilogo: {
      num_prenotazioni,
      num_cancellate,
      tasso_cancellazione_pct:
        num_prenotazioni > 0 ? round2((100 * num_cancellate) / num_prenotazioni) : null,
      notti_totali,
      notti_medie: validCount > 0 ? round2(notti_totali / validCount) : null,
      lead_time_medio_giorni: num_prenotazioni > 0 ? round2(weightedLead / num_prenotazioni) : null,
      importo_totale_eur,
      prezzo_medio_notte_eur: notti_totali > 0 ? round2(importo_totale_eur / notti_totali) : null,
    },
    mix_canale: Array.from(canaliMap.entries())
      .map(([canale, v]) => ({
        canale,
        num_prenotazioni: v.num_prenotazioni,
        notti: v.notti,
        importo_eur: v.importo_eur,
        quota_pct: num_prenotazioni > 0 ? round2((100 * v.num_prenotazioni) / num_prenotazioni) : 0,
      }))
      .sort((a, b) => b.num_prenotazioni - a.num_prenotazioni),
    mix_paese: Array.from(paesiMap.entries())
      .map(([codice_paese, count]) => ({
        codice_paese,
        num_prenotazioni: count,
        quota_pct: num_prenotazioni > 0 ? round2((100 * count) / num_prenotazioni) : 0,
      }))
      .sort((a, b) => b.num_prenotazioni - a.num_prenotazioni),
    mix_trattamento: Array.from(trattMap.entries())
      .map(([codice_trattamento, count]) => ({
        codice_trattamento,
        num_prenotazioni: count,
        quota_pct: num_prenotazioni > 0 ? round2((100 * count) / num_prenotazioni) : 0,
      }))
      .sort((a, b) => b.num_prenotazioni - a.num_prenotazioni),
  };
}

export async function getReputazioneScope(params: {
  scope: string;
  dal?: string;
  al?: string;
  granularita?: Granularita;
}): Promise<ReputazioneKpi> {
  const ids = areaIdsForScope(params.scope);
  if (!ids) {
    return getReputazioneKpi({
      struttura_id: params.scope || undefined,
      dal: params.dal,
      al: params.al,
      granularita: params.granularita,
    });
  }

  const results = await Promise.all(
    ids.map((id) =>
      getReputazioneKpi({
        struttura_id: id,
        dal: params.dal,
        al: params.al,
        granularita: params.granularita,
      }),
    ),
  );

  const num_recensioni = results.reduce((s, r) => s + r.riepilogo.num_recensioni, 0);
  const num_con_voto = results.reduce((s, r) => s + r.riepilogo.num_con_voto, 0);
  const weightedSum = results.reduce(
    (s, r) => s + (r.riepilogo.voto_medio ?? 0) * r.riepilogo.num_con_voto,
    0,
  );

  const fasceMap = new Map<string, number>();
  const piattMap = new Map<string, { num: number; sumVoto: number; nVoto: number }>();
  const perStruttura: ReputazioneKpi["per_struttura"] = [];
  const serieMap = new Map<string, { num: number; sumVoto: number; nVoto: number }>();

  for (const r of results) {
    for (const f of r.fasce) {
      fasceMap.set(f.fascia, (fasceMap.get(f.fascia) ?? 0) + f.num_recensioni);
    }
    for (const p of r.per_piattaforma) {
      const prev = piattMap.get(p.piattaforma) ?? { num: 0, sumVoto: 0, nVoto: 0 };
      // peso = recensioni CON voto (voto_medio è calcolato solo su quelle), non tutte
      const peso = p.num_con_voto ?? p.num_recensioni;
      piattMap.set(p.piattaforma, {
        num: prev.num + p.num_recensioni,
        sumVoto: prev.sumVoto + (p.voto_medio ?? 0) * peso,
        nVoto: prev.nVoto + (p.voto_medio !== null ? peso : 0),
      });
    }
    perStruttura.push(...r.per_struttura);
    for (const pt of r.serie) {
      const prev = serieMap.get(pt.periodo) ?? { num: 0, sumVoto: 0, nVoto: 0 };
      const peso = pt.num_con_voto ?? pt.num_recensioni;
      serieMap.set(pt.periodo, {
        num: prev.num + pt.num_recensioni,
        sumVoto: prev.sumVoto + (pt.voto_medio ?? 0) * peso,
        nVoto: prev.nVoto + (pt.voto_medio !== null ? peso : 0),
      });
    }
  }

  return {
    riepilogo: {
      num_recensioni,
      num_con_voto,
      voto_medio: num_con_voto > 0 ? round2(weightedSum / num_con_voto) : null,
    },
    fasce: Array.from(fasceMap.entries())
      .map(([fascia, n]) => ({ fascia, num_recensioni: n }))
      .sort((a, b) => a.fascia.localeCompare(b.fascia)),
    per_piattaforma: Array.from(piattMap.entries())
      .map(([piattaforma, v]) => ({
        piattaforma,
        num_recensioni: v.num,
        voto_medio: v.nVoto > 0 ? round2(v.sumVoto / v.nVoto) : null,
      }))
      .sort((a, b) => b.num_recensioni - a.num_recensioni),
    per_struttura: perStruttura.sort((a, b) => b.num_recensioni - a.num_recensioni),
    serie: Array.from(serieMap.entries())
      .map(([periodo, v]) => ({
        periodo,
        num_recensioni: v.num,
        voto_medio: v.nVoto > 0 ? round2(v.sumVoto / v.nVoto) : null,
      }))
      .sort((a, b) => a.periodo.localeCompare(b.periodo)),
  };
}

// Il backend limita page_size a 200 (db.py): per le pagine profonde dello scope
// area scarichiamo pagine successive finché non abbiamo le righe che servono al merge.
async function primeRighePerStruttura<T>(
  path: string,
  rest: QueryParams,
  id: string,
  needed: number,
): Promise<Pagina<T>> {
  const first = await request<Pagina<T>>(
    `${path}${queryString({ ...rest, struttura_id: id, page: 1, page_size: Math.min(200, needed) })}`,
  );
  const risultati = [...first.risultati];
  const target = Math.min(needed, first.totale);
  // pagine successive in parallelo: niente attesa sequenziale sulle pagine profonde.
  // se il backend è incoerente (totale > righe reali) il risultato può essere corto:
  // meglio restituire meno righe che ciclare all'infinito.
  const restanti = Math.ceil((target - risultati.length) / 200);
  if (restanti > 0) {
    const pagine = await Promise.all(
      Array.from({ length: restanti }, (_, k) =>
        request<Pagina<T>>(
          `${path}${queryString({ ...rest, struttura_id: id, page: k + 2, page_size: 200 })}`,
        ),
      ),
    );
    for (const p of pagine) risultati.push(...p.risultati);
  }
  return { ...first, risultati };
}

export type PrenotazioniQuery = {
  scope?: string;
  dal?: string;
  al?: string;
  stato?: string;
  canale?: string;
  tipologia?: string;
  page?: number;
  page_size?: number;
};

export async function listPrenotazioni(params: PrenotazioniQuery): Promise<Pagina<Prenotazione>> {
  const { scope = "", ...rest } = params;
  const ids = areaIdsForScope(scope);
  if (!ids) {
    return request<Pagina<Prenotazione>>(
      `/api/prenotazioni${queryString({ ...rest, struttura_id: scope || undefined })}`,
    );
  }

  const page = rest.page ?? 1;
  const pageSize = rest.page_size ?? 50;
  const needed = page * pageSize;
  const pages = await Promise.all(
    ids.map((id) => primeRighePerStruttura<Prenotazione>("/api/prenotazioni", rest, id, needed)),
  );

  const totale = pages.reduce((s, p) => s + p.totale, 0);
  const merged = pages
    .flatMap((p) => p.risultati)
    .sort((a, b) => {
      const cmp = b.check_in.localeCompare(a.check_in);
      return cmp !== 0 ? cmp : a.id_prenotazione.localeCompare(b.id_prenotazione);
    });
  const start = (page - 1) * pageSize;
  return {
    totale,
    page,
    page_size: pageSize,
    risultati: merged.slice(start, start + pageSize),
  };
}

export async function listRecensioni(params: {
  scope?: string;
  dal?: string;
  al?: string;
  piattaforma?: string;
  voto_min?: number;
  voto_max?: number;
  page?: number;
  page_size?: number;
}): Promise<Pagina<Recensione>> {
  const { scope = "", ...rest } = params;
  const ids = areaIdsForScope(scope);
  if (!ids) {
    return request<Pagina<Recensione>>(
      `/api/recensioni${queryString({ ...rest, struttura_id: scope || undefined })}`,
    );
  }

  const page = rest.page ?? 1;
  const pageSize = rest.page_size ?? 50;
  const pages = await Promise.all(
    ids.map((id) =>
      primeRighePerStruttura<Recensione>("/api/recensioni", rest, id, page * pageSize),
    ),
  );
  const totale = pages.reduce((s, p) => s + p.totale, 0);
  const merged = pages
    .flatMap((p) => p.risultati)
    .sort((a, b) => b.data_recensione.localeCompare(a.data_recensione));
  const start = (page - 1) * pageSize;
  return {
    totale,
    page,
    page_size: pageSize,
    risultati: merged.slice(start, start + pageSize),
  };
}

export async function getSentimentCategorie(params: { scope?: string } = {}): Promise<SentimentCategoria[]> {
  const ids = areaIdsForScope(params.scope ?? "");
  const rows = await request<SentimentCategoria[]>(
    `/api/recensioni/sentiment-categorie${queryString({ struttura_id: ids ? undefined : params.scope || undefined })}`,
  );
  return ids ? rows.filter((r) => ids.includes(r.id_struttura)) : rows;
}

// --- Smart Inbox HITL (in attesa che il collega esponga /api/guest-requests) ---
let demoInboxStore: GuestRequest[] = DEMO_GUEST_REQUESTS.map((r) => ({ ...r }));

export interface GuestRequestsResponse {
  data: GuestRequest[];
  totale: number;
  isDemoFallback: boolean;
}

export async function listGuestRequests(params: {
  scope?: string;
  status?: "new" | "draft" | "sent";
}): Promise<GuestRequestsResponse> {
  const ids = params.scope ? areaIdsForScope(params.scope) : null;
  try {
    const res = await request<Pagina<GuestRequest> | { data: GuestRequest[]; meta?: { total: number } }>(
      `/api/guest-requests${queryString({
        struttura_id: ids ? undefined : params.scope || undefined,
        status: params.status,
      })}`,
    );
    const items = "risultati" in res ? res.risultati : res.data;
    const filtered = ids ? items.filter((r) => ids.includes(r.id_struttura)) : items;
    return { data: filtered, totale: filtered.length, isDemoFallback: false };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 0)) {
      const filtered = demoInboxStore.filter((r) => {
        if (params.status && r.status !== params.status) return false;
        if (ids && !ids.includes(r.id_struttura)) return false;
        if (!ids && params.scope && r.id_struttura !== params.scope) return false;
        return true;
      });
      return { data: filtered, totale: filtered.length, isDemoFallback: true };
    }
    throw err;
  }
}

export async function patchGuestRequest(
  id: number,
  update: GuestRequestUpdate,
): Promise<{ item: GuestRequest; isDemoFallback: boolean }> {
  try {
    const item = await request<GuestRequest>(`/api/guest-requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify(update),
    });
    return { item, isDemoFallback: false };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405 || err.status === 0)) {
      // anche in demo il ruolo è rispettato: property_manager non può inviare/modificare
      if (loadSession()?.role === "property_manager") {
        throw new ApiError(403, "forbidden", "Ruolo property_manager: invio e modifica disabilitati (demo).");
      }
      const idx = demoInboxStore.findIndex((x) => x.id === id);
      if (idx === -1) throw new ApiError(404, "not_found", "Richiesta demo non trovata.");
      demoInboxStore[idx] = { ...demoInboxStore[idx], ...update };
      return { item: { ...demoInboxStore[idx] }, isDemoFallback: true };
    }
    throw err;
  }
}
