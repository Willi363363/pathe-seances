import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TtlCache } from "@/lib/cache";
import { PatheError } from "@/lib/errors";
import { COOLDOWN_MS, Http } from "@/lib/http";
import { doorwayUrl, findBookingUrl, loadDoorway, rememberDoorway } from "@/lib/opening";
import { toShowtime } from "@/lib/pathe/normalize";
import { showtimesSchema } from "@/lib/pathe/schemas";
import { SeatClient } from "@/lib/pathe/seatmap";
import { WwwClient } from "@/lib/pathe/www";
import { RequestQueue } from "@/lib/queue";
import { memoryStore } from "@/lib/store";
import * as raw from "../fixtures/pathe";

type Handler = (request: { path: string; init: RequestInit }) => [status: number, body?: unknown];

const REF = { cinemaId: "3335", sessionId: "231809" };
const SHOWTIME = toShowtime(showtimesSchema.parse([raw.showtime])[0]!);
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
    seats: new SeatClient(http, store),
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
  it("espace les départs d'au moins 120 ms", async () => {
    const { seats, calls } = setup();
    await settle(seats.plan(REF));
    expect(calls.map((c) => c.path).sort()).toEqual([TOKEN, MAP, SEATING].sort());
    expect(calls[0]!.path).toBe(TOKEN);
    expect(calls[1]!.at - calls[0]!.at).toBeGreaterThanOrEqual(120);
    expect(calls[2]!.at - calls[1]!.at).toBeGreaterThanOrEqual(120);
  });

  it("partage un même chargement entre la jauge et le plan", async () => {
    const { seats, paths } = setup();
    await settle(Promise.all([seats.quickPlan(SHOWTIME), seats.plan(REF)]));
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
    const seats = new SeatClient(http, memoryStore(), new Promise(() => undefined));
    void seats.quickPlan(SHOWTIME);
    await vi.runAllTimersAsync();
    expect(calls).toEqual([]);
  });
});

describe("plan rapide", () => {
  const other = {
    ...SHOWTIME,
    booking: { ...SHOWTIME.booking!, ref: { cinemaId: "3335", sessionId: "2" } },
  };
  const OTHER_SEATING = "/api/order/fr-FR/3335/2/seating";
  const withOther =
    (taken: object[]): Handler =>
    (request) =>
      request.path === OTHER_SEATING
        ? [200, [{ seatsOccupied: taken.length, seats: taken }]]
        : request.path === "/api/seatmap/fr-FR/3335/2/map"
          ? [200, raw.seatMap]
          : ok(request);

  it("ne redemande pas la forme d'une salle déjà vue, même après un rechargement", async () => {
    const store = memoryStore();
    await settle(setup(ok, store).seats.quickPlan(SHOWTIME));
    const { seats, paths } = setup(withOther([{ rowIndex: 0, seatIndex: 0 }]), store);
    const plan = await settle(seats.quickPlan(other));
    expect(paths()).toEqual([TOKEN, OTHER_SEATING]);
    expect(plan.seats.filter((seat) => seat.taken).map((seat) => seat.label)).toEqual(["A1"]);
  });

  it("relit tout quand la salle a changé de forme", async () => {
    const store = memoryStore();
    await settle(setup(ok, store).seats.quickPlan(SHOWTIME));
    const { seats, paths } = setup(withOther([{ rowIndex: 9, seatIndex: 9 }]), store);
    await settle(seats.quickPlan(other));
    expect(paths()).toContain("/api/seatmap/fr-FR/3335/2/map");
  });
});

describe("file d'appels", () => {
  it("garde quatre requêtes en vol au plus", async () => {
    const queue = new RequestQueue();
    let active = 0;
    let most = 0;
    const task = async () => {
      most = Math.max(most, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      active--;
    };
    await settle(Promise.all(Array.from({ length: 12 }, () => queue.add(task))));
    expect(most).toBe(4);
  });

  it("continue après un échec", async () => {
    const queue = new RequestQueue({ maxConcurrent: 1 });
    const failed = queue.add(() => Promise.reject(new Error("raté")));
    failed.catch(() => undefined);
    expect(await settle(queue.add(async () => "suite"))).toBe("suite");
  });
});

describe("403 et 429", () => {
  it.each([403, 429])("un %i arrête aussi les requêtes en attente", async (status) => {
    const { seats, www, calls } = setup(({ path, init }) =>
      path === SEATING ? [status] : ok({ path, init }),
    );
    const results = [seats.quickPlan(SHOWTIME), www.cinemas(), www.films("x")].map(kindOf);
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
    await settle(seats.quickPlan(SHOWTIME));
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
      return auth === "Bearer jeton2" ? ok({ path, init }) : [401];
    });
    expect(await kindOf(seats.quickPlan(SHOWTIME))).toBe("ok");
    expect(paths().filter((path) => path === TOKEN)).toHaveLength(2);
  });

  it("abandonne après un second 401", async () => {
    const { seats, paths } = setup(({ path, init }) =>
      path === TOKEN ? ok({ path, init }) : [401],
    );
    expect(await kindOf(seats.quickPlan(SHOWTIME))).toBe("unauthorized");
    expect(paths().filter((path) => path === TOKEN)).toHaveLength(2);
    expect(paths()).toHaveLength(6);
  });

  it("se renouvelle avant d'expirer", async () => {
    const { seats, paths } = setup();
    await settle(seats.quickPlan(SHOWTIME));
    vi.advanceTimersByTime(7200_000 - 60_000);
    await settle(seats.quickPlan(SHOWTIME));
    expect(paths().filter((p) => p === TOKEN)).toHaveLength(2);
  });

  it("n'est jamais écrit dans le stockage, ni les places prises", async () => {
    const { seats, store } = setup();
    await settle(seats.plan(REF));
    await settle(seats.quickPlan(SHOWTIME));
    const keys = await store.keys();
    expect(keys).toEqual(["cache:v2:layout:3335:Salle 16:143"]);
    const saved = JSON.stringify(await store.get(keys[0]!));
    expect(saved).not.toContain("jeton");
    expect(saved).not.toContain("taken");
  });
});

describe("erreurs", () => {
  it("nomme les champs qui ont changé, sans les valeurs reçues", async () => {
    const { seats } = setup(({ path, init }) =>
      path === SEATING ? [200, [{ seatsOccupied: "secret", seats: [] }]] : ok({ path, init }),
    );
    const error = await settle(seats.quickPlan(SHOWTIME)).catch((e: PatheError) => e);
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
    await store.set("cache:v1:vieux", { value: 0, expiresAt: Infinity });
    vi.advanceTimersByTime(1_000);
    await cache.purge();
    expect(await store.keys()).toEqual(["cache:v2:long", "prefs"]);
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

  it("rouvre une page déjà connue sans rien demander, tant que ses ventes sont ouvertes", async () => {
    const { www, store, calls } = setup();
    await rememberDoorway(store, [
      { ...SHOWTIME, soldOut: true, salesEndAt: SHOWTIME.salesEndAt! + 1 },
      SHOWTIME,
    ]);
    expect(await doorwayUrl(www, store, CINEMA, FILM)).toBe(raw.showtime.refCmd);
    expect(calls).toHaveLength(0);
    vi.setSystemTime(SHOWTIME.salesEndAt!);
    expect(await loadDoorway(store)).toBeNull();
  });
});
