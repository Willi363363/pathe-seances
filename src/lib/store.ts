import { browser } from "wxt/browser";

/** Stockage clé/valeur minimal, pour pouvoir remplacer celui du navigateur dans les tests. */
export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export function memoryStore(): KeyValueStore {
  const data = new Map<string, unknown>();
  return {
    get: async (key) => data.get(key),
    set: async (key, value) => void data.set(key, value),
    remove: async (key) => void data.delete(key),
    keys: async () => [...data.keys()],
  };
}

/**
 * `browser.storage.local`, partagé entre les onglets et le service worker.
 * Un stockage indisponible (extension rechargée pendant que la page est ouverte, quota)
 * équivaut à un stockage vide : on perd le cache, pas l'écran.
 */
export function extensionStore(): KeyValueStore {
  const safely = async <T>(run: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await run();
    } catch {
      return fallback;
    }
  };
  return {
    get: (key) =>
      safely(async () => (await browser.storage.local.get(key))[key] as unknown, undefined),
    set: (key, value) => safely(() => browser.storage.local.set({ [key]: value }), undefined),
    remove: (key) => safely(() => browser.storage.local.remove(key), undefined),
    keys: () => safely(async () => Object.keys(await browser.storage.local.get(null)), []),
  };
}
