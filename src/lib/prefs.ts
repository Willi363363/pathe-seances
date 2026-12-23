import type { KeyValueStore } from "./store";

/** Pathé Odysseum, à Montpellier : le cinéma par défaut. */
export const DEFAULT_CINEMA = {
  slug: "cinema-pathe-odysseum",
  name: "Pathé Odysseum",
  city: "montpellier",
};

export interface Prefs {
  cinema: { slug: string; name: string };
  filmSlug: string | null;
}

const KEY = "prefs";

export async function loadPrefs(store: KeyValueStore): Promise<Prefs> {
  const saved = ((await store.get(KEY)) ?? {}) as Partial<Prefs>;
  return { cinema: saved.cinema ?? DEFAULT_CINEMA, filmSlug: saved.filmSlug ?? null };
}

export async function savePrefs(store: KeyValueStore, prefs: Prefs): Promise<void> {
  await store.set(KEY, prefs);
}
