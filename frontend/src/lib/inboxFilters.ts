import type { GuestRequest } from "../api/types";

// Template di risposta per categoria. Il triage usa le 12 categorie del modello:
// qui ce ne sono solo alcune; le altre mostrano il nome reale, non "Altro",
// così badge e filtro coincidono sempre.
const CATEGORY_META: Record<
  string,
  {
    label: string;
    badge: string;
    template: (prop: string) => string;
  }
> = {
  pulizia: {
    label: "Pulizia & Camera",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    template: (prop) =>
      `Gentile Ospite,\nci scusiamo sinceramente per il disagio segnalato presso ${prop}. Il nostro team di struttura sta già intervenendo per risolvere la segnalazione nel minor tempo possibile. Restiamo a disposizione.`,
  },
  prezzo: {
    label: "Prezzo & Fatturazione",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
    template: (prop) =>
      `Gentile Ospite,\nin merito alla Sua richiesta amministrativa o tariffaria per ${prop}, il nostro ufficio è a disposizione per fornirLe il dettaglio completo entro 24 ore lavorative.`,
  },
  posizione: {
    label: "Posizione & Dintorni",
    badge: "bg-teal-100 text-teal-800 border-teal-200",
    template: (prop) =>
      `Gentile Ospite,\ngrazie per aver contattato ${prop}. Siamo lieti di condividere tutte le informazioni su accessi, sentieri, trasporti e punti di interesse nei dintorni.`,
  },
  servizi: {
    label: "Servizi Struttura",
    badge: "bg-sky-100 text-sky-800 border-sky-200",
    template: (prop) =>
      `Gentile Ospite,\ngrazie per aver scelto ${prop}. Confermiamo i dettagli relativi ai servizi richiesti e restiamo a disposizione per personalizzare al meglio il Suo soggiorno.`,
  },
  accoglienza: {
    label: "Accoglienza & Check-in",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    template: (prop) =>
      `Gentile Ospite,\nsaremo lieti di accogliere la Sua richiesta presso il ricevimento di ${prop} e abbiamo già informato lo staff per il Suo arrivo.`,
  },
  altro: {
    label: "Altro",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    template: (prop) =>
      `Gentile Ospite,\ngrazie per averci scritto in merito a ${prop}. Il nostro team La ricontatterà a breve con tutte le conferme necessarie.`,
  },
};

export function catMeta(category: string | null | undefined) {
  const key = category ?? "altro";
  return CATEGORY_META[key] ?? { ...CATEGORY_META.altro, label: key };
}

export function categoryOptions(items: Pick<GuestRequest, "category">[]): string[] {
  return [...new Set(items.map((r) => r.category ?? "altro"))].sort();
}