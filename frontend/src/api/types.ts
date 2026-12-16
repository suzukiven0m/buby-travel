// Tipi allineati a backend/app/schemas.py (contratto dati Buby Travel)
// Date = stringhe ISO AAAA-MM-GG, Decimal = number.

export interface Pagina<T> {
  totale: number;
  page: number;
  page_size: number;
  risultati: T[];
}

export interface Struttura {
  id_struttura: string;
  nome: string;
  comune: string;
  provincia: string;
  area: string;
  tipo_struttura: string;
  stelle: number | null;
  unita_totali: number;
  servizi?: string | null;
  fonte?: string;
  dq_flags?: string | null;
}

export interface Canale {
  canale: string;
  tipo: string;
  commissione_pct: number;
  note?: string | null;
}

export interface Stagionalita {
  id_stagionalita: string;
  area: string;
  stagione: string;
  periodo: string | null;
  data_inizio: string;
  data_fine: string;
  dq_flags: string | null;
}

export interface Evento {
  evento: string;
  data_inizio: string;
  area: string;
  data_fine: string;
  note: string | null;
}

export interface Prenotazione {
  id_prenotazione: string;
  id_prenotazione_origine?: string;
  fonte?: string;
  id_struttura: string;
  tipologia: string;
  data_prenotazione: string;
  check_in: string;
  check_out: string;
  notti: number;
  lead_time_giorni: number;
  adulti?: number;
  bambini?: number;
  neonati?: number;
  totale_ospiti: number;
  codice_trattamento: string;
  canale: string;
  codice_promo: string | null;
  importo_totale_eur: number;
  prezzo_medio_notte_eur: number;
  stato: string;
  cancellata: boolean;
  data_cancellazione: string | null;
  codice_paese: string;
  codice_cliente: string;
  note?: string | null;
  dq_flags?: string | null;
}

export interface Recensione {
  id_recensione: string;
  id_prenotazione: string;
  data_recensione: string;
  giorni_dopo_check_out: number;
  voto_10: number | null;
  voto_originale: string | null;
  piattaforma: string;
  titolo: string | null;
  testo: string | null;
  id_struttura: string;
  struttura: string;
  tipologia: string;
  check_in: string;
  check_out: string;
  canale: string;
  // sentiment analysis (null se la recensione non ha testo o l'analisi è saltata)
  sentiment: string | null;
  sentiment_confidenza: number | null;
  sentiment_metodo: string | null;
  sentiment_frasi: string | null;
  sentiment_testo_intero: string | null;
  sentiment_concordano: boolean | null;
}

export interface SentimentCategoria {
  id_struttura: string;
  struttura: string;
  categoria: string;
  citazioni: number;
  positive: number;
  neutre: number;
  negative: number;
  pct_positive: number | null;
}

// --- KPI Occupazione ---
export interface OccupazioneMetriche {
  giorni: number;
  camere_disponibili: number;
  camere_occupate: number;
  camere_fuori_servizio: number;
  tasso_occupazione_pct: number | null;
  ricavo_camere_eur: number;
  adr_eur: number | null;
  revpar_eur: number | null;
  arrivi: number;
  partenze: number;
  ospiti_presenti: number;
}

export interface OccupazionePunto extends OccupazioneMetriche {
  periodo: string;
}

export interface OccupazioneKpi {
  riepilogo: OccupazioneMetriche;
  serie: OccupazionePunto[];
}

// --- KPI Reputazione ---
export interface ReputazioneKpi {
  riepilogo: {
    num_recensioni: number;
    num_con_voto: number;
    voto_medio: number | null;
  };
  fasce: { fascia: string; num_recensioni: number }[];
  per_piattaforma: {
    piattaforma: string;
    num_recensioni: number;
    num_con_voto?: number;
    voto_medio: number | null;
  }[];
  per_struttura: {
    id_struttura: string;
    struttura: string;
    num_recensioni: number;
    voto_medio: number | null;
  }[];
  serie: { periodo: string; num_recensioni: number; num_con_voto?: number; voto_medio: number | null }[];
}

// --- KPI Domanda ---
export interface DomandaKpi {
  riepilogo: {
    num_prenotazioni: number;
    num_cancellate: number;
    tasso_cancellazione_pct: number | null;
    notti_totali: number;
    notti_medie: number | null;
    lead_time_medio_giorni: number | null;
    importo_totale_eur: number;
    prezzo_medio_notte_eur: number | null;
  };
  mix_canale: {
    canale: string;
    num_prenotazioni: number;
    notti: number;
    importo_eur: number;
    quota_pct: number;
  }[];
  mix_paese: { codice_paese: string; num_prenotazioni: number; quota_pct: number }[];
  mix_trattamento: {
    codice_trattamento: string;
    num_prenotazioni: number;
    quota_pct: number;
  }[];
}

// --- Estensioni future (Auth + Smart Inbox HITL lato collega) ---
export interface GuestRequest {
  id: number;
  id_struttura: string;
  received_at: string;
  body: string;
  category: string | null;
  urgenza?: number | null;
  draft_reply: string | null;
  status: "new" | "draft" | "sent";
  classificatore?: string | null;
}

export interface GuestRequestUpdate {
  status?: "new" | "draft" | "sent";
  draft_reply?: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  role: string;
  demo_mode?: boolean;
}
