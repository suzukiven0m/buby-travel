import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ApiError, getReputazioneScope, getSentimentCategorie, listRecensioni } from "../api/client";
import { erroreIntervallo } from "../lib/intervallo";
import type { Recensione, ReputazioneKpi, SentimentCategoria, Struttura } from "../api/types";
import { IconAlert, IconLake, IconMountain, IconSearch, IconSparkles } from "../components/Icons";
import { ScopeSelect } from "../components/ScopeSelect";
import { AI_TRIAGE_REFERENCE } from "../data/corpusInsights";
import { CANONICAL_STRUTTURE, getAreaByStrutturaId, getScopeLabel } from "../data/properties";

const SENTIMENT_STYLE: Record<string, string> = {
  positivo: "bg-emerald-100 text-emerald-800",
  neutro: "bg-slate-100 text-slate-600",
  negativo: "bg-red-100 text-red-800",
};

export default function Reputazione({
  strutture,
  scope,
  onChangeScope,
  dal,
  al,
  setDal,
  setAl,
}: {
  strutture: Struttura[];
  scope: string;
  onChangeScope: (next: string) => void;
  dal: string;
  al: string;
  setDal: (v: string) => void;
  setAl: (v: string) => void;
}) {
  const [kpi, setKpi] = useState<ReputazioneKpi | null>(null);
  const [lagoKpi, setLagoKpi] = useState<ReputazioneKpi | null>(null);
  const [montagnaKpi, setMontagnaKpi] = useState<ReputazioneKpi | null>(null);
  const [recensioni, setRecensioni] = useState<Recensione[]>([]);
  const [categorie, setCategorie] = useState<SentimentCategoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [piattaformaFilter, setPiattaformaFilter] = useState("");
  const [scoreFilter, setScoreFilter] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");

  const list = strutture.length ? strutture : CANONICAL_STRUTTURE;

  useEffect(() => {
    const errIntervallo = erroreIntervallo(dal, al);
    if (errIntervallo) {
      setLoading(false);
      setError(errIntervallo);
      setKpi(null);
      setLagoKpi(null);
      setMontagnaKpi(null);
      setRecensioni([]);
      setCategorie([]);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      getReputazioneScope({ scope, dal, al, granularita: "mese" }),
      getReputazioneScope({ scope: "area:lago", dal, al, granularita: "mese" }),
      getReputazioneScope({ scope: "area:montagna", dal, al, granularita: "mese" }),
      listRecensioni({ scope, dal, al, page: 1, page_size: 200 }),
      getSentimentCategorie({ scope }),
    ])
      .then(([main, lago, mont, revs, cats]) => {
        if (!active) return;
        setKpi(main);
        setLagoKpi(lago);
        setMontagnaKpi(mont);
        setRecensioni(revs.risultati);
        setCategorie(cats);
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
  }, [scope, dal, al]);

  const filteredReviews = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const res = recensioni.filter((r) => {
      if (piattaformaFilter && r.piattaforma.toLowerCase() !== piattaformaFilter.toLowerCase()) {
        return false;
      }
      if (scoreFilter === "high" && (r.voto_10 ?? 0) < 8) return false;
      if (scoreFilter === "mid" && ((r.voto_10 ?? 0) < 5 || (r.voto_10 ?? 0) >= 8)) return false;
      if (scoreFilter === "low" && (r.voto_10 ?? 10) >= 5) return false;
      if (!q) return true;
      return (
        (r.titolo ?? "").toLowerCase().includes(q) ||
        (r.testo ?? "").toLowerCase().includes(q) ||
        r.struttura.toLowerCase().includes(q)
      );
    });

    res.sort((a, b) => {
      if (sortBy === "highest") return (b.voto_10 ?? 0) - (a.voto_10 ?? 0);
      if (sortBy === "lowest") return (a.voto_10 ?? 10) - (b.voto_10 ?? 10);
      return b.data_recensione.localeCompare(a.data_recensione);
    });
    return res;
  }, [recensioni, searchText, piattaformaFilter, scoreFilter, sortBy]);

  const categorieAggregate = useMemo(() => {
    const map = new Map<string, { categoria: string; positive: number; neutre: number; negative: number; citazioni: number }>();
    for (const c of categorie) {
      const prev = map.get(c.categoria) ?? { categoria: c.categoria, positive: 0, neutre: 0, negative: 0, citazioni: 0 };
      prev.positive += c.positive;
      prev.neutre += c.neutre;
      prev.negative += c.negative;
      prev.citazioni += c.citazioni;
      map.set(c.categoria, prev);
    }
    return [...map.values()].sort((a, b) => b.citazioni - a.citazioni);
  }, [categorie]);

  const hasReviews = (kpi?.riepilogo.num_recensioni ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Header filtri */}
      <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <IconSparkles size={15} />
            </span>
            <h2 className="text-sm font-bold text-slate-900">
              Reputazione & Explorer Recensioni ({getScopeLabel(scope, list)})
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Dati reali da <code className="font-mono">/api/kpi/reputazione</code> e{" "}
            <code className="font-mono">/api/recensioni</code> · Scala unificata 0–10.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          <ScopeSelect value={scope} onChange={onChangeScope} strutture={list} />
          <input
            type="date"
            aria-label="Data inizio recensioni"
            value={dal}
            onChange={(e) => setDal(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
          />
          <input
            type="date"
            aria-label="Data fine recensioni"
            value={al}
            onChange={(e) => setAl(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
          />
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      )}

      {!loading && kpi && (
        <>
          {/* Nota stato DW demo / AI */}
          {!hasReviews && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
              <p className="font-bold">
                Il DW demo attuale contiene 0 recensioni nel periodo ({dal} → {al}).
              </p>
              <p className="mt-1 leading-relaxed text-amber-800">
                Appena il team Dati carica <code className="font-mono">recensioni.csv</code> con{" "}
                <code className="font-mono">id_prenotazione</code> e collega{" "}
                <code className="font-mono">{AI_TRIAGE_REFERENCE.schema}</code>, questa sezione si
                popolerà automaticamente con distribuzione voti, trend e sentiment per tutte e 6 le
                strutture (S01–S06).
              </p>
            </div>
          )}

          {/* KPI Summary */}
          <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Recensioni totali
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {kpi.riepilogo.num_recensioni.toLocaleString("it-IT")}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {kpi.riepilogo.num_con_voto} con voto numerico
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Voto Medio (/10)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-teal-700">
                {kpi.riepilogo.voto_medio === null ? "—" : kpi.riepilogo.voto_medio.toFixed(2)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Media normalizzata 0–10</p>
            </div>

            <div className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4 shadow-xs">
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                <IconLake size={13} /> Area Lago (3)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-teal-900">
                {lagoKpi?.riepilogo.voto_medio !== null && lagoKpi?.riepilogo.voto_medio !== undefined
                  ? lagoKpi.riepilogo.voto_medio.toFixed(2)
                  : "—"}
              </p>
              <p className="mt-1 text-[11px] text-teal-700/80">
                {lagoKpi?.riepilogo.num_recensioni ?? 0} recensioni (S01–S03)
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-xs">
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                <IconMountain size={13} /> Area Montagna (3)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-amber-900">
                {montagnaKpi?.riepilogo.voto_medio !== null &&
                montagnaKpi?.riepilogo.voto_medio !== undefined
                  ? montagnaKpi.riepilogo.voto_medio.toFixed(2)
                  : "—"}
              </p>
              <p className="mt-1 text-[11px] text-amber-700/80">
                {montagnaKpi?.riepilogo.num_recensioni ?? 0} recensioni (S04–S06)
              </p>
            </div>
          </section>

          {/* Distribuzione fasce & Trend */}
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
              <h3 className="text-sm font-bold text-slate-900">Distribuzione Voti (Fasce /10)</h3>
              <p className="mb-3 text-xs text-slate-500">Fasce 0–2, 2–4, 4–6, 6–8, 8–10</p>
              <div className="h-56">
                {kpi.fasce.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                    Nessuna fascia disponibile (0 recensioni).
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={kpi.fasce}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="fascia" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="num_recensioni" name="Recensioni" isAnimationActive={false} fill="#0d9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
              <h3 className="text-sm font-bold text-slate-900">Trend Mensile & Voto Medio</h3>
              <p className="mb-3 text-xs text-slate-500">Volume recensioni e media nel tempo</p>
              <div className="h-56">
                {kpi.serie.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                    Nessuna serie temporale disponibile (0 recensioni).
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={kpi.serie}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="periodo" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar yAxisId="left" dataKey="num_recensioni" name="Recensioni" isAnimationActive={false} fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                      <Line yAxisId="right" type="monotone" dataKey="voto_medio" name="Voto medio" isAnimationActive={false} stroke="#0d9488" strokeWidth={2.5} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          {/* Breakdown per struttura (6) e per piattaforma */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Riepilogo per Struttura (S01–S06)</h3>
              <div className="mt-3 space-y-2">
                {list.map((s) => {
                  const row = kpi.per_struttura.find((x) => x.id_struttura === s.id_struttura);
                  const isLago = s.area.toLowerCase() === "lago";
                  return (
                    <div
                      key={s.id_struttura}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            isLago ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {s.id_struttura}
                        </span>
                        <span className="font-semibold text-slate-800">{s.nome}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-slate-500">{row?.num_recensioni ?? 0} rec.</span>
                        <span className="font-bold text-slate-900">
                          {row?.voto_medio !== null && row?.voto_medio !== undefined
                            ? `${row.voto_medio.toFixed(2)}/10`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Triage AI & Piattaforme</h3>
              <p className="mt-1 text-xs text-slate-500">
                Categorie previste dal modulo AI (<code className="font-mono">ai/README.md</code>):
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {AI_TRIAGE_REFERENCE.categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    {cat}
                  </span>
                ))}
              </div>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Piattaforme rilevate nel DW
                </p>
                {kpi.per_piattaforma.length === 0 ? (
                  <p className="text-xs text-slate-400">Nessuna piattaforma ancora caricata.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {kpi.per_piattaforma.map((p) => (
                      <div key={p.piattaforma} className="flex justify-between">
                        <span className="font-medium text-slate-700">{p.piattaforma}</span>
                        <span className="font-mono text-slate-600">
                          {p.num_recensioni} · {p.voto_medio === null ? "—" : `${p.voto_medio}/10`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Sentiment per categoria (vista v_sentiment_categorie) */}
          {categorieAggregate.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Sentiment per Categoria</h3>
              <p className="mb-3 text-xs text-slate-500">
                Cosa piace e cosa no, dalle citazioni delle recensioni (positive / neutre / negative).
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categorieAggregate}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="categoria" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="positive" name="Positive" stackId="s" fill="#10b981" isAnimationActive={false} />
                    <Bar dataKey="neutre" name="Neutre" stackId="s" fill="#cbd5e1" isAnimationActive={false} />
                    <Bar dataKey="negative" name="Negative" stackId="s" fill="#ef4444" isAnimationActive={false} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Explorer recensioni */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Explorer Recensioni</h3>
                <p className="text-xs text-slate-500">
                  {filteredReviews.length} recensioni visualizzate
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <IconSearch
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Cerca nel testo o struttura…"
                    className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>
                <input
                  type="text"
                  value={piattaformaFilter}
                  onChange={(e) => setPiattaformaFilter(e.target.value)}
                  placeholder="Piattaforma…"
                  className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-teal-600 focus:bg-white"
                />
                <select
                  aria-label="Filtro voto"
                  value={scoreFilter}
                  onChange={(e) => setScoreFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none"
                >
                  <option value="">Tutti i voti</option>
                  <option value="high">Alti (≥ 8/10)</option>
                  <option value="mid">Medi (5–7.9)</option>
                  <option value="low">Bassi (&lt; 5/10)</option>
                </select>
                <select
                  aria-label="Ordina recensioni"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "newest" | "highest" | "lowest")}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none"
                >
                  <option value="newest">Più recenti</option>
                  <option value="highest">Voto più alto</option>
                  <option value="lowest">Voto più basso</option>
                </select>
              </div>
            </div>

            {filteredReviews.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Nessuna recensione trovata con i filtri attuali.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {filteredReviews.slice(0, 40).map((r) => {
                  const isLago = getAreaByStrutturaId(r.id_struttura, list) === "lago";
                  return (
                    <article
                      key={r.id_recensione}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isLago ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {r.id_struttura} · {r.struttura}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {r.voto_10 === null ? "s.v." : `${r.voto_10.toFixed(1)}/10`}
                        </span>
                      </div>
                      <h4 className="mt-2 text-xs font-bold text-slate-900">
                        {r.titolo ?? "Recensione senza titolo"}
                      </h4>
                      <p className="mt-1 line-clamp-3 text-xs text-slate-600">
                        {r.testo ?? "—"}
                      </p>
                      {r.sentiment && (
                        <div className="mt-2 flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              SENTIMENT_STYLE[r.sentiment] ?? "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {r.sentiment}
                          </span>
                          {r.sentiment_confidenza !== null && (
                            <span className="font-mono text-[10px] text-slate-400">
                              {(r.sentiment_confidenza * 100).toFixed(0)}%
                            </span>
                          )}
                          {r.sentiment_concordano === false && (
                            <span className="text-[10px] text-amber-600" title="Frasi e testo intero discordano: da ricontrollare">
                              ⚠
                            </span>
                          )}
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                        <span>{r.piattaforma}</span>
                        <span className="font-mono">{r.data_recensione}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
