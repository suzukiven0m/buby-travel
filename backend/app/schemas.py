"""Modelli Pydantic di risposta: la forma JSON promessa nel contratto dati.

I campi rispecchiano lo schema buby_travel_dw (DDL in pipeline/config.py).
Decimal → float, DATE → stringa ISO AAAA-MM-GG.
"""
from datetime import date, datetime
from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class Pagina(BaseModel, Generic[T]):
    totale: int
    page: int
    page_size: int
    risultati: list[T]


# ---------------------------------------------------------------------------
# Anagrafiche
# ---------------------------------------------------------------------------
class Struttura(BaseModel):
    id_struttura: str
    nome: str
    comune: str
    provincia: str
    area: str
    tipo_struttura: str
    stelle: int | None = None
    unita_totali: int
    servizi: str | None = None
    fonte: str
    dq_flags: str | None = None


class Camera(BaseModel):
    id_struttura: str
    tipologia: str
    n_unita: int
    capienza_max: int
    fonte: str


class PeriodoApertura(BaseModel):
    id_struttura: str
    inizio_mm_gg: str
    fine_mm_gg: str


class StrutturaDettaglio(Struttura):
    camere: list[Camera]
    periodi_apertura: list[PeriodoApertura]


class Canale(BaseModel):
    canale: str
    tipo: str
    commissione_pct: float
    note: str | None = None


class Promozione(BaseModel):
    codice_promo: str
    descrizione: str
    sconto_pct: float
    canali: list[str]


class Listino(BaseModel):
    id_struttura: str
    tipologia: str
    data_inizio: date
    data_fine: date
    stagione: str
    periodo: str | None = None
    id_stagionalita: str | None = None
    tariffa_notte_bb_eur: float
    suppl_mezza_pensione_eur: float | None = None
    suppl_pensione_completa_eur: float | None = None
    fonte: str
    dq_flags: str | None = None


class Stagionalita(BaseModel):
    id_stagionalita: str
    area: str
    stagione: str
    periodo: str | None = None
    data_inizio: date
    data_fine: date
    dq_flags: str | None = None


class Evento(BaseModel):
    evento: str
    data_inizio: date
    area: str
    data_fine: date
    note: str | None = None


# ---------------------------------------------------------------------------
# Prenotazioni e recensioni
# ---------------------------------------------------------------------------
class Prenotazione(BaseModel):
    id_prenotazione: str
    id_prenotazione_origine: str
    fonte: str
    id_struttura: str
    tipologia: str
    data_prenotazione: date
    check_in: date
    check_out: date
    notti: int
    lead_time_giorni: int
    adulti: int
    bambini: int
    neonati: int
    totale_ospiti: int
    eta_bambini: list[int] | None = None
    codice_trattamento: str
    canale: str
    codice_promo: str | None = None
    importo_totale_eur: float
    prezzo_medio_notte_eur: float
    stato: str
    cancellata: bool
    data_cancellazione: date | None = None
    codice_paese: str
    codice_cliente: str
    note: str | None = None
    is_outlier_prezzo_medio_notte_eur: bool
    is_outlier_lead_time_giorni: bool
    is_outlier_notti: bool
    dq_flags: str | None = None
    caricato_il: datetime


class Recensione(BaseModel):
    id_recensione: str
    id_recensione_origine: str
    fonte: str
    id_prenotazione: str
    data_recensione: date
    giorni_dopo_check_out: int
    voto_10: float | None = None
    voto_originale: str | None = None
    piattaforma: str
    titolo: str | None = None
    testo: str | None = None
    dq_flags: str | None = None
    caricato_il: datetime
    # sentiment analysis (NULL se la recensione non ha testo o l'analisi è saltata)
    sentiment: str | None = None
    sentiment_confidenza: float | None = None
    sentiment_metodo: str | None = None
    sentiment_frasi: str | None = None
    sentiment_testo_intero: str | None = None
    sentiment_concordano: bool | None = None
    # dalla vista v_recensioni: join con prenotazione e struttura
    id_struttura: str
    struttura: str
    tipologia: str
    check_in: date
    check_out: date
    canale: str


class PrenotazioneDettaglio(Prenotazione):
    recensioni: list[Recensione]


class SentimentCategoria(BaseModel):
    """Breakdown sentiment per struttura e categoria (vista v_sentiment_categorie)."""
    id_struttura: str
    struttura: str
    categoria: str
    citazioni: int
    positive: int
    neutre: int
    negative: int
    pct_positive: float | None = None


# ---------------------------------------------------------------------------
# Smart Inbox (sola lettura sul triage AI: buby_travel_ai.testi_classificati)
# ---------------------------------------------------------------------------
class GuestRequest(BaseModel):
    id: int
    id_struttura: str  # "" per le richieste email (non legate a una struttura)
    received_at: str
    body: str
    category: str | None = None
    urgenza: int | None = None
    draft_reply: str | None = None
    status: str = "new"
    classificatore: str | None = None  # provenienza: 'sentiment-reale' | 'mock' (tutorial)


class GuestRequestsMeta(BaseModel):
    total: int


class GuestRequestsResponse(BaseModel):
    data: list[GuestRequest]
    meta: GuestRequestsMeta


# ---------------------------------------------------------------------------
# KPI
# ---------------------------------------------------------------------------
class OccupazioneMetriche(BaseModel):
    giorni: int
    camere_disponibili: int
    camere_occupate: int
    camere_fuori_servizio: int
    tasso_occupazione_pct: float | None = None
    ricavo_camere_eur: float
    adr_eur: float | None = None
    revpar_eur: float | None = None
    arrivi: int
    partenze: int
    ospiti_presenti: int  # somma degli snapshot giornalieri (presenze)


class OccupazionePunto(OccupazioneMetriche):
    periodo: date


class OccupazioneKpi(BaseModel):
    riepilogo: OccupazioneMetriche
    serie: list[OccupazionePunto]


class ReputazioneRiepilogo(BaseModel):
    num_recensioni: int
    num_con_voto: int
    voto_medio: float | None = None


class FasciaVoto(BaseModel):
    fascia: str
    num_recensioni: int


class ReputazionePerPiattaforma(BaseModel):
    piattaforma: str
    num_recensioni: int
    num_con_voto: int = 0
    voto_medio: float | None = None


class ReputazionePerStruttura(BaseModel):
    id_struttura: str
    struttura: str
    num_recensioni: int
    voto_medio: float | None = None


class ReputazionePunto(BaseModel):
    periodo: date
    num_recensioni: int
    num_con_voto: int = 0
    voto_medio: float | None = None


class ReputazioneKpi(BaseModel):
    riepilogo: ReputazioneRiepilogo
    fasce: list[FasciaVoto]
    per_piattaforma: list[ReputazionePerPiattaforma]
    per_struttura: list[ReputazionePerStruttura]
    serie: list[ReputazionePunto]


class DomandaRiepilogo(BaseModel):
    """Conteggi su tutte le prenotazioni; importi/notti sulle non cancellate."""

    num_prenotazioni: int
    num_cancellate: int
    tasso_cancellazione_pct: float | None = None
    notti_totali: int
    notti_medie: float | None = None
    lead_time_medio_giorni: float | None = None
    importo_totale_eur: float
    prezzo_medio_notte_eur: float | None = None


class MixCanale(BaseModel):
    canale: str
    num_prenotazioni: int
    notti: int
    importo_eur: float
    quota_pct: float


class MixPaese(BaseModel):
    codice_paese: str
    num_prenotazioni: int
    quota_pct: float


class MixTrattamento(BaseModel):
    codice_trattamento: str
    num_prenotazioni: int
    quota_pct: float


class DomandaKpi(BaseModel):
    riepilogo: DomandaRiepilogo
    mix_canale: list[MixCanale]
    mix_paese: list[MixPaese]
    mix_trattamento: list[MixTrattamento]


# ---------------------------------------------------------------------------
# Monitoraggio pipeline
# ---------------------------------------------------------------------------
class PipelineRun(BaseModel):
    id: int
    ts: datetime
    status: str
    records_extracted: int | None = None
    records_rejected: int | None = None
    records_inserted: int | None = None
    records_updated: int | None = None
    sources_ok: int | None = None
    sources_failed: int | None = None
    errors: str | None = None
    details: dict | None = None


class Scarto(BaseModel):
    id: int
    tabella: str
    fonte: str
    chiave: str | None = None
    riga_sorgente: int | None = None
    motivo: str
    record_hash: str
    raw_record: dict
    scartato_il: datetime


class ScartoMotivo(BaseModel):
    motivo: str
    num: int


class ScartiPagina(Pagina[Scarto]):
    per_motivo: list[ScartoMotivo]


class FonteRiepilogo(BaseModel):
    fonte: str
    id_struttura: str
    prenotazioni: int
    prenotazioni_con_flag: int
    primo_check_in: date | None = None
    ultimo_check_in: date | None = None
