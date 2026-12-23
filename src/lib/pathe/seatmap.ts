import type { z } from "zod";
import { TtlCache } from "../cache";
import { PatheError } from "../errors";
import type { Http } from "../http";
import { memoryStore } from "../store";
import { toOccupancy, toSeatPlan } from "./normalize";
import { seatingSchema, seatMapSchema, tokenSchema } from "./schemas";
import type { Occupancy, SeatPlan, SessionRef } from "./types";

const BASE = "https://s.pathe.fr";
/** Durée de vie du plan et des places prises, et période du rafraîchissement automatique. */
export const LIVE_TTL_MS = 2 * 60_000;
/** On renouvelle le jeton un peu avant son expiration. */
const TOKEN_MARGIN_MS = 60_000;

/**
 * Plan de salle et places prises. À n'utiliser que depuis une page https://s.pathe.fr :
 * partout ailleurs, ces endpoints sont refusés (docs/API-PATHE.md).
 * Lecture seule : aucun siège n'est sélectionné, aucune commande n'est créée.
 * Rien n'est écrit sur le disque, jeton compris.
 */
export class SeatClient {
  private readonly http: Http;
  /** Résolue quand la page officielle a fini de se charger. */
  private readonly pageReady: Promise<unknown>;
  private readonly cache = new TtlCache(memoryStore());
  private token: { value: string; expiresAt: number } | null = null;

  constructor(http: Http, pageReady: Promise<unknown> = Promise.resolve()) {
    this.http = http;
    this.pageReady = pageReady;
  }

  /** Places prises : la source légère, pour les jauges de la liste. */
  occupancy(ref: SessionRef, options: { fresh?: boolean } = {}): Promise<Occupancy> {
    const path = `/api/order/fr-FR/${ref.cinemaId}/${ref.sessionId}/seating`;
    return this.cache.remember(
      path,
      LIVE_TTL_MS,
      async () => toOccupancy((await this.get(path, seatingSchema))[0]!),
      options,
    );
  }

  /** Plan complet : géométrie de la salle et places prises. */
  async plan(ref: SessionRef, options: { fresh?: boolean } = {}): Promise<SeatPlan> {
    const path = `/api/seatmap/fr-FR/${ref.cinemaId}/${ref.sessionId}/map`;
    const { map, fetchedAt } = await this.cache.remember(
      path,
      LIVE_TTL_MS,
      async () => ({ map: (await this.get(path, seatMapSchema)).maps[0]!, fetchedAt: Date.now() }),
      options,
    );
    return toSeatPlan(map, await this.occupancy(ref, options), fetchedAt);
  }

  private async get<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
    await this.pageReady;
    const request = async () =>
      this.http.json(BASE + path, schema, {
        headers: { Authorization: `Bearer ${await this.getToken()}` },
      });
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof PatheError) || error.kind !== "unauthorized") throw error;
      // Jeton refusé : on le renouvelle une fois, pas plus.
      this.token = null;
      return request();
    }
  }

  private async getToken(): Promise<string> {
    if (!this.token || this.token.expiresAt <= Date.now()) {
      await this.cache.remember("token", 0, async () => {
        const raw = await this.http.json(`${BASE}/oauth/api/jwt/token`, tokenSchema, {
          method: "POST",
        });
        this.token = {
          value: raw.access_token,
          expiresAt: Date.now() + raw.expires_in * 1000 - TOKEN_MARGIN_MS,
        };
      });
    }
    return this.token!.value;
  }
}
