import type { z } from "zod";
import { TtlCache } from "../cache";
import { PatheError } from "../errors";
import type { Http } from "../http";
import { type KeyValueStore, memoryStore } from "../store";
import { fillLayout, layoutIsOutdated, toOccupancy, toRoomLayout, toSeatPlan } from "./normalize";
import { seatingSchema, seatMapSchema, tokenSchema } from "./schemas";
import type { SeatPlan, SessionRef, Showtime } from "./types";

const BASE = "https://s.pathe.fr";
/** Durée de vie du plan et des places prises, et période du rafraîchissement automatique. */
export const LIVE_TTL_MS = 2 * 60_000;
/** On renouvelle le jeton un peu avant son expiration. */
const TOKEN_MARGIN_MS = 60_000;

/** Une salle ne change presque jamais de forme. */
const LAYOUT_TTL_MS = 7 * 24 * 60 * 60_000;

/**
 * Plan de salle et places prises. À n'utiliser que depuis une page https://s.pathe.fr :
 * partout ailleurs, ces endpoints sont refusés (docs/API-PATHE.md).
 * Lecture seule : aucun siège n'est sélectionné, aucune commande n'est créée.
 * Le jeton et les places prises restent en mémoire ; seule la forme des salles est gardée.
 */
export class SeatClient {
  private readonly http: Http;
  /** Résolue quand la page officielle est prête. */
  private readonly pageReady: Promise<unknown>;
  private readonly live = new TtlCache(memoryStore());
  private readonly layouts: TtlCache;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(http: Http, store: KeyValueStore, pageReady: Promise<unknown> = Promise.resolve()) {
    this.http = http;
    this.layouts = new TtlCache(store);
    this.pageReady = pageReady;
  }

  /**
   * Plan d'une séance de la liste, en une seule requête dès que la forme de la salle est connue.
   * Il ne voit que les places vendues : `plan` le confirme quand on ouvre la séance.
   */
  async quickPlan(showtime: Showtime): Promise<SeatPlan> {
    const { ref } = showtime.booking!;
    const key = `layout:${ref.cinemaId}:${showtime.room}:${showtime.capacity}`;
    const [{ occupancy, fetchedAt }, layout] = await Promise.all([
      this.seating(ref),
      this.layouts.remember(key, LAYOUT_TTL_MS, async () =>
        toRoomLayout((await this.map(ref)).map),
      ),
    ]);
    if (layoutIsOutdated(layout, occupancy)) return this.plan(ref);
    return fillLayout(layout, occupancy, fetchedAt);
  }

  /** Plan complet d'une séance, d'après les deux sources de Pathé. */
  async plan(ref: SessionRef, options: { fresh?: boolean } = {}): Promise<SeatPlan> {
    const [{ map }, { occupancy, fetchedAt }] = await Promise.all([
      this.map(ref, options),
      this.seating(ref, options),
    ]);
    return toSeatPlan(map, occupancy, fetchedAt);
  }

  private seating({ cinemaId, sessionId }: SessionRef, options: { fresh?: boolean } = {}) {
    const path = `/api/order/fr-FR/${cinemaId}/${sessionId}/seating`;
    const load = async () => ({
      occupancy: toOccupancy((await this.get(path, seatingSchema))[0]!),
      fetchedAt: Date.now(),
    });
    return this.live.remember(path, LIVE_TTL_MS, load, options);
  }

  private map({ cinemaId, sessionId }: SessionRef, options: { fresh?: boolean } = {}) {
    const path = `/api/seatmap/fr-FR/${cinemaId}/${sessionId}/map`;
    const load = async () => ({ map: (await this.get(path, seatMapSchema)).maps[0]! });
    return this.live.remember(path, LIVE_TTL_MS, load, options);
  }

  private async get<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
    await this.pageReady;
    let used = "";
    const request = async () => {
      used = await this.getToken();
      return this.http.json(BASE + path, schema, { headers: { Authorization: `Bearer ${used}` } });
    };
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof PatheError) || error.kind !== "unauthorized") throw error;
      // Jeton refusé : on le renouvelle une fois, pas plus, et sans jeter celui qu'une autre
      // requête viendrait d'obtenir.
      if (this.token?.value === used) this.token = null;
      return request();
    }
  }

  private async getToken(): Promise<string> {
    if (!this.token || this.token.expiresAt <= Date.now()) {
      await this.live.remember("token", 0, async () => {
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
