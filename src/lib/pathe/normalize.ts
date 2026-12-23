import { cityFromSlug, parseBookingUrl, titleFromSlug } from "./ids";
import type { RawCinemas, RawCinemaShows, RawSeating, RawSeatMap, RawShowtime } from "./schemas";
import { toBadges } from "./tags";
import type { Cinema, Film, Occupancy, RoomLayout, SeatKind, SeatPlan, Showtime } from "./types";

export function toCinemas(raw: RawCinemas): Cinema[] {
  return raw
    .map(({ slug, name, citySlug }) => ({ slug, name, city: cityFromSlug(citySlug ?? "") }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Films qui ont au moins un jour réservable. Les titres viennent du slug, faute de mieux. */
export function toFilms(raw: RawCinemaShows): Film[] {
  return Object.entries(raw.shows).flatMap(([slug, show]) => {
    const days = Object.keys(show.days)
      .filter((day) => show.days[day]?.bookable !== false)
      .sort();
    if (days.length === 0) return [];
    return [{ slug, title: titleFromSlug(slug), days, soonCount: show.next24ShowtimesCount ?? 0 }];
  });
}

/** Retire les jours passés, pose les vrais titres, et trie par prochaine séance. */
export function prepareFilms(films: Film[], titles: Record<string, string>, today: string): Film[] {
  return films
    .map((film) => ({
      ...film,
      title: titles[film.slug] ?? film.title,
      days: film.days.filter((day) => day >= today),
    }))
    .filter((film) => film.days.length > 0)
    .sort(
      (a, b) =>
        a.days[0]!.localeCompare(b.days[0]!) ||
        b.soonCount - a.soonCount ||
        // Par slug et non par titre : l'ordre ne bouge pas quand les vrais titres arrivent.
        a.slug.localeCompare(b.slug),
    );
}

export function toShowtime(raw: RawShowtime): Showtime {
  const roomName = String(raw.auditoriumName ?? "").trim();
  const room = /^\d+$/.test(roomName) ? `Salle ${roomName}` : roomName || "Salle ?";
  const ref = parseBookingUrl(raw.refCmd);
  const capacity = Number(raw.auditoriumCapacity ?? 0);
  const salesEndAt = Date.parse(raw.reservabilityEnd ?? "");
  return {
    id: ref ? `V${ref.cinemaId}S${ref.sessionId}` : `${raw.time}|${room}`,
    startsAt: raw.time,
    endsAt: raw.endTime ?? null,
    salesEndAt: Number.isNaN(salesEndAt) ? null : salesEndAt,
    badges: toBadges(raw.version, raw.tags ?? [], roomName),
    room,
    capacity: capacity > 0 ? capacity : null,
    soldOut: raw.status === "soldout",
    unusualStatus:
      raw.status && raw.status !== "available" && raw.status !== "soldout" ? raw.status : null,
    booking: ref ? { ref, url: raw.refCmd! } : null,
  };
}

/** Une séance est passée quand les ventes sont closes ou, à défaut, quand elle a commencé. */
export function isPast(showtime: Showtime, nowMs: number, parisNow: string): boolean {
  return showtime.salesEndAt !== null
    ? showtime.salesEndAt <= nowMs
    : showtime.startsAt <= parisNow;
}

export function toOccupancy(raw: RawSeating): Occupancy {
  return {
    occupied: raw.seatsOccupied,
    takenPositions: raw.seats.map((seat) => position(seat.rowIndex, seat.seatIndex)),
  };
}

function seatKind(type: string, companion: boolean, inSofa: boolean): SeatKind {
  if (type === "DIS") return "wheelchair";
  if (companion) return "companion";
  if (inSofa) return "sofa";
  return type === "STD" ? "standard" : "special";
}

/** Clé d'un siège : sa position dans la grille, commune à `/map` et `/seating`. */
const position = (row: number, col: number) => `${row}:${col}`;

/** Forme de la salle, sans l'état des sièges : on peut la garder d'une séance à l'autre. */
export function toRoomLayout(map: RawSeatMap): RoomLayout {
  const rowNames = new Map<number, string>();
  const seats: RoomLayout["seats"] = [];
  for (const raw of map.seats.flat()) {
    if (raw.seatType === "NON") continue; // pas un siège
    if (raw.rowName) rowNames.set(raw.rowIndex, raw.rowName);
    seats.push({
      row: raw.rowIndex,
      col: raw.seatIndex,
      label: `${raw.rowName ?? ""}${raw.seatName ?? ""}` || position(raw.rowIndex, raw.seatIndex),
      kind: seatKind(raw.seatType, raw.companion ?? false, Boolean(raw.seatSide)),
      type: raw.seatType,
      linked: raw.seatSide === "M" || raw.seatSide === "R",
    });
  }
  return {
    room: map.roomName ?? "",
    rows: [...rowNames].map(([index, name]) => ({ index, name })),
    rowCount: map.rowCount,
    colCount: map.colCount,
    seats,
    capacity: map.seatsTotalCount,
  };
}

/** Pose les places prises sur la forme de la salle. */
export function fillLayout(layout: RoomLayout, occupancy: Occupancy, fetchedAt: number): SeatPlan {
  const taken = new Set(occupancy.takenPositions);
  const seats = layout.seats.map((seat) => ({
    ...seat,
    taken: taken.has(position(seat.row, seat.col)),
  }));
  const occupied = Math.max(occupancy.occupied, seats.filter((seat) => seat.taken).length);
  const free = Math.max(0, layout.capacity - occupied);
  return {
    ...layout,
    seats,
    occupied,
    free,
    freeWheelchair: Math.min(
      free,
      seats.filter((seat) => seat.kind === "wheelchair" && !seat.taken).length,
    ),
    fetchedAt,
  };
}

/** Vrai si `/seating` cite un siège que cette forme de salle ne connaît pas. */
export function layoutIsOutdated(layout: RoomLayout, occupancy: Occupancy): boolean {
  const known = new Set(layout.seats.map((seat) => position(seat.row, seat.col)));
  return occupancy.takenPositions.some((taken) => !known.has(taken));
}

/**
 * Fusionne le plan (`/map`) et les places prises (`/seating`).
 * Un siège est pris dès que l'une des deux sources le dit : on préfère annoncer un siège de
 * moins que promettre un siège déjà vendu. `seatsAvailable` n'est pas utilisé, car il ne
 * descend pas avec les ventes.
 */
export function toSeatPlan(map: RawSeatMap, occupancy: Occupancy, fetchedAt: number): SeatPlan {
  // 0 = libre, 1 = occupé ; toute autre valeur est traitée comme occupée.
  const takenOnMap = map.seats
    .flat()
    .filter((raw) => raw.status !== 0)
    .map((raw) => position(raw.rowIndex, raw.seatIndex));
  const takenPositions = [...occupancy.takenPositions, ...takenOnMap];
  return fillLayout(toRoomLayout(map), { ...occupancy, takenPositions }, fetchedAt);
}
