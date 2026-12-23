import { parisDateTime, parisDay } from "./clock";
import { PatheError } from "./errors";
import { isPast, prepareFilms } from "./pathe/normalize";
import type { Showtime } from "./pathe/types";
import type { WwwClient } from "./pathe/www";
import type { KeyValueStore } from "./store";

/** Ce que l'écran doit montrer à l'ouverture. */
export interface OpenRequest {
  filmSlug: string | null;
}

const MARKER = "#pathe-seances?";

/** Ajoute la demande d'ouverture à un lien de réservation, dans le fragment (jamais envoyé à Pathé). */
export function withOpenRequest(bookingUrl: string, request: OpenRequest): string {
  const params = new URLSearchParams();
  if (request.filmSlug) params.set("film", request.filmSlug);
  return bookingUrl.replace(/#.*$/, "") + MARKER + params.toString();
}

export function parseOpenRequest(hash: string): OpenRequest | null {
  if (!hash.startsWith(MARKER)) return null;
  return { filmSlug: new URLSearchParams(hash.slice(MARKER.length)).get("film") };
}

/** Une séance ce soir peut déjà être passée : on essaie aussi le jour suivant, pas plus. */
const DAYS_PER_FILM = 2;

/**
 * Trouve une page de réservation à ouvrir : l'écran a besoin d'une page s.pathe.fr pour lire
 * les plans. On prend une séance du film demandé, sinon du film le plus programmé.
 * Au plus cinq requêtes : la liste des films, puis deux jours pour deux films.
 */
export async function findBookingUrl(
  www: WwwClient,
  cinemaSlug: string,
  filmSlug: string | null,
): Promise<string> {
  const now = Date.now();
  const films = prepareFilms(await www.films(cinemaSlug), {}, parisDay(now));
  const wanted = films.find((film) => film.slug === filmSlug);
  const candidates = new Set([wanted, films.find((film) => film !== wanted)]);

  for (const film of candidates) {
    for (const day of film?.days.slice(0, DAYS_PER_FILM) ?? []) {
      const showtimes = await www.showtimes(film!.slug, cinemaSlug, day);
      const next = showtimes.find((s) => s.booking && !isPast(s, now, parisDateTime(now)));
      if (next) return next.booking!.url;
    }
  }
  throw new PatheError("empty");
}

/**
 * Une page de réservation qu'on sait valable, pour ouvrir l'écran sans rien demander à Pathé.
 * Peu importe laquelle : l'écran se pose par-dessus et peut tout parcourir depuis là.
 */
interface Doorway {
  url: string;
  until: number;
}
const DOORWAY_KEY = "doorway";

/** Retient, parmi ces séances, celle dont les ventes ferment le plus tard. */
export async function rememberDoorway(store: KeyValueStore, showtimes: Showtime[]): Promise<void> {
  const known = await loadDoorway(store);
  let best = known;
  for (const { booking, salesEndAt, soldOut } of showtimes) {
    if (!booking || salesEndAt === null || soldOut) continue;
    if (salesEndAt > (best?.until ?? Date.now())) best = { url: booking.url, until: salesEndAt };
  }
  if (best && best !== known) await store.set(DOORWAY_KEY, best);
}

export async function loadDoorway(store: KeyValueStore): Promise<Doorway | null> {
  const saved = (await store.get(DOORWAY_KEY)) as Doorway | undefined;
  return saved && saved.until > Date.now() ? saved : null;
}

/** Page à ouvrir : celle qu'on connaît déjà, sinon on en cherche une. */
export async function doorwayUrl(
  www: WwwClient,
  store: KeyValueStore,
  cinemaSlug: string,
  filmSlug: string | null,
): Promise<string> {
  return (await loadDoorway(store))?.url ?? findBookingUrl(www, cinemaSlug, filmSlug);
}
