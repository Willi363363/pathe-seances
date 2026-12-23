import type { KeyValueStore } from "./store";

interface Entry {
  value: unknown;
  expiresAt: number;
}

/** À augmenter quand la forme des valeurs mises en cache change. */
const PREFIX = "cache:v3:";

/** Cache avec durée de vie, au-dessus d'un `KeyValueStore`. */
export class TtlCache {
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly store: KeyValueStore;

  constructor(store: KeyValueStore) {
    this.store = store;
  }

  /**
   * Rend la valeur en cache, ou la charge. Deux demandes simultanées de la même clé
   * partagent un seul chargement. Un échec n'est pas mis en cache.
   */
  async remember<T>(
    key: string,
    ttlMs: number,
    load: () => Promise<T>,
    options: { fresh?: boolean } = {},
  ): Promise<T> {
    const running = this.pending.get(key);
    if (running) return running as Promise<T>;

    const work = (async () => {
      if (!options.fresh) {
        const entry = (await this.store.get(PREFIX + key)) as Entry | undefined;
        if (entry && entry.expiresAt > Date.now()) return entry.value as T;
      }
      const value = await load();
      await this.store.set(PREFIX + key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })();
    this.pending.set(key, work);
    try {
      return await work;
    } finally {
      this.pending.delete(key);
    }
  }

  async forget(key: string): Promise<void> {
    await this.store.remove(PREFIX + key);
  }

  /** Efface les entrées périmées (et celles d'un ancien format) : on n'archive rien. */
  async purge(): Promise<void> {
    for (const key of await this.store.keys()) {
      if (!key.startsWith("cache:")) continue;
      const entry = (await this.store.get(key)) as Entry | undefined;
      if (!key.startsWith(PREFIX) || !entry || entry.expiresAt <= Date.now()) {
        await this.store.remove(key);
      }
    }
  }
}
