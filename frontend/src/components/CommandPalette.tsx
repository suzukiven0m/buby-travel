import { useEffect, useState } from "react";
import type { Struttura } from "../api/types";
import { CANONICAL_STRUTTURE } from "../data/properties";
import {
  IconCommand,
  IconDashboard,
  IconInbox,
  IconLake,
  IconMountain,
  IconSearch,
  IconSparkles,
  IconX,
} from "./Icons";

export type AppTab = "dashboard" | "reputazione" | "ricerca" | "inbox";

export interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  group: "Navigazione" | "Aree & Strutture" | "Azioni rapide";
  area?: "lago" | "montagna";
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onSelectProperty,
  onOpenDisclosures,
  strutture = CANONICAL_STRUTTURE,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: AppTab) => void;
  onSelectProperty: (scope: string) => void;
  onOpenDisclosures: () => void;
  strutture?: Struttura[];
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const list = strutture.length ? strutture : CANONICAL_STRUTTURE;
  const totalUnits = list.reduce((s, x) => s + x.unita_totali, 0);
  const lagoUnits = list
    .filter((s) => s.area.toLowerCase() === "lago")
    .reduce((s, x) => s + x.unita_totali, 0);
  const montagnaUnits = list
    .filter((s) => s.area.toLowerCase() === "montagna")
    .reduce((s, x) => s + x.unita_totali, 0);

  const actions: PaletteAction[] = [
    {
      id: "nav-dashboard",
      label: "Vai a Command Center (Dashboard KPI)",
      hint: "Occupazione, RevPAR, domanda, confronto Lago vs Montagna & simulatore",
      group: "Navigazione",
      run: () => onNavigate("dashboard"),
    },
    {
      id: "nav-reputazione",
      label: "Vai a Reputazione & Recensioni",
      hint: "Voto /10, distribuzione fasce, piattaforme ed explorer recensioni",
      group: "Navigazione",
      run: () => onNavigate("reputazione"),
    },
    {
      id: "nav-ricerca",
      label: "Vai a Booking Intelligence (Prenotazioni)",
      hint: "Filtri per struttura/stato/canale, lead-time ed export CSV",
      group: "Navigazione",
      run: () => onNavigate("ricerca"),
    },
    {
      id: "nav-inbox",
      label: "Vai a Smart Inbox (Assistente HITL)",
      hint: "Triage richieste ospiti e bozze con approvazione umana",
      group: "Navigazione",
      run: () => onNavigate("inbox"),
    },
    {
      id: "prop-all",
      label: `Mostra tutte le ${list.length} strutture`,
      hint: `Portafoglio completo · ${totalUnits} unità totali (3 Lago + 3 Montagna)`,
      group: "Aree & Strutture",
      run: () => onSelectProperty(""),
    },
    {
      id: "prop-area-lago",
      label: "Filtra Area Lago (3 strutture)",
      hint: `S01 Riva del Lago, S02 Belvedere, S03 Residence Le Palme · ${lagoUnits} unità`,
      group: "Aree & Strutture",
      area: "lago",
      run: () => onSelectProperty("area:lago"),
    },
    {
      id: "prop-area-montagna",
      label: "Filtra Area Montagna (3 strutture)",
      hint: `S04 Cime Bianche, S05 Chalet Alpino, S06 Monte Rosa · ${montagnaUnits} unità`,
      group: "Aree & Strutture",
      area: "montagna",
      run: () => onSelectProperty("area:montagna"),
    },
    ...list.map<PaletteAction>((s) => ({
      id: `prop-${s.id_struttura}`,
      label: `${s.id_struttura} · ${s.nome}`,
      hint: `${s.area.toUpperCase()} · ${s.comune} (${s.provincia}) · ${s.unita_totali} unità`,
      group: "Aree & Strutture",
      area: s.area.toLowerCase() === "montagna" ? "montagna" : "lago",
      run: () => onSelectProperty(s.id_struttura),
    })),
    {
      id: "act-disclosures",
      label: "Apri Note Metodologiche e Contratto Dati",
      hint: "6 strutture pipeline, stato DW demo e linee guida HITL",
      group: "Azioni rapide",
      run: onOpenDisclosures,
    },
  ];

  const q = query.trim().toLowerCase();
  const filtered = q
    ? actions.filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.hint.toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q),
      )
    : actions;

  function pickIcon(action: PaletteAction) {
    if (action.id.includes("dashboard")) return <IconDashboard size={16} />;
    if (action.id.includes("reputazione")) return <IconSparkles size={16} />;
    if (action.id.includes("ricerca")) return <IconSearch size={16} />;
    if (action.id.includes("inbox")) return <IconInbox size={16} />;
    if (action.area === "lago") return <IconLake size={16} className="text-teal-600" />;
    if (action.area === "montagna") return <IconMountain size={16} className="text-amber-600" />;
    return <IconCommand size={16} />;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 pt-20 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="animate-enter w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
          <IconSearch size={18} className="text-slate-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca scheda, area (lago/montagna), struttura (S01…S06) o azione…"
            className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <IconX size={16} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Nessun comando corrispondente a "{query}"
            </p>
          ) : (
            filtered.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => {
                  action.run();
                  onClose();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-100"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  {pickIcon(action)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{action.label}</p>
                  <p className="truncate text-xs text-slate-500">{action.hint}</p>
                </div>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                  {action.group}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-400">
          <span>Navigazione rapida Buby Travel</span>
          <span>ESC per chiudere</span>
        </div>
      </div>
    </div>
  );
}
