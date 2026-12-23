import { TtlCache } from "../cache";
import { PatheError } from "../errors";
import type { Http } from "../http";
import type { KeyValueStore } from "../store";
import { toCinemas, toFilms, toShowtime } from "./normalize";
import { cinemaShowsSchema, cinemasSchema, showTitlesSchema, showtimesSchema } from "./schemas";
import type { Cinema, Film, Showtime } from "./types";

const BASE = "https://www.pathe.fr/api";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Programme public de www.pathe.fr : cinémas, films, séances. */
export class WwwClient {
  private readonly http: Http;
  /** Cinémas, films, titres et horaires : partagés entre onglets. */
  private readonly shared: TtlCache;

  constructor(http: Http, store: KeyValueStore) {
    this.http = http;
    this.shared = new TtlCache(store);
  }

  purge(): Promise<void> {
    return this.shared.purge();
  }

  cinemas(): Promise<Cinema[]> {
    return this.shared.remember("cinemas", 24 * HOUR, async () =>
      toCinemas(await this.http.json(`${BASE}/cinemas`, cinemasSchema)),
    );
  }

  films(cinemaSlug: string): Promise<Film[]> {
    return this.shared.remember(`films:${cinemaSlug}`, HOUR, async () =>
      toFilms(
        await this.http.json(
          `${BASE}/cinema/${encodeURIComponent(cinemaSlug)}/shows`,
          cinemaShowsSchema,
        ),
      ),
    );
  }

  /**
   * Titres exacts (accents, majuscules), par slug. C'est du confort : si l'endpoint n'existe
   * pas ou a changé, on rend un résultat vide, gardé 24 h pour ne pas insister, et l'écran montre
   * les titres tirés du slug.
   */
  titles(): Promise<Record<string, string>> {
    return this.shared.remember("titles", 24 * HOUR, async () => {
      try {
        const shows = await this.http.json(`${BASE}/shows`, showTitlesSchema);
        return Object.fromEntries(shows.map((show) => [show.slug, show.title]));
      } catch (error) {
        if (error instanceof PatheError && (error.kind === "http" || error.kind === "format")) {
          return {};
        }
        throw error;
      }
    });
  }

  showtimes(filmSlug: string, cinemaSlug: string, day: string): Promise<Showtime[]> {
    const path = [filmSlug, "showtimes", cinemaSlug, day].map(encodeURIComponent).join("/");
    return this.shared.remember(`showtimes:${path}`, 10 * MINUTE, async () =>
      (await this.http.json(`${BASE}/show/${path}`, showtimesSchema))
        .map(toShowtime)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    );
  }
}
