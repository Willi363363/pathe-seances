import { describe, expect, it } from "vitest";
import {
  isPast,
  prepareFilms,
  toCinemas,
  toFilms,
  toOccupancy,
  toSeatPlan,
  toShowtime,
} from "@/lib/pathe/normalize";
import {
  cinemaShowsSchema,
  cinemasSchema,
  seatingSchema,
  seatMapSchema,
  showTitlesSchema,
  showtimesSchema,
} from "@/lib/pathe/schemas";
import * as raw from "../fixtures/pathe";

const parseMap = (value: unknown = raw.seatMap) => seatMapSchema.parse(value).maps[0]!;
const occupancy = toOccupancy(seatingSchema.parse(raw.seating)[0]!);
const nobody = { occupied: 0, takenPositions: [] };

describe("cinémas et films", () => {
  it("trie les cinémas par nom et garde la ville", () => {
    expect(toCinemas(cinemasSchema.parse(raw.cinemas))).toEqual([
      { slug: "cinema-pathe-angers", name: "Pathé Angers", city: "Angers" },
      { slug: "cinema-pathe-odysseum", name: "Pathé Odysseum", city: "Montpellier" },
    ]);
  });

  it("garde les films réservables, avec leurs jours réservables dans l'ordre", () => {
    expect(toFilms(cinemaShowsSchema.parse(raw.cinemaShows))).toEqual([
      {
        slug: "violent-night-2-48744",
        title: "Violent night 2",
        days: ["2026-12-03", "2026-12-04"],
        soonCount: 6,
      },
    ]);
  });

  it("accepte un tableau vide à la place d'un objet vide", () => {
    expect(toFilms(cinemaShowsSchema.parse({ shows: [] }))).toEqual([]);
  });

  it("accepte les deux formes possibles de la liste des titres", () => {
    const list = [{ slug: "a-1", title: "À" }];
    expect(showTitlesSchema.parse(list)).toEqual(list);
    expect(showTitlesSchema.parse({ shows: list })).toEqual(list);
  });

  it("retire les jours passés, pose les titres et trie par prochaine séance", () => {
    const film = (slug: string, days: string[], soonCount = 0) => ({
      slug,
      title: slug,
      days,
      soonCount,
    });
    const films = [
      film("tard-1", ["2026-12-05"], 9),
      film("fini-2", ["2026-12-01"]),
      film("peu-3", ["2026-12-01", "2026-12-03"], 1),
      film("beaucoup-4", ["2026-12-03"], 8),
    ];
    const result = prepareFilms(films, { "peu-3": "Été" }, "2026-12-03");
    expect(result.map((f) => f.slug)).toEqual(["beaucoup-4", "peu-3", "tard-1"]);
    expect(result[1]).toMatchObject({ title: "Été", days: ["2026-12-03"] });
  });
});

describe("séances", () => {
  const parse = (extra: object = {}) =>
    toShowtime(showtimesSchema.parse([{ ...raw.showtime, ...extra }])[0]!);

  it("lit la séance documentée", () => {
    expect(parse()).toEqual({
      id: "V3335S231809",
      startsAt: "2026-12-03 22:15:00",
      endsAt: "2026-12-04 00:25:00",
      salesEndAt: Date.parse("2026-12-03T21:35:00Z"),
      badges: ["VF", "Confort", "PMR"],
      room: "Salle 16",
      capacity: 143,
      soldOut: false,
      unusualStatus: null,
      booking: {
        ref: { cinemaId: "3335", sessionId: "231809" },
        url: "https://s.pathe.fr/fr/V3335S231809/booking",
      },
    });
  });

  it("garde le nom des salles IMAX et 4DX, et en tire un badge", () => {
    expect(parse({ auditoriumName: "IMAX", tags: [] })).toMatchObject({
      room: "IMAX",
      badges: ["VF", "IMAX"],
    });
  });

  it("montre un statut inhabituel au lieu de le deviner", () => {
    expect(parse({ status: "inconnu" })).toMatchObject({
      soldOut: false,
      unusualStatus: "inconnu",
    });
  });

  it("reconnaît une séance dont Pathé a fermé les ventes", () => {
    expect(parse({ status: "soldout" })).toMatchObject({ soldOut: true, unusualStatus: null });
  });

  it("reste lisible sans capacité ni lien de réservation", () => {
    expect(parse({ auditoriumCapacity: null, refCmd: null })).toMatchObject({
      id: "2026-12-03 22:15:00|Salle 16",
      capacity: null,
      booking: null,
    });
  });

  it("refuse un lien de réservation hors de s.pathe.fr", () => {
    expect(parse({ refCmd: "https://exemple.fr/fr/V3335S1/booking" }).booking).toBeNull();
  });

  it("reste ouverte jusqu'à la fin des ventes, même commencée", () => {
    const at = (iso: string, paris: string) => isPast(parse(), Date.parse(iso), paris);
    expect(at("2026-12-03T21:30:00Z", "2026-12-03 22:30:00")).toBe(false);
    expect(at("2026-12-03T21:35:00Z", "2026-12-03 22:35:00")).toBe(true);
  });

  it("sans fin des ventes, se fie à l'heure de début", () => {
    const showtime = parse({ reservabilityEnd: null });
    expect(isPast(showtime, 0, "2026-12-03 22:14:59")).toBe(false);
    expect(isPast(showtime, 0, "2026-12-03 22:15:00")).toBe(true);
  });
});

describe("plan de salle", () => {
  it("prend un siège occupé dans l'une ou l'autre des sources", () => {
    const plan = toSeatPlan(parseMap(), occupancy, 42);
    // A15 vient des deux sources, A16 seulement de /seating.
    expect(plan.seats.filter((s) => s.taken).map((s) => s.label)).toEqual(["A15", "A16"]);
    expect(plan).toMatchObject({
      capacity: 7,
      occupied: 2,
      free: 5,
      freeWheelchair: 1,
      fetchedAt: 42,
      rows: [
        { index: 0, name: "A" },
        { index: 1, name: "B" },
      ],
    });
  });

  it("ignore les cases qui ne sont pas des sièges et classe les autres", () => {
    const plan = toSeatPlan(parseMap(), occupancy, 0);
    expect(plan.seats).toHaveLength(7);
    expect(plan.seats.filter((s) => s.row === 1).map((s) => s.kind)).toEqual([
      "wheelchair",
      "companion",
      "standard",
      "special",
    ]);
  });

  it("relie les places d'un même canapé", () => {
    const map = structuredClone(raw.seatMap);
    const row = map.maps[0]!.seats[0]!;
    Object.assign(row[0]!, { seatType: "DUO", seatSide: "L" });
    Object.assign(row[1]!, { seatType: "DUO", seatSide: "R" });
    const seats = toSeatPlan(parseMap(map), occupancy, 0).seats.slice(0, 2);
    expect(seats.map(({ kind, linked }) => [kind, linked])).toEqual([
      ["sofa", false],
      ["sofa", true],
    ]);
  });

  it("n'utilise pas seatsAvailable, qui ne descend pas avec les ventes", () => {
    const map = structuredClone(raw.seatMap);
    map.maps[0]!.seatsAvailable = 999;
    expect(toSeatPlan(parseMap(map), occupancy, 0).free).toBe(5);
  });

  it("traite un statut inconnu comme occupé", () => {
    const map = structuredClone(raw.seatMap);
    map.maps[0]!.seats[0]![0]!.status = 7;
    expect(toSeatPlan(parseMap(map), nobody, 0).occupied).toBe(2);
  });

  it("ne descend jamais sous zéro place libre", () => {
    expect(toSeatPlan(parseMap(), { occupied: 50, takenPositions: [] }, 0)).toMatchObject({
      free: 0,
      freeWheelchair: 0,
    });
  });
});

it("accepte une séance dont aucune place n'est vendue", () => {
  const [seating] = seatingSchema.parse([{ seatsOccupied: 0, seats: null }]);
  expect(toOccupancy(seating!)).toEqual({ occupied: 0, takenPositions: [] });
});
