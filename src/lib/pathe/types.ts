/** Types du domaine : ce que l'interface manipule, indépendamment du format de Pathé. */

export interface Cinema {
  slug: string;
  name: string;
  city: string;
}

export interface Film {
  slug: string;
  title: string;
  /** Jours « AAAA-MM-JJ » qui ont des séances, dans l'ordre. */
  days: string[];
  /** Nombre de séances dans les prochaines 24 h, pour trier. */
  soonCount: number;
}

/** Identifiants d'une séance sur s.pathe.fr, lus dans le lien de réservation. */
export interface SessionRef {
  cinemaId: string;
  sessionId: string;
}

export interface Showtime {
  /** Clé unique, tous cinémas et tous jours confondus. */
  id: string;
  /** Heure de Paris, « AAAA-MM-JJ HH:MM:SS ». */
  startsAt: string;
  endsAt: string | null;
  /** Fin des ventes, en ms. Souvent après le début de la séance. */
  salesEndAt: number | null;
  badges: string[];
  /** « Salle 16 », « IMAX », « 4DX ». */
  room: string;
  capacity: number | null;
  /** Pathé a fermé les ventes, même si un siège isolé reste marqué libre sur le plan. */
  soldOut: boolean;
  /** Statut brut de Pathé quand il n'est ni « available » ni « soldout ». */
  unusualStatus: string | null;
  /** `null` si la séance ne se réserve pas en ligne : pas de plan possible. */
  booking: { ref: SessionRef; url: string } | null;
}

export type SeatKind = "standard" | "sofa" | "wheelchair" | "companion" | "special";

export interface Seat {
  row: number;
  col: number;
  /** « A15 ». */
  label: string;
  kind: SeatKind;
  /** Type brut de Pathé (« STD », « DIS »…), affiché pour les sièges spéciaux. */
  type: string;
  /** Dans le même canapé que la place de gauche. */
  linked: boolean;
  taken: boolean;
}

/** Forme d'une salle, la même pour toutes ses séances. */
export interface RoomLayout {
  room: string;
  rows: { index: number; name: string }[];
  rowCount: number;
  colCount: number;
  seats: Omit<Seat, "taken">[];
  capacity: number;
}

/** Places occupées d'une séance, réponse de `/seating`. */
export interface Occupancy {
  occupied: number;
  /** Positions « rangée:colonne » des sièges pris. */
  takenPositions: string[];
}

export interface SeatPlan extends RoomLayout {
  seats: Seat[];
  occupied: number;
  free: number;
  /** Parmi les places libres, combien d'emplacements fauteuil roulant. */
  freeWheelchair: number;
  fetchedAt: number;
}
