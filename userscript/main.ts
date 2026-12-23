import { doorwayUrl, withOpenRequest } from "../src/lib/opening";
import { Http } from "../src/lib/http";
import { WwwClient } from "../src/lib/pathe/www";
import { loadPrefs } from "../src/lib/prefs";
import type { KeyValueStore } from "../src/lib/store";
import { startFilmButton } from "../src/screen/film-button";
import { startScreen } from "../src/screen/screen";

/**
 * Le même écran sous forme de script utilisateur, là où l'extension ne s'installe pas
 * (iPhone et iPad surtout). Voir docs/INSTALLATION.md.
 */
declare const GM: {
  getValue(key: string): Promise<unknown>;
  setValue(key: string, value: unknown): Promise<void>;
  deleteValue(key: string): Promise<void>;
  listValues(): Promise<string[]>;
};

/** Stockage du gestionnaire de scripts, commun à www.pathe.fr et s.pathe.fr. */
const store: KeyValueStore = {
  // En texte : tous les gestionnaires ne savent pas garder un objet.
  get: async (key) => {
    const saved = await GM.getValue(key);
    return typeof saved === "string" ? (JSON.parse(saved) as unknown) : undefined;
  },
  set: (key, value) => GM.setValue(key, JSON.stringify(value)),
  remove: (key) => GM.deleteValue(key),
  keys: () => GM.listValues(),
};

if (location.hostname === "s.pathe.fr") {
  startScreen(store);
} else {
  const www = new WwwClient(new Http({ fetch: (...args) => fetch(...args), store }), store);
  startFilmButton(async (filmSlug) => {
    const { cinema } = await loadPrefs(store);
    const url = await doorwayUrl(www, store, cinema.slug, filmSlug);
    // Dans le même onglet : sur téléphone, un nouvel onglet serait bloqué.
    location.assign(withOpenRequest(url, { filmSlug }));
  });
}
