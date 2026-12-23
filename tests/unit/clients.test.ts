import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TtlCache } from "@/lib/cache";
import { PatheError } from "@/lib/errors";
import { COOLDOWN_MS, Http } from "@/lib/http";
import { findBookingUrl } from "@/lib/opening";
import { SeatClient } from "@/lib/pathe/seatmap";
import { WwwClient } from "@/lib/pathe/www";
import { memoryStore } from "@/lib/store";
import * as raw from "../fixtures/pathe";

type Handler = (request: { path: string; init: RequestInit }) => [status: number, body?: unknown];

const REF = { cinemaId: "3335", sessionId: "231809" };
const TOKEN = "/oauth/api/jwt/token";
const MAP = "/api/seatmap/fr-FR/3335/231809/map";
const SEATING = "/api/order/fr-FR/3335/231809/seating";

/** Répond comme Pathé dans le cas normal. */
const ok: Handler = ({ path }) => {
  if (path === TOKEN) return [200, { access_token: "jeton", expires_in: 7200 }];
  if (path === MAP) return [200, raw.seatMap];
  if (path === SEATING) return [200, raw.seating];
  if (path.endsWith("/shows") && path !== "/api/shows") return [200, raw.cinemaShows];
  if (path.includes("/showtimes/")) return [200, [raw.showtime]];
  return [404];
};

function setup(handler: Handler = ok, store = memoryStore()) {
  const calls: { path: string; at: number; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const { pathname: path } = new URL(url);
    calls.push({ path, at: Date.now(), init });
    const [status, body] = handler({ path, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body ?? null), { status });
  });
  const http = new Http({ fetch: fetchMock as unknown as typeof fetch, store });
  return {
    calls,
    paths: () => calls.map((call) => call.path),
    store,
    seats: new SeatClient(http),
    www: new WwwClient(http, store),
  };
}

/** Attend une promesse pendant que l'horloge simulée avance. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  promise.catch(() => undefined);
  await vi.runAllTimersAsync();
  return promise;
}
const kindOf = (promise: Promise<unknown>) =>
  settle(promise).then(
    () => "ok",
    (error: PatheError) => error.kind,
  );

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-03T10:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("budget d'appels", () => {
  it("espace les requêtes d'au moins 500 ms, une à la fois", async () => {
    const { seats, calls } = setup();
    await settle(seats.plan(REF));
    expect(calls.map((c) => c.path)).toEqual([TOKEN, MAP, SEATING]);
    expect(calls[1]!.at - calls[0]!.at).toBeGreaterThanOrEqual(500);
    expect(calls[2]!.at - calls[1]!.at).toBeGreaterThanOrEqual(500);
  });

  it("partage un même chargement entre la jauge et le plan", async () => {
    const { seats, paths } = setup();
    await settle(Promise.all([seats.occupancy(REF), seats.plan(REF)]));
    expect(paths().filter((p) => p === SEATING)).toHaveLength(1);
    expect(paths().filter((p) => p === TOKEN)).toHaveLength(1);
  });

  it("garde le plan 2 min, sauf rafraîchissement demandé", async () => {
    const { seats, calls } = setup();
    await settle(seats.plan(REF));
    await settle(seats.plan(REF));
    expect(calls).toHaveLength(3);
    await settle(seats.plan(REF, { fresh: true }));
    expect(calls).toHaveLength(5); // le jeton est réutilisé
    vi.advanceTimersByTime(2 * 60_000);
    await settle(seats.plan(REF));
    expect(calls).toHaveLength(7);
  });

  it("attend que la page officielle soit chargée avant d'appeler s.pathe.fr", async () => {
    const calls: string[] = [];
    const http = new Http({
      store: memoryStore(),
      fetch: (async (url: string) => {
        calls.push(url);
        return Response.json({});
      }) as unknown as typeof fetch,
    });
    const seats = new SeatClient(http, new Promise(() => undefined));
    void seats.occupancy(REF);
    await vi.runAllTimersAsync();
    expect(calls).toEqual([]);
  });
});

describe("403 et 429", () => {
  it.each([403, 429])("un %i arrête aussi les requêtes en attente", async (status) => {
    const { seats, www, calls } = setup(({ path, init }) =>
      path === SEATING ? [status] : ok({ path, init }),
    );
    const results = [seats.occupancy(REF), www.cinemas(), www.films("x")].map(kindOf);
    expect((await Promise.all(results))[0]).toBe("limited");
    const before = calls.length;
    expect(await kindOf(www.films("autre"))).toBe("limited");
    expect(calls).toHaveLength(before);
  });

  it("la pause vaut pour les autres onglets, puis on peut réessayer", async () => {
    let status = 403;
    const store = memoryStore();
    const first = setup(() => [status], store);
    expect(await kindOf(first.www.films("x"))).toBe("limited");

    status = 200;
    const second = setup(ok, store);
    const error = await settle(second.www.films("x")).catch((e: PatheError) => e);
    expect(error).toMatchObject({ kind: "limited", retryAt: expect.any(Number) });
    expect(second.calls).toHaveLength(0);

    vi.advanceTimersByTime(COOLDOWN_MS);
    expect(await kindOf(second.www.films("x"))).toBe("ok");
  });
});

describe("jeton", () => {
  it("envoie le jeton au plan, jamais à www", async () => {
    const { seats, www, calls } = setup();
    await settle(seats.occupancy(REF));
    await settle(www.films("x"));
    const auth = (path: string) =>
      new Headers(calls.find((c) => c.path === path)!.init.headers).get("authorization");
    expect(auth(SEATING)).toBe("Bearer jeton");
    expect(auth("/api/cinema/x/shows")).toBeNull();
    expect(calls[0]).toMatchObject({ path: TOKEN, init: { method: "POST" } });
  });

  it("se renouvelle une fois après un 401", async () => {
    let tokens = 0;
    const { seats, paths } = setup(({ path, init }) => {
      if (path === TOKEN) return [200, { access_token: `jeton${++tokens}`, expires_in: 7200 }];
      const auth = new Headers(init.headers).get("authorization");
      return auth === "Bearer jeton2" ? [200, raw.seating] : [401];
    });
    expect(await kindOf(seats.occupancy(REF))).toBe("ok");
    expect(paths()).toEqual([TOKEN, SEATING, TOKEN, SEATING]);
  });

  it("abandonne après un second 401", async () => {
    const { seats, paths } = setup(({ path, init }) =>
      path === TOKEN ? ok({ path, init }) : [401],
    );
    expect(await kindOf(seats.occupancy(REF))).toBe("unauthorized");
    expect(paths()).toHaveLength(4);
  });

  it("se renouvelle avant d'expirer", async () => {
    const { seats, paths } = setup();
    await settle(seats.occupancy(REF));
    vi.advanceTimersByTime(7200_000 - 60_000);
    await settle(seats.occupancy(REF));
    expect(paths().filter((p) => p === TOKEN)).toHaveLength(2);
  });

  it("n'est jamais écrit dans le stockage", async () => {
    const { seats, store } = setup();
    await settle(seats.plan(REF));
    expect(await store.keys()).toEqual([]);
  });
});

describe("erreurs", () => {
  it("nomme les champs qui ont changé, sans les valeurs reçues", async () => {
    const { seats } = setup(({ path, init }) =>
      path === SEATING ? [200, [{ seatsOccupied: "secret", seats: [] }]] : ok({ path, init }),
    );
    const error = await settle(seats.occupancy(REF)).catch((e: PatheError) => e);
    expect(error).toMatchObject({ kind: "format", endpoint: SEATING });
    expect((error as PatheError).detail).toContain("0.seatsOccupied");
    expect((error as PatheError).detail).not.toContain("secret");
  });

  it("distingue page HTML, erreur serveur et panne réseau", async () => {
    expect(await kindOf(setup(() => [200, "<html>"]).www.films("x"))).toBe("format");
    expect(await kindOf(setup(() => [500]).www.films("x"))).toBe("http");
    const offline = setup(() => {
      throw new TypeError("Failed to fetch");
    });
    expect(await kindOf(offline.www.films("x"))).toBe("network");
  });

  it("ne met pas un échec en cache", async () => {
    let status = 500;
    const { www } = setup((request) => (status === 200 ? ok(request) : [status]));
    expect(await kindOf(www.films("x"))).toBe("http");
    status = 200;
    expect(await kindOf(www.films("x"))).toBe("ok");
  });

  it("se passe des titres si leur endpoint n'existe pas, sans insister", async () => {
    const { www, calls } = setup();
    expect(await settle(www.titles())).toEqual({});
    expect(await settle(www.titles())).toEqual({});
    expect(calls).toHaveLength(1);
  });
});

describe("cache", () => {
  it("efface les entrées périmées et garde le reste", async () => {
    const store = memoryStore();
    const cache = new TtlCache(store);
    await cache.remember("court", 1_000, async () => 1);
    await cache.remember("long", 60_000, async () => 2);
    await store.set("prefs", {});
    await store.set("cache:v0:vieux", { value: 0, expiresAt: Infinity });
    vi.advanceTimersByTime(1_000);
    await cache.purge();
    expect(await store.keys()).toEqual(["cache:v1:long", "prefs"]);
  });
});

describe("page de réservation à ouvrir", () => {
  const CINEMA = "cinema-pathe-odysseum";
  const FILM = "violent-night-2-48744";

  it("prend la prochaine séance du film demandé", async () => {
    const { www } = setup();
    expect(await settle(findBookingUrl(www, CINEMA, FILM))).toBe(raw.showtime.refCmd);
  });

  it("se rabat sur un autre film si celui demandé n'est pas à l'affiche", async () => {
    const { www } = setup();
    expect(await settle(findBookingUrl(www, CINEMA, "absent-1"))).toBe(raw.showtime.refCmd);
  });

  it("essaie le lendemain quand tout est passé, puis abandonne", async () => {
    vi.setSystemTime(Date.parse("2026-12-03T22:50:00Z")); // 23:50 à Paris
    const { www, paths } = setup();
    expect(await kindOf(findBookingUrl(www, CINEMA, FILM))).toBe("empty");
    expect(paths()).toHaveLength(3);
  });
});
