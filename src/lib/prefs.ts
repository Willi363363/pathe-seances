import type { KeyValueStore } from "./store";

/** Pathé Odysseum, à Montpellier : le cinéma par défaut. */
export const DEFAULT_CINEMA = {
  slug: "cinema-pathe-odysseum",
  name: "Pathé Odysseum",
  city: "Montpellier",
};

export interface Prefs {
  cinema: { slug: string; name: string };
  filmSlug: string | null;
  /** Combien de places côte à côte on cherche. */
  together: number;
}

export const MAX_TOGETHER = 6;

const KEY = "prefs";

export async function loadPrefs(store: KeyValueStore): Promise<Prefs> {
  const saved = ((await store.get(KEY)) ?? {}) as Partial<Prefs>;
  return {
    cinema: saved.cinema ?? DEFAULT_CINEMA,
    filmSlug: saved.filmSlug ?? null,
    together: Math.min(MAX_TOGETHER, Math.max(1, Math.round(saved.together ?? 2))),
  };
}

export async function savePrefs(store: KeyValueStore, prefs: Prefs): Promise<void> {
  await store.set(KEY, prefs);
}
