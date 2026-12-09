import type { Struttura } from "../api/types";
import { CANONICAL_STRUTTURE } from "../data/properties";

export function ScopeSelect({
  value,
  onChange,
  strutture,
  className = "",
  ariaLabel = "Seleziona struttura o area",
}: {
  value: string;
  onChange: (next: string) => void;
  strutture?: Struttura[];
  className?: string;
  ariaLabel?: string;
}) {
  const list = strutture && strutture.length ? strutture : CANONICAL_STRUTTURE;
  const lago = list.filter((s) => s.area.toLowerCase() === "lago");
  const montagna = list.filter((s) => s.area.toLowerCase() === "montagna");

  const totalUnits = list.reduce((s, x) => s + x.unita_totali, 0);
  const lagoUnits = lago.reduce((s, x) => s + x.unita_totali, 0);
  const montagnaUnits = montagna.reduce((s, x) => s + x.unita_totali, 0);

  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={
        className ||
        "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
      }
    >
      <optgroup label="Portafoglio e Aree">
        <option value="">
          Tutte ({list.length} strutture · {totalUnits} unità)
        </option>
        <option value="area:lago">
          Area Lago ({lago.length} strutture · {lagoUnits} unità)
        </option>
        <option value="area:montagna">
          Area Montagna ({montagna.length} strutture · {montagnaUnits} unità)
        </option>
      </optgroup>
      <optgroup label="Strutture Lago">
        {lago.map((s) => (
          <option key={s.id_struttura} value={s.id_struttura}>
            {s.id_struttura} · {s.nome} ({s.unita_totali} u.)
          </option>
        ))}
      </optgroup>
      <optgroup label="Strutture Montagna">
        {montagna.map((s) => (
          <option key={s.id_struttura} value={s.id_struttura}>
            {s.id_struttura} · {s.nome} ({s.unita_totali} u.)
          </option>
        ))}
      </optgroup>
    </select>
  );
}
