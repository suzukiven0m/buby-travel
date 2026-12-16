import { beforeEach, describe, expect, it, vi } from "vitest";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function freshClient() {
  vi.resetModules();
  return import("./client");
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("api client (buby-travel)", () => {
  it("login — falls back cleanly to local demo session if /api/auth/login returns 404", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ detail: "Not Found" }, 404));
    vi.stubGlobal("fetch", fetchMock);
    const { login } = await freshClient();

    const session = await login("admin@buby.travel", "demo");
    expect(session.role).toBe("admin");
    expect(session.demo_mode).toBe(true);
    expect(session.access_token).toMatch(/^demo-/);
  });

  it("login — throws ApiError(401) when backend rejects credentials", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ detail: "Invalid credentials" }, 401));
    vi.stubGlobal("fetch", fetchMock);
    const { login, ApiError } = await freshClient();

    await expect(login("manager@buby.travel", "wrong")).rejects.toMatchObject({
      status: 401,
    });
    expect(ApiError).toBeDefined();
  });

  it("getOccupazioneScope — aggregates S01, S02, S03 for area:lago with weighted rates", async () => {
    const mkOcc = (disp: number, occ: number, ricavo: number) => ({
      riepilogo: {
        giorni: 30,
        camere_disponibili: disp,
        camere_occupate: occ,
        camere_fuori_servizio: 0,
        tasso_occupazione_pct: (100 * occ) / disp,
        ricavo_camere_eur: ricavo,
        adr_eur: ricavo / occ,
        revpar_eur: ricavo / disp,
        arrivi: 10,
        partenze: 10,
        ospiti_presenti: occ * 2,
      },
      serie: [
        {
          periodo: "2025-06-01",
          giorni: 30,
          camere_disponibili: disp,
          camere_occupate: occ,
          camere_fuori_servizio: 0,
          tasso_occupazione_pct: (100 * occ) / disp,
          ricavo_camere_eur: ricavo,
          adr_eur: ricavo / occ,
          revpar_eur: ricavo / disp,
          arrivi: 10,
          partenze: 10,
          ospiti_presenti: occ * 2,
        },
      ],
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(mkOcc(100, 50, 5000)))
      .mockResolvedValueOnce(jsonResponse(mkOcc(100, 80, 12000)))
      .mockResolvedValueOnce(jsonResponse(mkOcc(50, 20, 3000)));
    vi.stubGlobal("fetch", fetchMock);

    const { getOccupazioneScope } = await freshClient();
    const res = await getOccupazioneScope({
      scope: "area:lago",
      dal: "2025-06-01",
      al: "2025-06-30",
      granularita: "mese",
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toContain("struttura_id=S01");
    expect(fetchMock.mock.calls[1][0]).toContain("struttura_id=S02");
    expect(fetchMock.mock.calls[2][0]).toContain("struttura_id=S03");

    expect(res.riepilogo.camere_disponibili).toBe(250);
    expect(res.riepilogo.camere_occupate).toBe(150);
    expect(res.riepilogo.ricavo_camere_eur).toBe(20000);
    expect(res.riepilogo.tasso_occupazione_pct).toBe(60);
    expect(res.riepilogo.adr_eur).toBe(133.33);
    expect(res.riepilogo.revpar_eur).toBe(80);
  });

  it("patchGuestRequest — propagates 403 forbidden without swallowing", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ detail: "Forbidden" }, 403));
    vi.stubGlobal("fetch", fetchMock);

    const { patchGuestRequest, ApiError } = await freshClient();
    const promise = patchGuestRequest(1, { status: "sent" });
    await expect(promise).rejects.toBeInstanceOf(ApiError);
    await expect(promise).rejects.toMatchObject({ status: 403 });
  });
});

describe("getSentimentCategorie (B4)", () => {
  const mkCat = (id: string, categoria: string, cit: number, pos: number) => ({
    id_struttura: id,
    struttura: `Hotel ${id}`,
    categoria,
    citazioni: cit,
    positive: pos,
    neutre: cit - pos,
    negative: 0,
    pct_positive: (100 * pos) / cit,
  });

  it("scope struttura singola → passa struttura_id e restituisce le righe", async () => {
    const rows = [mkCat("S01", "posizione", 10, 6)];
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(rows));
    vi.stubGlobal("fetch", fetchMock);
    const { getSentimentCategorie } = await freshClient();
    const res = await getSentimentCategorie({ scope: "S01" });
    expect(fetchMock.mock.calls[0][0]).toContain("struttura_id=S01");
    expect(res).toEqual(rows);
  });

  it("scope area:lago → scarica tutto e filtra S01/S02/S03 lato client", async () => {
    const rows = [
      mkCat("S01", "posizione", 10, 6),
      mkCat("S04", "pulizia", 8, 4),
      mkCat("S02", "colazione", 5, 3),
    ];
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(rows));
    vi.stubGlobal("fetch", fetchMock);
    const { getSentimentCategorie } = await freshClient();
    const res = await getSentimentCategorie({ scope: "area:lago" });
    expect(fetchMock.mock.calls[0][0]).not.toContain("struttura_id=");
    expect(res.map((r) => r.id_struttura)).toEqual(["S01", "S02"]);
  });
});

describe("PR #8 review fixes", () => {
  it("login — backend giù (proxy 500) → fallback demo, non errore", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ detail: "Internal Server Error" }, 500));
    vi.stubGlobal("fetch", fetchMock);
    const { login } = await freshClient();
    const session = await login("admin@buby.travel", "demo");
    expect(session.demo_mode).toBe(true);
    expect(session.role).toBe("admin");
  });

  it("listPrenotazioni — pagina profonda (5) per area: scarica oltre le 200 righe/struttura e restituisce le righe giuste", async () => {
    // 300 righe per struttura, date tutte uguali a parità di indice → ordine globale:
    // check_in DESC, poi id ASC (S01 < S02 < S03). Pagina 5 = righe globali 200..249.
    const day = (n: number) => {
      const d = new Date(Date.UTC(2025, 7, 31));
      d.setUTCDate(d.getUTCDate() - n);
      return d.toISOString().slice(0, 10);
    };
    const mkRows = (id: string, from: number, count: number) =>
      Array.from({ length: count }, (_, k) => {
        const i = from + k;
        return {
          id_prenotazione: `${id}-${String(i).padStart(4, "0")}`,
          id_struttura: id,
          check_in: day(i),
        };
      });
    const fetchMock = vi.fn(async (input: string) => {
      const u = new URL(input, "http://localhost");
      const id = u.searchParams.get("struttura_id")!;
      const page = Number(u.searchParams.get("page"));
      const size = Number(u.searchParams.get("page_size"));
      const from = (page - 1) * size;
      const count = Math.max(0, Math.min(size, 300 - from));
      return jsonResponse({ totale: 300, page, page_size: size, risultati: mkRows(id, from, count) });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { listPrenotazioni } = await freshClient();
    const res = await listPrenotazioni({ scope: "area:lago", page: 5, page_size: 50 });

    const ids = ["S01", "S02", "S03"];
    const expected = Array.from({ length: 50 }, (_, k) => {
      const g = 200 + k;
      return `${ids[g % 3]}-${String(Math.floor(g / 3)).padStart(4, "0")}`;
    });
    expect(res.totale).toBe(900);
    expect(res.risultati.map((r) => r.id_prenotazione)).toEqual(expected);
    // 2 richieste per struttura (pagina 1 da 200 + pagina 2), non una sola troncata
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(String(fetchMock.mock.calls[0][0])).toContain("page_size=200");
  });

  it("listPrenotazioni — area, pagina poco profonda (needed ≤ 200): una sola richiesta per struttura", async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const u = new URL(input, "http://localhost");
      const id = u.searchParams.get("struttura_id")!;
      const size = Number(u.searchParams.get("page_size"));
      return jsonResponse({
        totale: 300,
        page: 1,
        page_size: size,
        risultati: Array.from({ length: size }, (_, k) => ({
          id_prenotazione: `${id}-${k}`,
          id_struttura: id,
          check_in: "2025-08-31",
        })),
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { listPrenotazioni } = await freshClient();
    const res = await listPrenotazioni({ scope: "area:lago", page: 2, page_size: 50 });
    expect(res.totale).toBe(900);
    expect(res.risultati).toHaveLength(50);
    // needed = 2×50 = 100 ≤ 200 → nessuna pagina extra, una richiesta per struttura
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0][0])).toContain("page_size=100");
  });

  const mkRep = (
    num: number,
    conVoto: number | undefined,
    voto: number | null,
    piattaforma = "X",
  ) => ({
    riepilogo: { num_recensioni: num, num_con_voto: conVoto ?? 0, voto_medio: voto },
    fasce: [],
    per_struttura: [],
    per_piattaforma:
      voto === null && num === 0
        ? []
        : [{ piattaforma, num_recensioni: num, ...(conVoto !== undefined ? { num_con_voto: conVoto } : {}), voto_medio: voto }],
    serie:
      voto === null && num === 0
        ? []
        : [{ periodo: "2025-06-01", num_recensioni: num, ...(conVoto !== undefined ? { num_con_voto: conVoto } : {}), voto_medio: voto }],
  });

  it("getReputazioneScope — media per piattaforma pesata sulle recensioni CON voto (6.67, non 7.0)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(mkRep(10, 5, 8)))
      .mockResolvedValueOnce(jsonResponse(mkRep(10, 10, 6)))
      .mockResolvedValueOnce(jsonResponse(mkRep(0, 0, null)));
    vi.stubGlobal("fetch", fetchMock);
    const { getReputazioneScope } = await freshClient();
    const res = await getReputazioneScope({ scope: "area:lago", dal: "2025-06-01", al: "2025-08-31" });
    const x = res.per_piattaforma.find((p) => p.piattaforma === "X")!;
    expect(x.num_recensioni).toBe(20);
    expect(x.voto_medio).toBe(6.67); // (5×8 + 10×6)/15
    expect(res.riepilogo.voto_medio).toBe(6.67);
    expect(res.serie[0].voto_medio).toBe(6.67);
  });

  it("getReputazioneScope — backend legacy senza num_con_voto: il peso degrada a num_recensioni (bias noto, 7.0)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(mkRep(10, undefined, 8)))
      .mockResolvedValueOnce(jsonResponse(mkRep(10, undefined, 6)))
      .mockResolvedValueOnce(jsonResponse(mkRep(0, undefined, null)));
    vi.stubGlobal("fetch", fetchMock);
    const { getReputazioneScope } = await freshClient();
    const res = await getReputazioneScope({ scope: "area:lago", dal: "2025-06-01", al: "2025-08-31" });
    expect(res.per_piattaforma.find((p) => p.piattaforma === "X")!.voto_medio).toBe(7);
    expect(res.serie[0].voto_medio).toBe(7); // stesso bias noto sul ramo serie
  });

  const stubSession = (role: string) =>
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) =>
        k === "buby-session"
          ? JSON.stringify({ email: `${role}@buby.travel`, role, token: "demo-x" })
          : null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });

  it("patchGuestRequest — demo: property_manager riceve 403 (ruolo rispettato anche senza backend)", async () => {
    stubSession("property_manager");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse({ detail: "Not Found" }, 404)));
    const { patchGuestRequest } = await freshClient();
    await expect(patchGuestRequest(101, { status: "sent" })).rejects.toMatchObject({ status: 403 });
  });

  it("patchGuestRequest — demo: admin può modificare, fallback dichiarato", async () => {
    stubSession("admin");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse({ detail: "Not Found" }, 404)));
    const { patchGuestRequest } = await freshClient();
    const res = await patchGuestRequest(101, { status: "draft" });
    expect(res.isDemoFallback).toBe(true);
    expect(res.item.status).toBe("draft");
  });
});
