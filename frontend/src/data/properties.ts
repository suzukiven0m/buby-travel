import type { Struttura } from "../api/types";

export interface StrutturaMeta extends Struttura {
  periodi_apertura_label: string;
}

/**
 * Le 6 strutture canoniche definite in pipeline/data/strutture.csv:
 * 3 strutture Lago (S01-S03, 86 unità) + 3 strutture Montagna (S04-S06, 76 unità) = 162 unità.
 * Usate come fallback se il backend non è raggiungibile e per i metadati descrittivi di apertura.
 */
export const CANONICAL_STRUTTURE: StrutturaMeta[] = [
  {
    id_struttura: "S01",
    nome: "Hotel Riva del Lago",
    comune: "Orta San Giulio",
    provincia: "NO",
    area: "lago",
    tipo_struttura: "Hotel",
    stelle: 4,
    unita_totali: 36,
    servizi: "Spa, terrazza sul lago, ristorante, parcheggio a pagamento",
    fonte: "db_riva_del_lago",
    dq_flags: null,
    periodi_apertura_label: "1 mar – 15 nov",
  },
  {
    id_struttura: "S02",
    nome: "Hotel Belvedere",
    comune: "Stresa",
    provincia: "VB",
    area: "lago",
    tipo_struttura: "Hotel",
    stelle: 3,
    unita_totali: 30,
    servizi: "Lungolago, colazione a buffet, parcheggio gratuito",
    fonte: "db_belvedere",
    dq_flags: null,
    periodi_apertura_label: "15 mar – 31 ott",
  },
  {
    id_struttura: "S03",
    nome: "Residence Le Palme",
    comune: "Cannobio",
    provincia: "VB",
    area: "lago",
    tipo_struttura: "Residence",
    stelle: null,
    unita_totali: 20,
    servizi: "Appartamenti con cucina, lavanderia, piscina, parcheggio gratuito",
    fonte: "db_le_palme",
    dq_flags: null,
    periodi_apertura_label: "1 apr – 31 ott",
  },
  {
    id_struttura: "S04",
    nome: "Hotel Cime Bianche",
    comune: "Bardonecchia",
    provincia: "TO",
    area: "montagna",
    tipo_struttura: "Hotel",
    stelle: 4,
    unita_totali: 32,
    servizi: "Spa, skiroom, ristorante, navetta per gli impianti",
    fonte: "db_cime_bianche",
    dq_flags: null,
    periodi_apertura_label: "5 dic – 12 apr · 20 giu – 10 set",
  },
  {
    id_struttura: "S05",
    nome: "Chalet Alpino",
    comune: "Limone Piemonte",
    provincia: "CN",
    area: "montagna",
    tipo_struttura: "Hotel",
    stelle: 3,
    unita_totali: 18,
    servizi: "Ristorante, skiroom, parcheggio limitato",
    fonte: "db_chalet_alpino",
    dq_flags: null,
    periodi_apertura_label: "5 dic – 12 apr · 20 giu – 10 set",
  },
  {
    id_struttura: "S06",
    nome: "Hotel Monte Rosa",
    comune: "Macugnaga",
    provincia: "VB",
    area: "montagna",
    tipo_struttura: "Hotel",
    stelle: 3,
    unita_totali: 26,
    servizi: "Cucina tipica, giardino, skiroom",
    fonte: "db_monte_rosa",
    dq_flags: null,
    periodi_apertura_label: "6 dic – 6 apr · 27 giu – 7 set",
  },
];

export const LAGO_IDS = ["S01", "S02", "S03"] as const;
export const MONTAGNA_IDS = ["S04", "S05", "S06"] as const;

export const AREA_UNITS = {
  all: 162,
  lago: 86,
  montagna: 76,
} as const;

export function getAreaByStrutturaId(
  id: string,
  strutture: Struttura[] = CANONICAL_STRUTTURE,
): "lago" | "montagna" {
  const found = strutture.find((s) => s.id_struttura === id);
  if (found) return found.area.toLowerCase() === "montagna" ? "montagna" : "lago";
  return (MONTAGNA_IDS as readonly string[]).includes(id) ? "montagna" : "lago";
}

export function getStrutturaNome(
  id: string,
  strutture: Struttura[] = CANONICAL_STRUTTURE,
): string {
  const found = strutture.find((s) => s.id_struttura === id);
  if (found) return found.nome;
  const canonical = CANONICAL_STRUTTURE.find((s) => s.id_struttura === id);
  return canonical ? canonical.nome : id;
}

export function getStrutturaUnits(
  scope: string,
  strutture: Struttura[] = CANONICAL_STRUTTURE,
): number {
  const list = strutture.length ? strutture : CANONICAL_STRUTTURE;
  if (scope === "") return list.reduce((acc, s) => acc + s.unita_totali, 0);
  if (scope === "area:lago") {
    return list
      .filter((s) => s.area.toLowerCase() === "lago")
      .reduce((acc, s) => acc + s.unita_totali, 0);
  }
  if (scope === "area:montagna") {
    return list
      .filter((s) => s.area.toLowerCase() === "montagna")
      .reduce((acc, s) => acc + s.unita_totali, 0);
  }
  return list.find((s) => s.id_struttura === scope)?.unita_totali ?? 0;
}

export function getScopeLabel(
  scope: string,
  strutture: Struttura[] = CANONICAL_STRUTTURE,
): string {
  if (scope === "") return "Tutte le 6 strutture";
  if (scope === "area:lago") return "Area Lago (3 strutture)";
  if (scope === "area:montagna") return "Area Montagna (3 strutture)";
  const found = strutture.find((s) => s.id_struttura === scope);
  return found ? `${found.id_struttura} · ${found.nome}` : scope;
}
