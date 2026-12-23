import { parisDateTime, parisDay } from "./clock";
import { PatheError } from "./errors";
import { isPast, prepareFilms } from "./pathe/normalize";
import type { WwwClient } from "./pathe/www";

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
