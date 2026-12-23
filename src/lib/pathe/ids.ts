import type { SessionRef } from "./types";

const BOOKING = /^\/[a-z]{2}\/V(\d+)S(\d+)(?:\/|$)/;

/**
 * Lit `V{cinemaId}S{sessionId}` dans un lien de réservation.
 * Rend `null` pour tout lien qui n'est pas sur https://s.pathe.fr : on ne redirige jamais ailleurs.
 */
export function parseBookingUrl(value: string | null | undefined): SessionRef | null {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.origin !== "https://s.pathe.fr") return null;
  const match = BOOKING.exec(url.pathname);
  return match ? { cinemaId: match[1]!, sessionId: match[2]! } : null;
}

/** Slug du film d'une page `www.pathe.fr/films/{slug}`, sinon `null`. */
export function filmSlugFromPath(pathname: string): string | null {
  return /^\/(?:[a-z]{2}\/)?(?:films|evenements)\/([a-z0-9-]+-\d+)\/?$/.exec(pathname)?.[1] ?? null;
}

const SMALL_WORDS = new Set(["de", "des", "du", "en", "la", "le", "les", "lès", "sous", "sur"]);

/** « aix-en-provence » → « Aix-en-Provence », « le-havre » → « Le Havre ». */
export function cityFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((word, i) =>
      i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join("-")
    .replace(/^(L[ae]s?)-/, "$1 ");
}

/** « violent-night-2-48744 » → « Violent night 2 ». Repli quand le vrai titre est inconnu. */
export function titleFromSlug(slug: string): string {
  const words = slug.replace(/-\d+$/, "").replaceAll("-", " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : slug;
}
