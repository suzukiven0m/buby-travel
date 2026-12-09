import { describe, expect, it } from "vitest";
import {
  AREA_UNITS,
  CANONICAL_STRUTTURE,
  LAGO_IDS,
  MONTAGNA_IDS,
  getAreaByStrutturaId,
  getStrutturaNome,
  getStrutturaUnits,
} from "./properties";

describe("6 canonical pipeline structures", () => {
  it("has 3 Lago structures (86 units) and 3 Montagna structures (76 units)", () => {
    expect(CANONICAL_STRUTTURE).toHaveLength(6);
    const lago = CANONICAL_STRUTTURE.filter((s) => s.area === "lago");
    const montagna = CANONICAL_STRUTTURE.filter((s) => s.area === "montagna");

    expect(lago.map((s) => s.id_struttura)).toEqual([...LAGO_IDS]);
    expect(montagna.map((s) => s.id_struttura)).toEqual([...MONTAGNA_IDS]);

    expect(getStrutturaUnits("area:lago")).toBe(AREA_UNITS.lago);
    expect(getStrutturaUnits("area:montagna")).toBe(AREA_UNITS.montagna);
    expect(getStrutturaUnits("")).toBe(AREA_UNITS.all);
    expect(AREA_UNITS.lago + AREA_UNITS.montagna).toBe(162);
  });

  it("resolves structure names and areas by ID", () => {
    expect(getStrutturaNome("S01")).toBe("Hotel Riva del Lago");
    expect(getStrutturaNome("S06")).toBe("Hotel Monte Rosa");
    expect(getAreaByStrutturaId("S03")).toBe("lago");
    expect(getAreaByStrutturaId("S04")).toBe("montagna");
  });
});
