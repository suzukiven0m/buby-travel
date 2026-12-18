import { IconShield, IconX } from "./Icons";

export function DisclosuresModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const items = [
    {
      code: "6 Strutture · Pipeline",
      title: "3 Strutture Lago (86 u.) + 3 Strutture Montagna (76 u.)",
      body: "Lago: S01 Hotel Riva del Lago (36), S02 Hotel Belvedere (30), S03 Residence Le Palme (20). Montagna: S04 Hotel Cime Bianche (32), S05 Chalet Alpino (18), S06 Hotel Monte Rosa (26). Totale portafoglio: 162 unità.",
    },
    {
      code: "DW · buby_travel_dw",
      title: "KPI reali calcolati su dati ETL multi-DB",
      body: "Occupazione, ADR e RevPAR sono aggregati ponderati (Σ ricavo / Σ occupate o disponibili) su 2.778 record giornalieri e 13.882 prenotazioni caricate dalla pipeline Prefect.",
    },
    {
      code: "Recensioni · Sentiment",
      title: "270 recensioni nel DW, 1.189 frammenti citati",
      body: "Il voto 0-10 arriva dalla piattaforma e la pipeline lo normalizza; il badge positivo/neutro/negativo è il giudizio del modello sul testo (file precalcolato o Space HF). Reputazione apre sulla finestra estate 2025: 47 recensioni; allarga le date per vederle tutte.",
    },
    {
      code: "HITL · Smart Inbox",
      title: "Triage AI live, login ancora demo",
      body: "/api/guest-requests legge lo schema AI separato (300 testi classificati): se manca, la Inbox usa il fallback demo. Le bozze sono template per categoria, approvate da una persona. Il login JWT non ha ancora un endpoint backend: l'accesso resta in modalità demo locale.",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Note metodologiche e contratto dati"
    >
      <div
        className="animate-enter w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <IconShield size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Trasparenza & Contratto Dati Buby Travel
              </h2>
              <p className="text-xs text-slate-500">
                Allineato a pipeline/data/strutture.csv e contract/CONTRATTO.md
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="grid gap-3 p-6 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.code}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
            >
              <span className="inline-block rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white">
                {item.code}
              </span>
              <h3 className="mt-2 text-sm font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-3">
          <span className="text-xs text-slate-500">
            6 strutture (S01–S06) · API FastAPI in sola lettura · il triage AI scrive solo nello schema buby_travel_ai
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Ho capito
          </button>
        </div>
      </div>
    </div>
  );
}
