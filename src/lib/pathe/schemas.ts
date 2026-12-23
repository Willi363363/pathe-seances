import { z } from "zod";

// Sans ça, Zod essaie de générer du code à la volée, ce que la CSP des extensions interdit.
z.config({ jitless: true });

/**
 * Formes attendues des réponses Pathé (voir docs/API-PATHE.md).
 * On n'exige que les champs dont on se sert : un champ ajouté ou retiré ailleurs ne casse rien,
 * alors qu'un champ utile qui change donne une erreur `format` claire.
 */

/** Un objet vide peut arriver sous la forme `[]` depuis certains serveurs. */
const recordOf = <V extends z.ZodType>(value: V) =>
  z.preprocess((v) => (Array.isArray(v) && v.length === 0 ? {} : v), z.record(z.string(), value));

export const cinemasSchema = z.array(
  z.object({ slug: z.string(), name: z.string(), citySlug: z.string().nullish() }),
);

export const cinemaShowsSchema = z.object({
  shows: recordOf(
    z.object({
      days: recordOf(z.object({ bookable: z.boolean().nullish() })),
      next24ShowtimesCount: z.number().nullish(),
    }),
  ),
});

const titled = z.object({ slug: z.string(), title: z.string() });
/** Titres des films. Endpoint non vérifié : voir docs/API-PATHE.md §7. */
export const showTitlesSchema = z.union([
  z.array(titled),
  z.object({ shows: z.array(titled) }).transform((value) => value.shows),
]);

export const showtimesSchema = z.array(
  z.object({
    time: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/),
    endTime: z.string().nullish(),
    version: z.string().nullish(),
    tags: z.array(z.string()).nullish(),
    status: z.string().nullish(),
    reservabilityEnd: z.string().nullish(),
    refCmd: z.string().nullish(),
    auditoriumName: z.union([z.string(), z.number()]).nullish(),
    auditoriumCapacity: z.union([z.string(), z.number()]).nullish(),
  }),
);

export const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number(),
});

const rawSeatSchema = z.object({
  rowIndex: z.number(),
  seatIndex: z.number(),
  rowName: z.string().nullish(),
  seatName: z.union([z.string(), z.number()]).nullish(),
  seatType: z.string(),
  status: z.number(),
  companion: z.boolean().nullish(),
  /** Place dans un canapé : « L » à gauche, « M » au milieu, « R » à droite. */
  seatSide: z.string().nullish(),
});

export const seatMapSchema = z.object({
  maps: z
    .array(
      z.object({
        roomName: z.string().nullish(),
        rowCount: z.number(),
        colCount: z.number(),
        seatsTotalCount: z.number(),
        seats: z.array(z.array(rawSeatSchema)),
      }),
    )
    .min(1),
});

export const seatingSchema = z
  .array(
    z.object({
      seatsOccupied: z.number(),
      /** `null` tant qu'aucune place n'est vendue. */
      seats: z
        .array(z.object({ rowIndex: z.number(), seatIndex: z.number() }))
        .nullish()
        .transform((seats) => seats ?? []),
    }),
  )
  .min(1);

export type RawCinemas = z.output<typeof cinemasSchema>;
export type RawCinemaShows = z.output<typeof cinemaShowsSchema>;
export type RawShowtime = z.output<typeof showtimesSchema>[number];
export type RawSeatMap = z.output<typeof seatMapSchema>["maps"][number];
export type RawSeating = z.output<typeof seatingSchema>[number];
