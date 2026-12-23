import type { z } from "zod";
import { PatheError } from "./errors";
import { RequestQueue } from "./queue";
import type { KeyValueStore } from "./store";

const BLOCKED_KEY = "blockedUntil";
/** Pause imposée après un 403 ou un 429. */
export const COOLDOWN_MS = 5 * 60_000;
const TIMEOUT_MS = 15_000;

export interface HttpOptions {
  fetch: typeof fetch;
  /** Stockage partagé : la pause vaut pour tous les onglets et survit à un rechargement. */
  store: KeyValueStore;
  minIntervalMs?: number | undefined;
}

/**
 * Seul point de passage vers Pathé : file d'appels, arrêt sur 403/429, validation Zod.
 */
export class Http {
  private readonly queue: RequestQueue;
  private readonly options: HttpOptions;

  constructor(options: HttpOptions) {
    this.options = options;
    this.queue = new RequestQueue(options.minIntervalMs);
  }

  json<S extends z.ZodType>(url: string, schema: S, init: RequestInit = {}): Promise<z.output<S>> {
    const endpoint = new URL(url).pathname;
    return this.queue.add(async () => {
      // Vérifié au départ de chaque requête : un 403 arrête aussi celles qui attendaient.
      const blockedUntil = Number((await this.options.store.get(BLOCKED_KEY)) ?? 0);
      if (blockedUntil > Date.now()) {
        throw new PatheError("limited", { endpoint, retryAt: blockedUntil });
      }

      let status: number;
      let body: string;
      try {
        const response = await this.options.fetch(url, {
          ...init,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        status = response.status;
        body = await response.text();
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        throw new PatheError("network", { endpoint, detail });
      }

      if (status === 403 || status === 429) {
        const retryAt = Date.now() + COOLDOWN_MS;
        await this.options.store.set(BLOCKED_KEY, retryAt);
        throw new PatheError("limited", { endpoint, detail: `HTTP ${status}`, retryAt });
      }
      if (status === 401) throw new PatheError("unauthorized", { endpoint, detail: "HTTP 401" });
      if (status < 200 || status > 299) {
        throw new PatheError("http", { endpoint, detail: `HTTP ${status}` });
      }

      let data: unknown;
      try {
        data = JSON.parse(body);
      } catch {
        throw new PatheError("format", { endpoint, detail: "la réponse n'est pas du JSON" });
      }
      const parsed = schema.safeParse(data);
      if (!parsed.success) {
        // Chemin et type attendu seulement, jamais les valeurs reçues.
        const detail = parsed.error.issues
          .slice(0, 5)
          .map((issue) => `${issue.path.join(".") || "(racine)"} : ${issue.code}`)
          .join(" ; ");
        throw new PatheError("format", { endpoint, detail });
      }
      return parsed.data;
    });
  }
}
