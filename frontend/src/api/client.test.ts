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
