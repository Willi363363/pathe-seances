import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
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
  time: string;
  room: string;
  capacity: number;
  version: string;
  tags: string[];
  taken: number;
}

/** Séances de demain pour le film principal. La première est complète. */
export const SESSIONS: Session[] = [
  { id: "1001", time: "14:00:00", room: "9", capacity: 60, version: "vf", tags: [], taken: 60 },
  {
    id: "1002",
    time: "17:30:00",
    room: "16",
    capacity: 143,
    version: "vf",
    tags: ["confort_peugeot", "pmr"],
    taken: 2,
  },
  {
    id: "1003",
    time: "20:00:00",
    room: "IMAX",
    capacity: 228,
    version: "vost",
    tags: ["imax"],
    taken: 150,
  },
  {
    id: "1004",
    time: "22:15:00",
    room: "4DX",
    capacity: 128,
    version: "vf",
    tags: ["4dx"],
    taken: 120,
  },
];
const OTHER: Session = {
  id: "2001",
  time: "19:00:00",
  room: "3",
  capacity: 84,
  version: "vf",
  tags: [],
  taken: 10,
};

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
  tomorrow: string;
  reset(): void;
  close(): Promise<void>;
}

function seatMap(session: Session) {
  const cols = 17;
  const seats: object[][] = [];
  const total = session.capacity;
  for (let placed = 0, row = 0; placed < total; row++) {
    const line: object[] = [];
    for (let col = 0; col < cols && placed < total; col++) {
      if (row > 0 && (col === 3 || col === 13)) continue; // allées
      const last = total - placed <= 4;
      line.push({
        rowIndex: row,
        seatIndex: col,
        rowName: String.fromCharCode(65 + row),
        seatName: String(col + 1),
        seatType: last ? "DIS" : "STD",
        section: 1,
        status: placed < session.taken ? 1 : 0,
        seatSide: null,
        companion: false,
        tooltip: "Fauteuil Confort",
      });
      placed++;
    }
    seats.push(line);
  }
  return {
    maps: [
      {
        roomName: `Salle ${session.room}`,
        sessionId: session.id,
        rowCount: seats.length,
        colCount: cols,
        seatsTotalCount: total,
        seatsAvailable: total,
        seats,
      },
    ],
  };
}

const page = (title: string) =>
  `<!doctype html><html lang="fr"><title>${title}</title><body><h1>${title}</h1><button>Page officielle</button></body></html>`;

export async function startFakePathe(): Promise<FakePathe> {
  const { private: key, cert } = await generate([{ name: "commonName", value: "pathe.test" }]);
  const tomorrow = parisDay(Date.now() + 86_400_000);
  const all = [...SESSIONS, OTHER];

  const showtime = (session: Session) => ({
    time: `${tomorrow} ${session.time}`,
    endTime: `${tomorrow} 23:59:00`,
    version: session.version,
    tags: ["DEFAULT", ...session.tags],
    status: "available",
    reservabilityEnd: null,
    refCmd: `https://s.pathe.fr/fr/V3335S${session.id}/booking`,
    auditoriumName: session.room,
    auditoriumCapacity: String(session.capacity),
  });
  const shows = (days: object) => ({ shows: days });
  const onDay = { days: { [tomorrow]: { bookable: true } }, bookable: true };

  const api: Record<string, unknown> = {
    "/api/cinemas": [
      { slug: "cinema-pathe-odysseum", citySlug: "montpellier", name: "Pathé Odysseum" },
      { slug: "cinema-pathe-angers", citySlug: "angers", name: "Pathé Angers" },
    ],
    "/api/cinema/cinema-pathe-odysseum/shows": shows({
      [FILMS.main]: { ...onDay, next24ShowtimesCount: 4 },
      [FILMS.other]: { ...onDay, next24ShowtimesCount: 1 },
    }),
    "/api/cinema/cinema-pathe-angers/shows": shows({
      [FILMS.other]: { ...onDay, next24ShowtimesCount: 1 },
    }),
    "/api/shows": { shows: [{ slug: FILMS.other, title: "L'Été dernier" }] },
  };
  for (const cinema of ["cinema-pathe-odysseum", "cinema-pathe-angers"]) {
    api[`/api/show/${FILMS.main}/showtimes/${cinema}/${tomorrow}`] = SESSIONS.map(showtime);
    api[`/api/show/${FILMS.other}/showtimes/${cinema}/${tomorrow}`] = [showtime(OTHER)];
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
    calls.push({ host, method, path, at: Date.now() });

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
      const map = seatMap(session);
      if (live[3] === "map") return send(200, map);
      const taken = (map.maps[0]!.seats.flat() as { rowIndex: number; seatIndex: number }[])
        .slice(0, session.taken)
        .map(({ rowIndex, seatIndex }) => ({ rowIndex, seatIndex }));
      return send(200, [
        { sessionId: Number(session.id), seatsOccupied: session.taken, seats: taken },
      ]);
    }
    if (/^\/fr\/V\d+S\d+\/booking$/.test(path)) return send(200, page("Réservation officielle"));
    return send(404, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    port: (server.address() as AddressInfo).port,
    calls,
    tomorrow,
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
