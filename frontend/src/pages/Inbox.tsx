import { useEffect, useMemo, useState } from "react";
import { ApiError, listGuestRequests, patchGuestRequest } from "../api/client";
import type { GuestRequest, Struttura } from "../api/types";
import {
  IconAlert,
  IconCheck,
  IconSearch,
  IconSend,
  IconShield,
  IconSparkles,
} from "../components/Icons";
import { ScopeSelect } from "../components/ScopeSelect";
import { CANONICAL_STRUTTURE, getStrutturaNome } from "../data/properties";
import type { Session } from "../session";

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

function StatusBadge({ status }: { status: GuestRequest["status"] }) {
  const styles: Record<GuestRequest["status"], string> = {
    new: "bg-sky-100 text-sky-800",
    draft: "bg-amber-100 text-amber-800",
    sent: "bg-emerald-100 text-emerald-800",
  };
  const labels: Record<GuestRequest["status"], string> = {
    new: "Nuova",
    draft: "Bozza pronta",
    sent: "Inviata",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

export default function Inbox({
  session,
  strutture,
  scope,
  onChangeScope,
}: {
  session: Session;
  strutture: Struttura[];
  scope: string;
  onChangeScope: (next: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<"" | "new" | "draft" | "sent">("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");

  const [items, setItems] = useState<GuestRequest[]>([]);
  const [isDemoFallback, setIsDemoFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selected, setSelected] = useState<GuestRequest | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const list = strutture.length ? strutture : CANONICAL_STRUTTURE;
  const isPropertyManager = session.role === "property_manager";
  // Provenienza onesta: richieste presenti ma classificate dal mock del tutorial
  // (finché non gira il batch col sentiment reale). Distinto dal fallback demo (404).
  const isMockTriage =
    !isDemoFallback && items.some((i) => i.classificatore && i.classificatore !== "sentiment-reale");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError(null);

    listGuestRequests({
      scope,
      status: statusFilter || undefined,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data);
        setIsDemoFallback(res.isDemoFallback);
        setSelected((prev) => {
          if (!prev) return res.data[0] ?? null;
          return res.data.find((x) => x.id === prev.id) ?? res.data[0] ?? null;
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setListError(err instanceof ApiError ? err.message : "Errore caricamento richieste.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [scope, statusFilter]);

  useEffect(() => {
    setEditDraft(selected?.draft_reply ?? "");
    setActionError(null);
    setActionSuccess(null);
  }, [selected]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((r) => {
      if (categoryFilter && (r.category ?? "altro") !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.body.toLowerCase().includes(q) ||
        getStrutturaNome(r.id_struttura, list).toLowerCase().includes(q) ||
        r.id_struttura.toLowerCase().includes(q)
      );
    });
  }, [items, categoryFilter, searchQuery, list]);

  async function handleUpdate(nextStatus: "draft" | "sent") {
    if (!selected) return;
    setSaving(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const { item } = await patchGuestRequest(selected.id, {
        draft_reply: editDraft,
        status: nextStatus,
      });
      setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
      setSelected(item);
      setActionSuccess(
        nextStatus === "sent"
          ? "Risposta approvata e contrassegnata come inviata."
          : "Bozza salvata con successo.",
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Operazione non riuscita.");
    } finally {
      setSaving(false);
    }
  }

  function applySuggestedTemplate() {
    if (!selected) return;
    const propName = getStrutturaNome(selected.id_struttura, list);
    const meta = CATEGORY_META[selected.category ?? "altro"] ?? CATEGORY_META.altro;
    setEditDraft(meta.template(propName));
  }

  return (
    <div className="space-y-5">
      {isDemoFallback && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <IconSparkles size={15} className="text-amber-700" />
            <span>
              <strong>Modalità dimostrativa sulle 6 strutture (S01–S06):</strong> il triage AI non è
              ancora stato eseguito (schema/tabella assenti): l'endpoint{" "}
              <code className="font-mono">/api/guest-requests</code> risponde 404 finché non gira{" "}
              <code className="font-mono">ai/classifica.py</code>.
            </span>
          </div>
          <span className="rounded-full bg-amber-200/70 px-2.5 py-0.5 text-[10px] font-bold">
            HITL Ready
          </span>
        </div>
      )}

      {isMockTriage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <IconSparkles size={15} className="text-amber-700" />
            <span>
              <strong>Classificazione dimostrativa:</strong> queste richieste sono le email demo del
              tutorial, classificate dal mock keyword. Il sentiment reale arriva col batch via Space
              (<code className="font-mono">ai/classifica.py</code>): finché non gira, la classificazione
              è dimostrativa.
            </span>
          </div>
          <span className="rounded-full bg-amber-200/70 px-2.5 py-0.5 text-[10px] font-bold">
            mock
          </span>
        </div>
      )}

      {/* Filtri */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="grid flex-1 gap-2.5 sm:grid-cols-4">
          <ScopeSelect value={scope} onChange={onChangeScope} strutture={list} />

          <select
            aria-label="Stato richiesta"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | "new" | "draft" | "sent")}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium outline-none focus:border-teal-600 focus:bg-white"
          >
            <option value="">Tutti gli stati</option>
            <option value="new">Nuove</option>
            <option value="draft">Bozza pronta</option>
            <option value="sent">Inviate</option>
          </select>

          <select
            aria-label="Categoria richiesta"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium outline-none focus:border-teal-600 focus:bg-white"
          >
            <option value="">Tutte le categorie</option>
            {Object.entries(CATEGORY_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>

          <div className="relative">
            <IconSearch
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca nel messaggio…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs outline-none focus:border-teal-600 focus:bg-white"
            />
          </div>
        </div>
      </section>

      {listError && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <IconAlert size={18} />
          <span>{listError}</span>
        </div>
      )}

      {/* Split Pane */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Lista sinistra */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-5">
          <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold text-slate-700">
            Richieste ospiti ({filteredItems.length})
          </div>
          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Caricamento…</div>
            ) : filteredItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nessuna richiesta corrispondente ai filtri.
              </div>
            ) : (
              filteredItems.map((r) => {
                const active = selected?.id === r.id;
                const cat = CATEGORY_META[r.category ?? "altro"] ?? CATEGORY_META.altro;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelected(r)}
                    className={`w-full px-4 py-3.5 text-left transition ${
                      active ? "bg-teal-50/60" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-800">
                        {r.id_struttura} · {getStrutturaNome(r.id_struttura, list)}
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">{r.body}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${cat.badge}`}>
                        {cat.label}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {r.urgenza === 2 ? "Urgenza Alta · " : ""}
                        {r.received_at.slice(0, 10)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Dettaglio destra */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          {!selected ? (
            <div className="flex h-80 items-center justify-center text-xs text-slate-400">
              Seleziona una richiesta dalla lista a sinistra.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="font-mono text-xs text-slate-400">Richiesta #{selected.id}</span>
                  <h3 className="text-base font-bold text-slate-900">
                    {selected.id_struttura} · {getStrutturaNome(selected.id_struttura, list)}
                  </h3>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Messaggio originale dell&apos;ospite ({selected.received_at.replace("T", " ").slice(0, 16)})
                </p>
                <p className="text-sm leading-relaxed text-slate-800">{selected.body}</p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="hitl-draft"
                    className="text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    Bozza risposta (Human-in-the-Loop)
                  </label>
                  <button
                    type="button"
                    disabled={isPropertyManager}
                    onClick={applySuggestedTemplate}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-40"
                  >
                    <IconSparkles size={12} />
                    Genera bozza suggerita
                  </button>
                </div>

                <textarea
                  id="hitl-draft"
                  rows={6}
                  disabled={isPropertyManager}
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  placeholder="Scrivi o genera una bozza di risposta da approvare…"
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:bg-slate-50"
                />
              </div>

              {isPropertyManager && (
                <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <IconShield size={14} />
                  Il profilo Property Manager è in sola lettura (solo Admin e Manager possono
                  salvare/inviare bozze).
                </p>
              )}

              {actionError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {actionError}
                </p>
              )}

              {actionSuccess && (
                <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <IconCheck size={14} />
                  {actionSuccess}
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving || isPropertyManager || !editDraft.trim()}
                  onClick={() => handleUpdate("draft")}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  Salva bozza
                </button>
                <button
                  type="button"
                  disabled={saving || isPropertyManager || !editDraft.trim()}
                  onClick={() => handleUpdate("sent")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
                >
                  <IconSend size={13} />
                  Approva e Invia
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
