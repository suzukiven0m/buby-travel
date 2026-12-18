import { describe, expect, it } from "vitest";
import { catMeta, categoryOptions } from "../lib/inboxFilters";

describe("catMeta", () => {
  it("usa label e template della categoria quando esiste", () => {
    expect(catMeta("pulizia").label).toBe("Pulizia & Camera");
    expect(catMeta("prezzo").template("Hotel X")).toContain("Hotel X");
  });

  it("per le categorie del modello fuori META mostra il nome reale, non Altro", () => {
    const meta = catMeta("wi-fi e internet");
    expect(meta.label).toBe("wi-fi e internet");
    expect(meta.badge).toBe(catMeta("altro").badge);
    expect(meta.template("Hotel X")).toBe(catMeta("altro").template("Hotel X"));
  });

  it("categoria assente = altro", () => {
    expect(catMeta(null).label).toBe("Altro");
    expect(catMeta(undefined).label).toBe("Altro");
  });
});

describe("categoryOptions", () => {
  it("deduplica, ordina e mappa null ad altro", () => {
    const items = [
      { category: "prezzo" },
      { category: "wi-fi e internet" },
      { category: "prezzo" },
      { category: null },
    ];
    expect(categoryOptions(items)).toEqual(["altro", "prezzo", "wi-fi e internet"]);
  });

  it("lista vuota = nessuna opzione oltre Tutte", () => {
    expect(categoryOptions([])).toEqual([]);
  });

  it("badge e filtro coincidono: ogni opzione è il valore raw della categoria", () => {
    const items = [{ category: "colazione e ristorante" }];
    const [opzione] = categoryOptions(items);
    expect(opzione).toBe("colazione e ristorante");
    expect(catMeta(opzione).label).toBe(opzione);
  });
});