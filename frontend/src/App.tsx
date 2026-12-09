import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { getStrutture, type Granularita } from "./api/client";
import type { Struttura } from "./api/types";
import { CommandPalette } from "./components/CommandPalette";
import type { AppTab } from "./components/CommandPalette";
import { DisclosuresModal } from "./components/DisclosuresModal";
import {
  IconCommand,
  IconDashboard,
  IconInbox,
  IconInfo,
  IconLogOut,
  IconSearch,
  IconSparkles,
} from "./components/Icons";
import { CANONICAL_STRUTTURE } from "./data/properties";
import { DEFAULT_FROM, DEFAULT_TO } from "./lib/intervallo";
import { ROLE_LABELS } from "./session";
import type { Session } from "./session";

// Code-splitting (fix #3): ogni sezione è un chunk caricato on-demand.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Reputazione = lazy(() => import("./pages/Reputazione"));
const Ricerca = lazy(() => import("./pages/Ricerca"));

const TABS: Array<{ id: AppTab; label: string; subtitle: string }> = [
  { id: "dashboard", label: "Command Center", subtitle: "KPI 6 strutture, aree & simulatore" },
  { id: "reputazione", label: "Reputazione AI", subtitle: "Voti /10, fasce, piattaforme ed explorer" },
  { id: "ricerca", label: "Booking Intelligence", subtitle: "Ricerca prenotazioni, filtri & CSV" },
  { id: "inbox", label: "Smart Inbox HITL", subtitle: "Triage richieste & bozze con approvazione" },
];

// Routing URL (fix #1): ogni sezione ha un percorso condivisibile e navigabile col browser.
const TAB_PATHS: Record<AppTab, string> = {
  dashboard: "/",
  reputazione: "/reputazione",
  ricerca: "/ricerca",
  inbox: "/inbox",
};

function tabDaPercorso(path: string): AppTab {
  const p = path.replace(/\/+$/, "") || "/";
  return (Object.keys(TAB_PATHS) as AppTab[]).find((t) => TAB_PATHS[t] === p) ?? "dashboard";
}

function useTabRoute(): [AppTab, (t: AppTab) => void] {
  const [tab, setTabState] = useState<AppTab>(() => tabDaPercorso(window.location.pathname));
  useEffect(() => {
    const onPop = () => setTabState(tabDaPercorso(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const setTab = useCallback((t: AppTab) => {
    if (t !== tabDaPercorso(window.location.pathname)) {
      window.history.pushState({}, "", TAB_PATHS[t]);
    }
    setTabState(t);
  }, []);
  return [tab, setTab];
}

export default function App({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [tab, setTab] = useTabRoute();
  const [strutture, setStrutture] = useState<Struttura[]>(CANONICAL_STRUTTURE);
  const [struttureLocali, setStruttureLocali] = useState(false);
  const [scope, setScope] = useState("");
  // Periodo condiviso fra le sezioni: sopravvive al cambio scheda (fix #2).
  const [dal, setDal] = useState(DEFAULT_FROM);
  const [al, setAl] = useState(DEFAULT_TO);
  const [granularita, setGranularita] = useState<Granularita>("mese");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [disclosuresOpen, setDisclosuresOpen] = useState(false);

  useEffect(() => {
    getStrutture()
      .then((list) => {
        if (list.length) setStrutture(list);
        else setStruttureLocali(true);
      })
      .catch(() => {
        // Mantiene CANONICAL_STRUTTURE (6 strutture da pipeline/data/strutture.csv)
        setStruttureLocali(true);
      });
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function tabIcon(id: AppTab) {
    if (id === "dashboard") return <IconDashboard size={16} />;
    if (id === "reputazione") return <IconSparkles size={16} />;
    if (id === "ricerca") return <IconSearch size={16} />;
    return <IconInbox size={16} />;
  }

  const activeTabMeta = TABS.find((t) => t.id === tab)!;

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F5F1] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-teal-400 shadow-xs">
              <IconSparkles size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-950 sm:text-lg">
                  Buby Travel
                </h1>
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-700">
                  6 strutture
                </span>
                {session.demoMode && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    Auth demo
                  </span>
                )}
                {struttureLocali && (
                  <span
                    className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                    title="Backend non raggiungibile: elenco strutture dal file canonico locale"
                  >
                    Strutture locali
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {activeTabMeta.label} · {activeTabMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-white"
            >
              <IconCommand size={14} className="text-slate-400" />
              <span className="hidden sm:inline">Comando rapido</span>
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setDisclosuresOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <IconInfo size={14} className="text-teal-600" />
              <span className="hidden md:inline">Limiti & Contratto</span>
            </button>

            <div className="hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-xs">
              <span className="max-w-[140px] truncate font-medium text-slate-700">
                {session.email}
              </span>
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                {ROLE_LABELS[session.role] ?? session.role}
              </span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              title="Esci"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <IconLogOut size={14} />
              <span className="hidden sm:inline">Esci</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Sezioni Control Room"
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2.5 sm:px-6"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? "bg-slate-950 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className={active ? "text-teal-400" : "text-slate-400"}>
                  {tabIcon(t.id)}
                </span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div key={tab} className="animate-enter">
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                Caricamento sezione…
              </div>
            }
          >
          {tab === "dashboard" && (
            <Dashboard
              strutture={strutture}
              scope={scope}
              onChangeScope={setScope}
              dal={dal}
              al={al}
              setDal={setDal}
              setAl={setAl}
              granularita={granularita}
              setGranularita={setGranularita}
            />
          )}
          {tab === "reputazione" && (
            <Reputazione
              strutture={strutture}
              scope={scope}
              onChangeScope={setScope}
              dal={dal}
              al={al}
              setDal={setDal}
              setAl={setAl}
            />
          )}
          {tab === "ricerca" && (
            <Ricerca
              strutture={strutture}
              scope={scope}
              onChangeScope={setScope}
              dal={dal}
              al={al}
              setDal={setDal}
              setAl={setAl}
            />
          )}
          {tab === "inbox" && (
            <Inbox
              session={session}
              strutture={strutture}
              scope={scope}
              onChangeScope={setScope}
            />
          )}
          </Suspense>
        </div>
      </main>

      <footer className="border-t border-slate-200/70 bg-white/60 py-3 text-center text-[11px] text-slate-400">
        Buby Travel Control Room · 3 Strutture Lago (S01–S03) + 3 Strutture Montagna (S04–S06) ·
        Premi <kbd className="font-mono text-slate-500">Ctrl+K</kbd> per navigazione rapida
      </footer>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setTab}
        onSelectProperty={setScope}
        onOpenDisclosures={() => setDisclosuresOpen(true)}
        strutture={strutture}
      />
      <DisclosuresModal open={disclosuresOpen} onClose={() => setDisclosuresOpen(false)} />
    </div>
  );
}
