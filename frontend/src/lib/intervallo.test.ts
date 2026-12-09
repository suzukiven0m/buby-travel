import { describe, expect, it } from "vitest";
import { erroreIntervallo } from "./intervallo";

describe("erroreIntervallo", () => {
  it("intervallo valido → null", () => {
    expect(erroreIntervallo("2025-06-01", "2025-08-31")).toBeNull();
  });
  it("stesso giorno → null", () => {
    expect(erroreIntervallo("2025-06-01", "2025-06-01")).toBeNull();
  });
  it("dal > al → errore", () => {
    expect(erroreIntervallo("2025-08-31", "2025-06-01")).not.toBeNull();
  });
  it("dal vuoto → errore", () => {
    expect(erroreIntervallo("", "2025-08-31")).not.toBeNull();
  });
  it("al vuoto → errore", () => {
    expect(erroreIntervallo("2025-06-01", "")).not.toBeNull();
  });
});