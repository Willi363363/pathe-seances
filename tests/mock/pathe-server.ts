import { createServer as createProxy } from "node:http";
import { createServer, type Server } from "node:https";
import { type AddressInfo, connect } from "node:net";
import { generate } from "selfsigned";
import { parisDay } from "@/lib/clock";

/**
 * Faux Pathé, pour tester l'extension dans un vrai navigateur sans jamais appeler le vrai site.
 * Il reproduit ce que docs/API-PATHE.md décrit : CORS ouvert sur www et fermé sur s, jeton
 * obligatoire, et 403 pour le plan quand la requête ne vient pas d'une page s.pathe.fr.
 */

export const FILMS = {
  main: "violent-night-2-48744",
  other: "l-ete-dernier-50123",
};

interface Session {
  id: string;
  /** Dans combien de jours. */
  day: number;
  time: string;
  room: string;
  capacity: number;
  version: string;
  tags: string[];
  /** Combien de places prises, ou une sur deux. */
  taken: number | "une sur deux";
}

const session = (
  id: string,
  day: number,
  time: string,
  [room, capacity]: readonly [string, number],
  taken: Session["taken"],
  version = "vf",
  tags: string[] = [],
): Session => ({ id, day, time, room, capacity, version, tags, taken });

const ROOM_9 = ["9", 60] as const;
const ROOM_16 = ["16", 143] as const;
const IMAX = ["IMAX", 228] as const;
const FOUR_DX = ["4DX", 128] as const;

/**
 * Séances du film principal. Demain, la première est complète. Après-demain, il reste des places
 * mais jamais deux côte à côte. Le jour suivant, une seule séance convient.
 */
export const SESSIONS: Session[] = [
  session("1001", 1, "14:00:00", ROOM_9, 60),
  session("1002", 1, "17:30:00", ROOM_16, 2, "vf", ["confort_peugeot", "pmr"]),
  session("1003", 1, "20:00:00", IMAX, 150, "vost", ["imax"]),
  session("1004", 1, "22:15:00", FOUR_DX, 120, "vf", ["4dx"]),
  session("1005", 2, "18:00:00", ROOM_16, "une sur deux"),
  session("1006", 2, "21:00:00", ROOM_9, "une sur deux"),
  session("1007", 3, "16:00:00", ROOM_9, 60),
  session("1008", 3, "20:30:00", IMAX, 100, "vost", ["imax"]),
];
const OTHER = session("2001", 1, "19:00:00", ["3", 84], 0);

interface Call {
  host: string;
  method: string;
  path: string;
  at: number;
}

export interface FakePathe {
  port: number;
  calls: Call[];
  /** Force un code HTTP pour les chemins qui correspondent. */
  fail: { pattern: RegExp; status: number } | null;
  /** Date « AAAA-MM-JJ », dans tant de jours. */
  day(offset: number): string;
  reset(): void;
  close(): Promise<void>;
}

/** Places que le public prend en premier : au centre, vers le fond, avec un peu de désordre. */
const appeal = (row: number, col: number, rows: number, cols: number) =>
  Math.hypot((2 * col) / (cols - 1) - 1, 1.5 * (row / rows - 1 / 3)) +
  ((row * 7 + col * 5) % 6) / 12;

const COLS = 17;

function seatMap(session: Session) {
  const rows = Math.ceil(session.capacity / (COLS - 2));
  const seats: { row: number; col: number; type: string; taken: boolean }[] = [];
  for (let row = 0; seats.length < session.capacity; row++) {
    for (let col = 0; col < COLS && seats.length < session.capacity; col++) {
      if (row > 0 && (col === 3 || col === 13)) continue; // allées
      const last = session.capacity - seats.length <= 4;
      seats.push({ row, col, type: last ? "DIS" : "STD", taken: false });
    }
  }
  if (session.taken === "une sur deux") {
    seats.forEach((seat, index) => (seat.taken = index % 2 === 0));
  } else {
    const rank = (seat: (typeof seats)[number]) =>
      seat.type === "DIS" ? Infinity : appeal(seat.row, seat.col, rows, COLS);
    const wanted = [...seats].sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
    for (const seat of wanted.slice(0, session.taken)) seat.taken = true;
  }
  const byRow = Map.groupBy(seats, (seat) => seat.row);
  return {
    taken: seats
      .filter((seat) => seat.taken)
      .map(({ row, col }) => ({ rowIndex: row, seatIndex: col })),
    map: {
      maps: [
        {
          roomName: `Salle ${session.room}`,
          sessionId: session.id,
          rowCount: byRow.size,
          colCount: COLS,
          seatsTotalCount: session.capacity,
          seatsAvailable: session.capacity,
          seats: [...byRow.values()].map((line) =>
            line.map(({ row, col, type, taken }) => ({
              rowIndex: row,
              seatIndex: col,
              rowName: String.fromCharCode(65 + row),
              seatName: String(col + 1),
              seatType: type,
              section: 1,
              status: taken ? 1 : 0,
              seatSide: null,
              companion: false,
              tooltip: "Fauteuil Confort",
            })),
          ),
        },
      ],
    },
  };
}

/** Comme la vraie page, avec un menu flottant au premier plan. */
const page = (title: string) =>
  `<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><title>${title}</title><body><h1>${title}</h1><button>Page officielle</button>` +
  `<aside style="position:fixed;left:0;bottom:0;width:200px;height:200px;z-index:1000">Menu</aside></body></html>`;

export async function startFakePathe(): Promise<FakePathe> {
  const { private: key, cert } = await generate([{ name: "commonName", value: "pathe.test" }]);
  const start = Date.now();
  const day = (offset: number) => parisDay(start + offset * 86_400_000);
  const all = [...SESSIONS, OTHER];

  const showtime = (session: Session) => ({
    time: `${day(session.day)} ${session.time}`,
    endTime: `${day(session.day)} 23:59:00`,
    version: session.version,
    tags: ["DEFAULT", ...session.tags],
    status: "available",
    reservabilityEnd: `${day(session.day)}T23:00:00+01:00`,
    refCmd: `https://s.pathe.fr/fr/V3335S${session.id}/booking`,
    auditoriumName: session.room,
    auditoriumCapacity: String(session.capacity),
  });
  const shows = (days: object) => ({ shows: days });
  const onDays = (...offsets: number[]) => ({
    days: Object.fromEntries(offsets.map((offset) => [day(offset), { bookable: true }])),
    bookable: true,
  });

  const api: Record<string, unknown> = {
    "/api/cinemas": [
      { slug: "cinema-pathe-odysseum", citySlug: "montpellier", name: "Pathé Odysseum" },
      { slug: "cinema-pathe-angers", citySlug: "angers", name: "Pathé Angers" },
    ],
    "/api/cinema/cinema-pathe-odysseum/shows": shows({
      [FILMS.main]: { ...onDays(1, 2, 3), next24ShowtimesCount: 4 },
      [FILMS.other]: { ...onDays(1), next24ShowtimesCount: 1 },
    }),
    "/api/cinema/cinema-pathe-angers/shows": shows({
      [FILMS.other]: { ...onDays(1), next24ShowtimesCount: 1 },
    }),
    "/api/shows": { shows: [{ slug: FILMS.other, title: "L'Été dernier" }] },
  };
  for (const cinema of ["cinema-pathe-odysseum", "cinema-pathe-angers"]) {
    for (const offset of [1, 2, 3]) {
      api[`/api/show/${FILMS.main}/showtimes/${cinema}/${day(offset)}`] = SESSIONS.filter(
        (session) => session.day === offset,
      ).map(showtime);
    }
    api[`/api/show/${FILMS.other}/showtimes/${cinema}/${day(1)}`] = [showtime(OTHER)];
  }

  const calls: Call[] = [];
  const state: { fail: FakePathe["fail"] } = { fail: null };

  const server: Server = createServer({ key, cert }, (req, res) => {
    const host = (req.headers.host ?? "").replace(/:\d+$/, "");
    const path = new URL(req.url ?? "/", "https://x").pathname;
    const method = req.method ?? "GET";
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
      const html = typeof body === "string";
      res.writeHead(status, {
        "content-type": html ? "text/html; charset=utf-8" : "application/json",
        ...headers,
      });
      res.end(html ? body : JSON.stringify(body));
    };
    if (path === "/favicon.ico") return send(404, "");
    // Le navigateur appelle aussi ses propres services : ils ne comptent pas.
    if (host.endsWith("pathe.fr")) calls.push({ host, method, path, at: Date.now() });

    if (state.fail?.pattern.test(path)) return send(state.fail.status, { error: true });

    if (host === "www.pathe.fr") {
      if (!path.startsWith("/api/")) return send(200, page("www.pathe.fr"));
      const cors = { "access-control-allow-origin": "*" };
      return path in api ? send(200, api[path], cors) : send(404, {}, cors);
    }
    if (host !== "s.pathe.fr") return send(502, {});

    if (path === "/oauth/api/jwt/token" && method === "POST") {
      return send(200, { access_token: "jeton-de-test", expires_in: 7200 });
    }
    const live = /^\/api\/(seatmap|order)\/fr-FR\/3335\/(\d+)\/(map|seating)$/.exec(path);
    if (live && method === "GET") {
      if (req.headers["sec-fetch-site"] !== "same-origin") return send(403, "Error from IP");
      if (req.headers.authorization !== "Bearer jeton-de-test") return send(401, {});
      const session = all.find((s) => s.id === live[2]);
      if (!session) return send(404, {});
      const { map, taken } = seatMap(session);
      if (live[3] === "map") return send(200, map);
      return send(200, [
        {
          sessionId: Number(session.id),
          seatsOccupied: taken.length,
          seats: taken.length ? taken : null,
        },
      ]);
    }
    if (/^\/fr\/V\d+S\d+\/booking$/.test(path)) return send(200, page("Réservation officielle"));
    return send(404, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    port: (server.address() as AddressInfo).port,
    calls,
    day,
    get fail() {
      return state.fail;
    },
    set fail(value) {
      state.fail = value;
    },
    reset() {
      calls.length = 0;
      state.fail = null;
    },
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** Proxy qui envoie tout vers le faux Pathé, pour les navigateurs sans règle de nom de domaine. */
export async function startProxy(target: number): Promise<{ port: number; close(): void }> {
  const proxy = createProxy((_req, res) => res.writeHead(502).end());
  proxy.on("connect", (_req, client, head) => {
    const server = connect(target, "127.0.0.1", () => {
      client.write("HTTP/1.1 200 OK\r\n\r\n");
      server.write(head);
      server.pipe(client).pipe(server);
    });
    // Un navigateur qui se ferme coupe ses connexions net : ce n'est pas une erreur ici.
    server.on("error", () => client.destroy());
    client.on("error", () => server.destroy());
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  return {
    port: (proxy.address() as AddressInfo).port,
    close: () => {
      proxy.closeAllConnections();
      proxy.close();
    },
  };
}
