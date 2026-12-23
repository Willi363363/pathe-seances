import { parseBookingUrl, titleFromSlug } from "./ids";
import type { RawCinemas, RawCinemaShows, RawSeating, RawSeatMap, RawShowtime } from "./schemas";
import { toBadges } from "./tags";
import type { Cinema, Film, Occupancy, Seat, SeatKind, SeatPlan, Showtime } from "./types";

export function toCinemas(raw: RawCinemas): Cinema[] {
  return raw
    .map(({ slug, name, citySlug }) => ({ slug, name, city: citySlug ?? "" }))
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
    id: ref?.sessionId ?? `${raw.time}|${room}`,
    startsAt: raw.time,
    endsAt: raw.endTime ?? null,
    salesEndAt: Number.isNaN(salesEndAt) ? null : salesEndAt,
    badges: toBadges(raw.version, raw.tags ?? [], roomName),
    room,
    capacity: capacity > 0 ? capacity : null,
    unusualStatus: raw.status && raw.status !== "available" ? raw.status : null,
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
    takenPositions: raw.seats.map((seat) => `${seat.rowIndex}:${seat.seatIndex}`),
  };
}

function seatKind(type: string, companion: boolean): SeatKind {
  if (type === "DIS") return "wheelchair";
  if (companion) return "companion";
  return type === "STD" ? "standard" : "special";
}

/**
 * Fusionne le plan (`/map`) et les places prises (`/seating`).
 * Un siège est pris dès que l'une des deux sources le dit : on préfère annoncer un siège de
 * moins que promettre un siège déjà vendu. `seatsAvailable` n'est pas utilisé, car il ne
 * descend pas avec les ventes.
 */
export function toSeatPlan(map: RawSeatMap, occupancy: Occupancy, fetchedAt: number): SeatPlan {
  const taken = new Set(occupancy.takenPositions);
  const rowNames = new Map<number, string>();
  const seats: Seat[] = [];

  for (const raw of map.seats.flat()) {
    if (raw.seatType === "NON") continue; // pas un siège
    if (raw.rowName) rowNames.set(raw.rowIndex, raw.rowName);
    seats.push({
      row: raw.rowIndex,
      col: raw.seatIndex,
      label: `${raw.rowName ?? ""}${raw.seatName ?? ""}` || `${raw.rowIndex}:${raw.seatIndex}`,
      kind: seatKind(raw.seatType, raw.companion ?? false),
      type: raw.seatType,
      // 0 = libre, 1 = occupé ; toute autre valeur est traitée comme occupée.
      taken: raw.status !== 0 || taken.has(`${raw.rowIndex}:${raw.seatIndex}`),
    });
  }

  const occupied = Math.max(occupancy.occupied, seats.filter((seat) => seat.taken).length);
  const free = Math.max(0, map.seatsTotalCount - occupied);
  return {
    room: map.roomName ?? "",
    rows: [...rowNames].map(([index, name]) => ({ index, name })),
    rowCount: map.rowCount,
    colCount: map.colCount,
    seats,
    capacity: map.seatsTotalCount,
    occupied,
    free,
    freeWheelchair: Math.min(
      free,
      seats.filter((seat) => seat.kind === "wheelchair" && !seat.taken).length,
    ),
    fetchedAt,
  };
}
