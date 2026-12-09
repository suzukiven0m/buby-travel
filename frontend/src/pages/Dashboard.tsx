import { useEffect, useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ApiError,
  getDomandaScope,
  getOccupazioneScope,
  type Granularita,
} from "../api/client";
import type { DomandaKpi, OccupazioneKpi, Struttura } from "../api/types";
import {
  IconAlert,
  IconCalendar,
  IconCompare,
  IconLake,
  IconMountain,
  IconSliders,
  IconTrendingUp,
} from "../components/Icons";
import { ScopeSelect } from "../components/ScopeSelect";
import { LEAD_TIME_RISK_BUCKETS } from "../data/corpusInsights";
import {
  AREA_UNITS,
  CANONICAL_STRUTTURE,
  getScopeLabel,
  getStrutturaUnits,
} from "../data/properties";
import { erroreIntervallo } from "../lib/intervallo";

const eur = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});
const eurCompact = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});
const int = new Intl.NumberFormat("it-IT");
const pct = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "—"
    : `${value.toLocaleString("it-IT", { maximumFractionDigits: 2 })}%`;

function coloreRischio(i: number): string {
  if (i >= 3) return "bg-rose-500";
  if (i >= 1) return "bg-amber-500";
  return "bg-teal-500";
}

const DATE_PRESETS = [
  { label: "Estate '25 (Giu–Ago)", from: "2025-06-01", to: "2025-08-31" },
  { label: "Anno 2025", from: "2025-01-01", to: "2025-12-31" },
  { label: "Estate '24 (Giu–Ago)", from: "2024-06-01", to: "2024-08-31" },
  { label: "Tutto (2024–25)", from: "2024-01-01", to: "2025-12-31" },
];

const CHANNEL_COLORS = [
  "#0d9488",
  "#0284c7",
  "#f59e0b",
  "#6366f1",
  "#ec4899",
  "#64748b",
  "#10b981",
  "#94a3b8",
];

type ChartMode = "revenue_occ" | "adr_revpar" | "flows";

function KpiCard({
  label,
  value,
  sub,
  badge,
  progress,
  tone = "slate",
}: {
  label: string;
  value: string;
  sub?: string;
  badge?: string;
  progress?: number;
  tone?: "slate" | "teal" | "amber" | "rose";
}) {
  const barColors = {
    slate: "bg-slate-800",
    teal: "bg-teal-600",
    amber: "bg-amber-500",
    rose: "bg-rose-500",
  };
  return (
    <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </p>
        {badge && (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
            {badge}
          </span>
        )}
      </div>
      <p className="mt-2 font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-2xl">
        {value}
      </p>
      {progress !== undefined && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColors[tone]}`}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
      {sub && <p className="mt-2 text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

export default function Dashboard({
  strutture,
  scope,
  onChangeScope,
  dal,
  al,
  setDal,
  setAl,
  granularita,
  setGranularita,
}: {
  strutture: Struttura[];
  scope: string;
  onChangeScope: (next: string) => void;
  dal: string;
  al: string;
  setDal: (v: string) => void;
  setAl: (v: string) => void;
  granularita: Granularita;
  setGranularita: (v: Granularita) => void;
}) {
  const [chartMode, setChartMode] = useState<ChartMode>("revenue_occ");

  const [occupazione, setOccupazione] = useState<OccupazioneKpi | null>(null);
  const [domanda, setDomanda] = useState<DomandaKpi | null>(null);

  const [showCompare, setShowCompare] = useState(true);
  const [compareData, setCompareData] = useState<{
    lagoOcc: OccupazioneKpi;
    lagoDom: DomandaKpi;
    montagnaOcc: OccupazioneKpi;
    montagnaDom: DomandaKpi;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  // Simulatore what-if
  const [adrDelta, setAdrDelta] = useState(0);
  const [cancelDeltaPp, setCancelDeltaPp] = useState(0);

  const list = strutture.length ? strutture : CANONICAL_STRUTTURE;

  useEffect(() => {
    const errIntervallo = erroreIntervallo(dal, al);
    if (errIntervallo) {
      setLoading(false);
      setError(errIntervallo);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      getOccupazioneScope({ scope, dal, al, granularita }),
      getDomandaScope({ scope, dal, al }),
    ])
      .then(([occ, dom]) => {
        if (!active) return;
        setOccupazione(occ);
        setDomanda(dom);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Impossibile raggiungere il backend FastAPI su :8000.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [scope, dal, al, granularita, reload]);

  useEffect(() => {
    if (!showCompare || erroreIntervallo(dal, al)) {
      setCompareData(null);
      return;
    }
    let active = true;
    Promise.all([
      getOccupazioneScope({ scope: "area:lago", dal, al, granularita }),
      getDomandaScope({ scope: "area:lago", dal, al }),
      getOccupazioneScope({ scope: "area:montagna", dal, al, granularita }),
      getDomandaScope({ scope: "area:montagna", dal, al }),
    ])
      .then(([lagoOcc, lagoDom, montagnaOcc, montagnaDom]) => {
        if (active) setCompareData({ lagoOcc, lagoDom, montagnaOcc, montagnaDom });
      })
      .catch(() => {
        if (active) setCompareData(null);
      });
    return () => {
      active = false;
    };
  }, [showCompare, dal, al, granularita, reload]);

  const seriesData = useMemo(() => {
    if (!occupazione) return [];
    return occupazione.serie.map((pt) => ({
      label: granularita === "mese" ? pt.periodo.slice(0, 7) : pt.periodo,
      ricavo: Math.round(pt.ricavo_camere_eur),
      occPct: pt.tasso_occupazione_pct ?? 0,
      adr: pt.adr_eur ?? 0,
      revpar: pt.revpar_eur ?? 0,
      arrivi: pt.arrivi,
      partenze: pt.partenze,
      presenze: pt.ospiti_presenti,
    }));
  }, [occupazione, granularita]);

  const channelChartData = useMemo(() => {
    if (!domanda) return [];
    return domanda.mix_canale.map((c) => ({
      canale: c.canale,
      prenotazioni: c.num_prenotazioni,
      ricavo: Math.round(c.importo_eur),
      quota: c.quota_pct,
    }));
  }, [domanda]);

  const simulated = useMemo(() => {
    if (!occupazione || !domanda) return null;
    const baseOcc = occupazione.riepilogo;
    const baseDom = domanda.riepilogo;
    const baseRev = baseOcc.ricavo_camere_eur;
    const baseAdr = baseOcc.adr_eur ?? baseDom.prezzo_medio_notte_eur ?? 0;
    const baseCancelRate = (baseDom.tasso_cancellazione_pct ?? 0) / 100;
    const validRatio = Math.max(0.05, 1 - baseCancelRate);
    const targetCancelRate = Math.min(0.95, Math.max(0, baseCancelRate + cancelDeltaPp / 100));
    const newValidRatio = 1 - targetCancelRate;

    const simAdr = baseAdr * (1 + adrDelta / 100);
    const volumeFactor = newValidRatio / validRatio;
    const simRevenue = baseRev * (1 + adrDelta / 100) * volumeFactor;
    const deltaRevenue = simRevenue - baseRev;
    const deltaPct = baseRev > 0 ? (deltaRevenue / baseRev) * 100 : 0;
    const simRevpar =
      baseOcc.camere_disponibili > 0 ? simRevenue / baseOcc.camere_disponibili : 0;

    return { simAdr, simRevenue, deltaRevenue, deltaPct, simRevpar, baseRev, baseAdr };
  }, [occupazione, domanda, adrDelta, cancelDeltaPp]);

  const currentUnits = getStrutturaUnits(scope, list);
  const currentScopeLabel = getScopeLabel(scope, list);

  return (
    <div className="space-y-6">
      {/* Selettore rapido delle 6 strutture (3 Lago + 3 Montagna) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Portafoglio 6 Strutture · 3 Lago ({AREA_UNITS.lago} u.) + 3 Montagna (
            {AREA_UNITS.montagna} u.)
          </p>
          <button
            type="button"
            onClick={() => onChangeScope("")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              scope === ""
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Tutte ({AREA_UNITS.all} unità)
          </button>
        </div>

        <div className="grid gap-2 md:grid-cols-2">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-teal-100 bg-teal-50/40 p-2">
            <button
              type="button"
              onClick={() => onChangeScope("area:lago")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                scope === "area:lago"
                  ? "bg-teal-700 text-white"
                  : "bg-white text-teal-800 hover:bg-teal-100"
              }`}
            >
              <IconLake size={13} />
              Lago (3)
            </button>
            {list
              .filter((s) => s.area.toLowerCase() === "lago")
              .map((s) => (
                <button
                  key={s.id_struttura}
                  type="button"
                  onClick={() => onChangeScope(s.id_struttura)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    scope === s.id_struttura
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-teal-200/80 bg-white text-slate-700 hover:border-teal-400"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80">{s.id_struttura}</span>{" "}
                  {s.nome}
                </button>
              ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-100 bg-amber-50/40 p-2">
            <button
              type="button"
              onClick={() => onChangeScope("area:montagna")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                scope === "area:montagna"
                  ? "bg-amber-600 text-white"
                  : "bg-white text-amber-800 hover:bg-amber-100"
              }`}
            >
              <IconMountain size={13} />
              Montagna (3)
            </button>
            {list
              .filter((s) => s.area.toLowerCase() === "montagna")
              .map((s) => (
                <button
                  key={s.id_struttura}
                  type="button"
                  onClick={() => onChangeScope(s.id_struttura)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    scope === s.id_struttura
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-amber-200/80 bg-white text-slate-700 hover:border-amber-400"
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80">{s.id_struttura}</span>{" "}
                  {s.nome}
                </button>
              ))}
          </div>
        </div>
      </section>

      {/* Barra filtri temporali */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Struttura / Area
              </span>
              <ScopeSelect value={scope} onChange={onChangeScope} strutture={list} />
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Dal
              </span>
              <input
                type="date"
                value={dal}
                onChange={(e) => setDal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Al
              </span>
              <input
                type="date"
                value={al}
                onChange={(e) => setAl(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
              />
            </label>

            <div>
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Preset & Confronto
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowCompare((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    showCompare
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <IconCompare size={14} />
                  <span>Lago vs Montagna</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
            <IconCalendar size={12} /> Periodi rapidi:
          </span>
          {DATE_PRESETS.map((p) => {
            const active = dal === p.from && al === p.to;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setDal(p.from);
                  setAl(p.to);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-teal-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <IconAlert size={18} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setReload((n) => n + 1)}
            className="rounded-xl bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
          >
            Riprova
          </button>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white/70" />
          ))}
        </div>
      )}

      {!loading && occupazione && domanda && (
        <>
          {/* KPI Strip */}
          <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            <KpiCard
              label="Ricavo Camere"
              value={eurCompact.format(occupazione.riepilogo.ricavo_camere_eur)}
              sub={`${currentScopeLabel} (${currentUnits} u.)`}
              badge="DW reale"
              tone="teal"
            />
            <KpiCard
              label="Occupazione"
              value={pct(occupazione.riepilogo.tasso_occupazione_pct)}
              progress={occupazione.riepilogo.tasso_occupazione_pct ?? 0}
              sub={`${int.format(occupazione.riepilogo.camere_occupate)} / ${int.format(occupazione.riepilogo.camere_disponibili)} cam-notte`}
              tone="teal"
            />
            <KpiCard
              label="ADR"
              value={
                occupazione.riepilogo.adr_eur === null
                  ? "—"
                  : eur.format(occupazione.riepilogo.adr_eur)
              }
              sub="Σ ricavo / Σ occupate"
              tone="slate"
            />
            <KpiCard
              label="RevPAR"
              value={
                occupazione.riepilogo.revpar_eur === null
                  ? "—"
                  : eur.format(occupazione.riepilogo.revpar_eur)
              }
              sub="Σ ricavo / Σ disponibili"
              tone="slate"
            />
            <KpiCard
              label="Prenotazioni"
              value={int.format(domanda.riepilogo.num_prenotazioni)}
              sub={`${int.format(domanda.riepilogo.notti_totali)} notti valide`}
              badge={`Lead ${domanda.riepilogo.lead_time_medio_giorni ?? 0}g`}
              tone="amber"
            />
            <KpiCard
              label="Cancellazioni"
              value={pct(domanda.riepilogo.tasso_cancellazione_pct)}
              progress={domanda.riepilogo.tasso_cancellazione_pct ?? 0}
              sub={`${int.format(domanda.riepilogo.num_cancellate)} cancellate nel periodo`}
              tone="rose"
            />
          </section>

          {/* Confronto Area Lago (3) vs Area Montagna (3) */}
          {showCompare && compareData && (
            <section className="grid gap-4 md:grid-cols-2">
              {[
                {
                  id: "area:lago",
                  name: "Area Lago (S01 · S02 · S03)",
                  tag: "3 strutture · 86 unità · Riva del Lago, Belvedere, Le Palme",
                  icon: <IconLake size={18} />,
                  occ: compareData.lagoOcc.riepilogo,
                  dom: compareData.lagoDom.riepilogo,
                  accent: "border-teal-200/80 bg-gradient-to-br from-teal-50/70 to-white",
                  pill: "bg-teal-100 text-teal-800",
                },
                {
                  id: "area:montagna",
                  name: "Area Montagna (S04 · S05 · S06)",
                  tag: "3 strutture · 76 unità · Cime Bianche, Chalet Alpino, Monte Rosa",
                  icon: <IconMountain size={18} />,
                  occ: compareData.montagnaOcc.riepilogo,
                  dom: compareData.montagnaDom.riepilogo,
                  accent: "border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white",
                  pill: "bg-amber-100 text-amber-800",
                },
              ].map((card) => (
                <button
                  type="button"
                  key={card.id}
                  onClick={() => onChangeScope(card.id)}
                  className={`cursor-pointer rounded-2xl border p-4 text-left shadow-xs transition hover:shadow-md ${card.accent}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className={`rounded-xl p-2 ${card.pill}`}>{card.icon}</span>
                      <div>
                        <h2 className="text-sm font-bold text-slate-900">{card.name}</h2>
                        <p className="text-[11px] text-slate-500">{card.tag}</p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {eurCompact.format(card.occ.ricavo_camere_eur)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 border-t border-slate-200/60 pt-3 text-xs">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400">Occupazione</span>
                      <p className="font-mono font-semibold text-slate-800">
                        {pct(card.occ.tasso_occupazione_pct)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400">ADR</span>
                      <p className="font-mono font-semibold text-slate-800">
                        {card.occ.adr_eur === null ? "—" : eur.format(card.occ.adr_eur)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400">RevPAR</span>
                      <p className="font-mono font-semibold text-slate-800">
                        {card.occ.revpar_eur === null ? "—" : eur.format(card.occ.revpar_eur)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400">Cancellaz.</span>
                      <p className="font-mono font-semibold text-rose-600">
                        {pct(card.dom.tasso_cancellazione_pct)}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </section>
          )}

          {/* Grafico serie storica + Mix Canali */}
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <IconTrendingUp size={16} className="text-teal-600" />
                    Andamento Operativo ({currentScopeLabel})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Dati reali da <code className="font-mono">/api/kpi/occupazione</code> ({seriesData.length} punti)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
                    {(
                      [
                        ["mese", "Mensile"],
                        ["giorno", "Giornaliero"],
                      ] as const
                    ).map(([g, label]) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGranularita(g)}
                        className={`rounded-lg px-2.5 py-1 font-medium transition ${
                          granularita === g
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs">
                    {(
                      [
                        ["revenue_occ", "Ricavi & Occ."],
                        ["adr_revpar", "ADR & RevPAR"],
                        ["flows", "Arrivi & Presenze"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setChartMode(mode)}
                        className={`rounded-lg px-2.5 py-1 font-medium transition ${
                          chartMode === mode
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="h-72">
                {seriesData.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                    Nessun dato di occupazione nel periodo selezionato ({dal} → {al}).
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={seriesData} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
                      <defs>
                        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0d9488" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="#0d9488" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={18} />
                      {chartMode === "revenue_occ" && (
                        <>
                          <YAxis
                            yAxisId="left"
                            tick={{ fontSize: 11 }}
                            tickFormatter={(v: number) => eurCompact.format(v)}
                          />
                          <YAxis
                            yAxisId="right"
                            orientation="right"
                            domain={[0, 100]}
                            tick={{ fontSize: 11 }}
                            tickFormatter={(v: number) => `${v}%`}
                          />
                          <Tooltip
                            formatter={(val, name) =>
                              String(name ?? "").includes("Occ")
                                ? `${Number(val ?? 0).toFixed(2)}%`
                                : eur.format(Number(val ?? 0))
                            }
                          />
                          <Legend />
                          <Area
                            yAxisId="left"
                            type="monotone"
                            dataKey="ricavo"
                            isAnimationActive={false}
                            name="Ricavo (€)"
                            fill="url(#revGrad)"
                            stroke="#0d9488"
                            strokeWidth={2}
                          />
                          <Line
                            yAxisId="right"
                            type="monotone"
                            dataKey="occPct"
                            isAnimationActive={false}
                            name="Occupazione (%)"
                            stroke="#0f172a"
                            strokeWidth={2}
                            dot={seriesData.length <= 24}
                          />
                        </>
                      )}
                      {chartMode === "adr_revpar" && (
                        <>
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `€${v}`} />
                          <Tooltip formatter={(val) => eur.format(Number(val ?? 0))} />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="adr"
                            isAnimationActive={false}
                            name="ADR (€)"
                            stroke="#0284c7"
                            strokeWidth={2.5}
                            dot={seriesData.length <= 24}
                          />
                          <Line
                            type="monotone"
                            dataKey="revpar"
                            isAnimationActive={false}
                            name="RevPAR (€)"
                            stroke="#f59e0b"
                            strokeWidth={2}
                            dot={seriesData.length <= 24}
                          />
                        </>
                      )}
                      {chartMode === "flows" && (
                        <>
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val) => int.format(Number(val ?? 0))} />
                          <Legend />
                          <Bar dataKey="presenze" name="Ospiti presenti" isAnimationActive={false} fill="#0d9488" radius={[4, 4, 0, 0]} />
                          <Line
                            type="monotone"
                            dataKey="arrivi"
                            isAnimationActive={false}
                            name="Arrivi"
                            stroke="#0284c7"
                            strokeWidth={2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="partenze"
                            isAnimationActive={false}
                            name="Partenze"
                            stroke="#f59e0b"
                            strokeWidth={2}
                            dot={false}
                          />
                        </>
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Mix Canali + Paesi/Trattamenti */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-4">
              <div className="mb-3">
                <h2 className="text-sm font-bold text-slate-900">Mix Canali di Distribuzione</h2>
                <p className="text-xs text-slate-500">
                  Quote su {int.format(domanda.riepilogo.num_prenotazioni)} prenotazioni ·{" "}
                  <code className="font-mono">/api/kpi/domanda</code>
                </p>
              </div>

              <div className="h-52">
                {channelChartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    Nessun dato nel periodo.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={channelChartData}
                      layout="vertical"
                      margin={{ top: 0, right: 16, bottom: 0, left: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} />
                      <YAxis type="category" dataKey="canale" width={92} tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val) => `${Number(val ?? 0).toFixed(2)}%`}
                      />
                      <Bar dataKey="quota" name="Quota %" isAnimationActive={false} radius={[0, 6, 6, 0]}>
                        {channelChartData.map((_, i) => (
                          <Cell key={i} fill={CHANNEL_COLORS[i % CHANNEL_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Top Paesi
                  </p>
                  <div className="space-y-1">
                    {domanda.mix_paese.slice(0, 4).map((p) => (
                      <div key={p.codice_paese} className="flex justify-between">
                        <span className="font-mono font-semibold text-slate-700">
                          {p.codice_paese}
                        </span>
                        <span className="text-slate-500">{pct(p.quota_pct)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Trattamenti
                  </p>
                  <div className="space-y-1">
                    {domanda.mix_trattamento.slice(0, 4).map((t) => (
                      <div key={t.codice_trattamento} className="flex justify-between">
                        <span className="font-mono font-semibold text-slate-700">
                          {t.codice_trattamento}
                        </span>
                        <span className="text-slate-500">{pct(t.quota_pct)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Simulatore What-If + Insight Lead-Time */}
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-white p-5 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white">
                    <IconSliders size={16} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Simulatore Decisionale What-If
                    </h2>
                    <p className="text-xs text-slate-500">
                      Proiezione aritmetica su ADR e riduzione cancellazioni (illustrativa)
                    </p>
                  </div>
                </div>
                {(adrDelta !== 0 || cancelDeltaPp !== 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdrDelta(0);
                      setCancelDeltaPp(0);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Azzera
                  </button>
                )}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">Variazione ADR</span>
                    <span className="font-mono font-bold text-teal-700">
                      {adrDelta > 0 ? `+${adrDelta}%` : `${adrDelta}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={25}
                    step={1}
                    value={adrDelta}
                    onChange={(e) => setAdrDelta(Number(e.target.value))}
                    className="mt-3 w-full accent-teal-600"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                    <span>-20%</span>
                    <span>Base: {eur.format(simulated?.baseAdr ?? 0)}</span>
                    <span>+25%</span>
                  </div>
                </label>

                <label className="block rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">Riduzione cancellazioni</span>
                    <span className="font-mono font-bold text-amber-700">
                      {cancelDeltaPp > 0 ? `+${cancelDeltaPp}` : cancelDeltaPp} pp
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={6}
                    step={0.5}
                    value={cancelDeltaPp}
                    onChange={(e) => setCancelDeltaPp(Number(e.target.value))}
                    className="mt-3 w-full accent-amber-600"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                    <span>-12 pp</span>
                    <span>Base: {pct(domanda.riepilogo.tasso_cancellazione_pct)}</span>
                    <span>+6 pp</span>
                  </div>
                </label>
              </div>

              {simulated && (
                <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-900 p-4 text-white">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      Ricavo simulato
                    </p>
                    <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                      {eurCompact.format(simulated.simRevenue)}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        simulated.deltaRevenue >= 0 ? "text-teal-300" : "text-rose-300"
                      }`}
                    >
                      {simulated.deltaRevenue >= 0 ? "+" : ""}
                      {eurCompact.format(simulated.deltaRevenue)} ({pct(simulated.deltaPct)})
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      ADR simulato
                    </p>
                    <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                      {eur.format(simulated.simAdr)}
                    </p>
                    <p className="text-xs text-slate-400">da {eur.format(simulated.baseAdr)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      RevPAR stimato
                    </p>
                    <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                      {eur.format(simulated.simRevpar)}
                    </p>
                    <p className="text-xs text-slate-400">{currentUnits} unità</p>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Profilo Lead-Time & Cancellazioni
                  </h2>
                  <p className="text-xs text-slate-500">
                    Media periodo attuale:{" "}
                    <strong>{domanda.riepilogo.lead_time_medio_giorni ?? "—"} giorni</strong> ·
                    Soggiorno medio: <strong>{domanda.riepilogo.notti_medie ?? "—"} notti</strong>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Bucket sotto: curva didattica illustrativa, non calcolata dai dati del periodo.
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Domanda
                </span>
              </div>

              <div className="space-y-2">
                {LEAD_TIME_RISK_BUCKETS.map((b, i) => (
                  <div
                    key={b.bucket}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${coloreRischio(i)}`}
                      />
                      <span className="font-mono font-bold text-slate-800">{b.bucket}</span>
                      <span className="text-slate-600">{b.label}</span>
                    </div>
                    <span className="text-[11px] text-slate-400">{b.note}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
