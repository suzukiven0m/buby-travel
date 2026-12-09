import { useEffect, useMemo, useState } from "react";
import { ApiError, getCanali, listPrenotazioni } from "../api/client";
import { erroreIntervallo } from "../lib/intervallo";
import type { Canale, Pagina, Prenotazione, Struttura } from "../api/types";
import { IconAlert, IconDownload, IconSearch, IconX } from "../components/Icons";
import { ScopeSelect } from "../components/ScopeSelect";
import {
  CANONICAL_STRUTTURE,
  getAreaByStrutturaId,
  getStrutturaNome,
} from "../data/properties";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const STATI = ["confermata", "cancellata", "no-show"] as const;

export default function Ricerca({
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
  const [stato, setStato] = useState("");
  const [canale, setCanale] = useState("");
  const [tipologia, setTipologia] = useState("");
  const [page, setPage] = useState(1);

  const [canali, setCanali] = useState<Canale[]>([]);
  const [result, setResult] = useState<Pagina<Prenotazione> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Prenotazione | null>(null);

  const list = strutture.length ? strutture : CANONICAL_STRUTTURE;

  useEffect(() => {
    getCanali()
      .then(setCanali)
      .catch(() => setCanali([]));
  }, []);

  useEffect(() => {
    const errIntervallo = erroreIntervallo(dal, al);
    if (errIntervallo) {
      setLoading(false);
      setError(errIntervallo);
      setResult(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);

    listPrenotazioni({
      scope,
      dal,
      al,
      stato: stato || undefined,
      canale: canale || undefined,
      tipologia: tipologia.trim() || undefined,
      page,
      page_size: 50,
    })
      .then((res) => {
        if (active) setResult(res);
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
  }, [scope, dal, al, stato, canale, tipologia, page]);

  const pageStats = useMemo(() => {
    if (!result || result.risultati.length === 0) return null;
    const rows = result.risultati;
    const valid = rows.filter((b) => !b.cancellata);
    const totalRev = valid.reduce((s, b) => s + b.importo_totale_eur, 0);
    const avgAdr =
      valid.length > 0
        ? valid.reduce((s, b) => s + b.prezzo_medio_notte_eur, 0) / valid.length
        : 0;
    const avgLead = rows.reduce((s, b) => s + b.lead_time_giorni, 0) / rows.length;
    const cancelRate = ((rows.length - valid.length) / rows.length) * 100;
    return { totalRev, avgAdr, avgLead, cancelRate };
  }, [result]);

  function exportCsv() {
    if (!result) return;
    const headers = [
      "id_prenotazione",
      "id_struttura",
      "struttura",
      "check_in",
      "check_out",
      "notti",
      "stato",
      "canale",
      "tipologia",
      "codice_trattamento",
      "codice_paese",
      "lead_time_giorni",
      "prezzo_medio_notte_eur",
      "importo_totale_eur",
    ];
    // virgolette interne raddoppiate secondo RFC 4180, altrimenti il CSV si rompe
    const csvQuoted = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      headers.join(","),
      ...result.risultati.map((b) =>
        [
          b.id_prenotazione,
          b.id_struttura,
          csvQuoted(getStrutturaNome(b.id_struttura, list)),
          b.check_in,
          b.check_out,
          b.notti,
          b.stato,
          csvQuoted(b.canale),
          csvQuoted(b.tipologia),
          b.codice_trattamento,
          b.codice_paese,
          b.lead_time_giorni,
          b.prezzo_medio_notte_eur.toFixed(2),
          b.importo_totale_eur.toFixed(2),
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `prenotazioni_buby_p${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = result ? Math.max(1, Math.ceil(result.totale / result.page_size)) : 1;

  return (
    <div className="space-y-6">
      {/* Barra filtri */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
              <IconSearch size={14} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Booking Intelligence · 6 Strutture (S01–S06)
              </h2>
              <p className="text-xs text-slate-500">
                Dati live da <code className="font-mono">/api/prenotazioni</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!result || result.risultati.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white disabled:opacity-40"
          >
            <IconDownload size={14} />
            Esporta CSV pagina
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
              Struttura / Area
            </span>
            <ScopeSelect
              value={scope}
              onChange={(v) => {
                onChangeScope(v);
                setPage(1);
              }}
              strutture={list}
            />
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
              Check-in dal
            </span>
            <input
              type="date"
              value={dal}
              onChange={(e) => {
                setDal(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs outline-none focus:border-teal-600 focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
              Check-in al
            </span>
            <input
              type="date"
              value={al}
              onChange={(e) => {
                setAl(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs outline-none focus:border-teal-600 focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
              Stato
            </span>
            <select
              value={stato}
              onChange={(e) => {
                setStato(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium outline-none focus:border-teal-600 focus:bg-white"
            >
              <option value="">Tutti gli stati</option>
              {STATI.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
              Canale
            </span>
            <select
              value={canale}
              onChange={(e) => {
                setCanale(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium outline-none focus:border-teal-600 focus:bg-white"
            >
              <option value="">Tutti i canali</option>
              {canali.map((c) => (
                <option key={c.canale} value={c.canale}>
                  {c.canale}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
              Tipologia camera
            </span>
            <input
              type="text"
              value={tipologia}
              placeholder="es. Doppia, Suite…"
              onChange={(e) => {
                setTipologia(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs outline-none focus:border-teal-600 focus:bg-white"
            />
          </label>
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

      {pageStats && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Ricavo pagina (valide)
            </p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              {eur.format(pageStats.totalRev)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Prezzo medio / notte
            </p>
            <p className="mt-1 font-mono text-base font-bold text-teal-700">
              {eur.format(pageStats.avgAdr)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">Lead-time medio</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">
              {pageStats.avgLead.toFixed(1)} giorni
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Cancellazioni in pagina
            </p>
            <p className="mt-1 font-mono text-base font-bold text-rose-600">
              {pageStats.cancelRate.toFixed(1)}%
            </p>
          </div>
        </section>
      )}

      {loading && (
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white/70" />
      )}

      {!loading && result && (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Struttura</th>
                    <th className="px-4 py-3">Check-in</th>
                    <th className="px-4 py-3">Notti</th>
                    <th className="px-4 py-3">Stato</th>
                    <th className="px-4 py-3">Canale</th>
                    <th className="px-4 py-3">Paese</th>
                    <th className="px-4 py-3 text-right">Lead</th>
                    <th className="px-4 py-3 text-right">€/Notte</th>
                    <th className="px-4 py-3 text-right">Totale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.risultati.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                        Nessuna prenotazione trovata con i filtri selezionati.
                      </td>
                    </tr>
                  ) : (
                    result.risultati.map((b) => {
                      const isLago = getAreaByStrutturaId(b.id_struttura, list) === "lago";
                      return (
                        <tr
                          key={b.id_prenotazione}
                          onClick={() => setSelectedBooking(b)}
                          className="cursor-pointer transition hover:bg-slate-50"
                        >
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">
                            {b.id_prenotazione}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`mr-1.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                isLago
                                  ? "bg-teal-100 text-teal-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {b.id_struttura}
                            </span>
                            <span className="font-medium text-slate-800">
                              {getStrutturaNome(b.id_struttura, list)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-700">{b.check_in}</td>
                          <td className="px-4 py-2.5 font-mono">{b.notti}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                b.cancellata
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {b.stato}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">{b.canale}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">
                            {b.codice_paese}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                            {b.lead_time_giorni}g
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                            {eur.format(b.prezzo_medio_notte_eur)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                            {eur.format(b.importo_totale_eur)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              {result.totale.toLocaleString("it-IT")} prenotazioni totali · pagina{" "}
              <strong>{page}</strong> di <strong>{totalPages}</strong> (clicca una riga per i
              dettagli)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                ‹ Prec.
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Succ. ›
              </button>
            </div>
          </div>
        </>
      )}

      {/* Slide-over dettaglio prenotazione */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBooking(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setSelectedBooking(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Dettaglio prenotazione ${selectedBooking.id_prenotazione}`}
          tabIndex={-1}
        >
          <div
            className="animate-enter flex h-full w-full max-w-md flex-col justify-between bg-white p-6 shadow-2xl"
          >
            <div className="space-y-5 overflow-y-auto">
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="font-mono text-xs text-slate-400">
                    {selectedBooking.id_prenotazione}
                  </span>
                  <h3 className="mt-0.5 text-lg font-bold text-slate-900">
                    {selectedBooking.id_struttura} ·{" "}
                    {getStrutturaNome(selectedBooking.id_struttura, list)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <IconX size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">Check-in</p>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {selectedBooking.check_in}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Importo totale
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold text-teal-700">
                    {eur.format(selectedBooking.importo_totale_eur)}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 text-xs">
                {[
                  ["Stato", selectedBooking.stato],
                  ["Check-out", selectedBooking.check_out],
                  ["Notti", `${selectedBooking.notti} notti`],
                  ["Tipologia camera", selectedBooking.tipologia],
                  ["Prezzo medio / notte", eur.format(selectedBooking.prezzo_medio_notte_eur)],
                  ["Ospiti totali", String(selectedBooking.totale_ospiti)],
                  ["Paese", selectedBooking.codice_paese],
                  ["Trattamento", selectedBooking.codice_trattamento],
                  ["Canale", selectedBooking.canale],
                  ["Codice promo", selectedBooking.codice_promo ?? "Nessuno"],
                  ["Lead time", `${selectedBooking.lead_time_giorni} giorni`],
                  ["Data prenotazione", selectedBooking.data_prenotazione],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-semibold text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <button
              type="button"
              onClick={() => setSelectedBooking(null)}
              className="mt-4 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Chiudi scheda
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
