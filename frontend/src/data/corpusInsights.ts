import type { GuestRequest } from "../api/types";

/**
 * Bucket indicativi per la curva didattica lead-time e parametri di riferimento
 * del triage AI (ai/README.md) in attesa dell'integrazione completa backend AI.
 */
export const LEAD_TIME_RISK_BUCKETS = [
  { bucket: "0–7g", label: "Last-minute", note: "Basso rischio cancellazione" },
  { bucket: "8–30g", label: "Breve anticipo", note: "Rischio moderato" },
  { bucket: "31–90g", label: "Medio termine", note: "Monitorare policy deposito" },
  { bucket: "91–180g", label: "Lungo anticipo", note: "Elevato tasso di ripensamento" },
  { bucket: ">180g", label: "Early booking", note: "Massima attenzione a cancellazioni" },
];

export const AI_TRIAGE_REFERENCE = {
  categories: ["pulizia", "prezzo", "posizione", "servizi", "accoglienza", "altro"] as const,
  schema: "buby_travel_ai.testi_classificati",
  goldenThresholdPct: 80,
};

/**
 * Richieste ospiti dimostrative mappate sulle 6 strutture reali (S01–S06).
 * Mostrate automaticamente solo se il backend non espone ancora /api/guest-requests.
 */
export const DEMO_GUEST_REQUESTS: GuestRequest[] = [
  {
    id: 101,
    id_struttura: "S01",
    received_at: "2025-08-18T09:15:00",
    body: "Buongiorno, abbiamo prenotato una suite vista lago all'Hotel Riva del Lago per il weekend. Il parcheggio è prenotabile in anticipo o disponibile direttamente all'arrivo?",
    category: "servizi",
    urgenza: 1,
    draft_reply:
      "Gentile Ospite,\ngrazie per aver scelto l'Hotel Riva del Lago. Il parcheggio a pagamento è disponibile su prenotazione fino a esaurimento posti: abbiamo già annotato la Sua richiesta per il Suo arrivo. Cordiali saluti.",
    status: "draft",
  },
  {
    id: 102,
    id_struttura: "S04",
    received_at: "2025-08-17T18:40:00",
    body: "Da ieri sera manca l'acqua calda nella camera 204 all'Hotel Cime Bianche. Siamo con bambini piccoli, chiediamo un intervento urgente o un cambio camera immediato.",
    category: "pulizia",
    urgenza: 2,
    draft_reply: null,
    status: "new",
  },
  {
    id: 103,
    id_struttura: "S02",
    received_at: "2025-08-16T14:22:00",
    body: "Salve, per l'Hotel Belvedere a Stresa è possibile posticipare il check-out alle 13:00 domenica 24 agosto? Grazie mille.",
    category: "accoglienza",
    urgenza: 1,
    draft_reply:
      "Gentile Ospite,\ngrazie per averci scritto. Verifichiamo subito la disponibilità del late check-out alle 13:00 per domenica 24 agosto presso l'Hotel Belvedere e Le daremo conferma entro sera.",
    status: "draft",
  },
  {
    id: 104,
    id_struttura: "S03",
    received_at: "2025-08-15T11:05:00",
    body: "Soggiorno di due settimane al Residence Le Palme a Cannobio: la cucina dell'appartamento dispone già di pentole e lavastoviglie? È previsto uno sconto lungo soggiorno?",
    category: "prezzo",
    urgenza: 1,
    draft_reply: null,
    status: "new",
  },
  {
    id: 105,
    id_struttura: "S05",
    received_at: "2025-08-14T16:50:00",
    body: "Potete inviare la fattura del soggiorno appena concluso allo Chalet Alpino di Limone Piemonte per la nostra contabilità aziendale?",
    category: "prezzo",
    urgenza: 1,
    draft_reply:
      "Gentile Ospite,\nabbiamo inoltrato la Sua richiesta al nostro ufficio amministrativo: riceverà la fattura relativa al soggiorno presso Chalet Alpino via email entro 24 ore lavorative.",
    status: "sent",
  },
  {
    id: 106,
    id_struttura: "S06",
    received_at: "2025-08-12T10:30:00",
    body: "Soggiorno splendido all'Hotel Monte Rosa di Macugnaga! Cucina tipica eccellente e posizione perfetta per i sentieri. Torneremo sicuramente.",
    category: "posizione",
    urgenza: 0,
    draft_reply:
      "Gentile Ospite,\nla ringraziamo di cuore per le splendide parole dedicate all'Hotel Monte Rosa e alla nostra cucina. Saremo felici di riaccoglierLa presto a Macugnaga!",
    status: "sent",
  },
];
