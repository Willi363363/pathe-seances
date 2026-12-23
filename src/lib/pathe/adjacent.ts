import type { Seat, SeatPlan } from "./types";

/** Où se trouvent des places dans la salle, en un mot. */
export type Spot = "good" | "side" | "near" | "front" | "back";

/** Des places libres côte à côte. */
export interface Block {
  seats: Seat[];
  spot: Spot;
}

/** Profondeur visée, de 0 (contre l'écran) à 1 (dernier rang) : aux deux tiers de la salle. */
const IDEAL_DEPTH = 2 / 3;

/** Les emplacements fauteuil roulant et accompagnateur ne sont jamais proposés. */
const isOffered = (seat: Seat) =>
  !seat.taken && seat.kind !== "wheelchair" && seat.kind !== "companion";

/** Suites de places libres qui se touchent. Une allée ou une case vide coupe la suite. */
export function freeRuns(plan: SeatPlan): Seat[][] {
  const runs: Seat[][] = [];
  const seats = plan.seats.filter(isOffered).sort((a, b) => a.row - b.row || a.col - b.col);
  let previous: Seat | undefined;
  for (const seat of seats) {
    if (previous && previous.row === seat.row && previous.col + 1 === seat.col) {
      runs.at(-1)!.push(seat);
    } else {
      runs.push([seat]);
    }
    previous = seat;
  }
  return runs;
}

/** Ces places laissent-elles une partie d'un canapé à quelqu'un d'autre ? */
function splitsSofa(plan: SeatPlan, seats: Seat[]): boolean {
  const last = seats.at(-1)!;
  const next = plan.seats.find((seat) => seat.row === last.row && seat.col === last.col + 1);
  return seats[0]!.linked || Boolean(next?.linked);
}

/** Plusieurs places d'un seul et même canapé. */
const inOneSofa = (seats: Seat[]) => seats.length > 1 && seats.slice(1).every((s) => s.linked);

/**
 * Les `count` places côte à côte les mieux situées : centrées, vers les deux tiers de la salle.
 * `null` s'il n'y en a pas. C'est une convention de spectateur, pas une norme.
 * Un canapé se prend en entier, sauf à deux dans un canapé de trois.
 */
export function bestBlock(plan: SeatPlan, count: number): Block | null {
  const cols = plan.seats.map((seat) => seat.col);
  const firstCol = Math.min(...cols);
  const halfWidth = Math.max(1, (Math.max(...cols) - firstCol) / 2);
  const middle = firstCol + halfWidth;
  // L'écran est du côté du dernier indice de rangée (docs/DECISIONS.md, Q8).
  const lastRow = Math.max(1, ...plan.seats.map((seat) => seat.row));

  let best: Block | null = null;
  let bestDistance = Infinity;
  for (const run of freeRuns(plan)) {
    for (let start = 0; start + count <= run.length; start++) {
      const seats = run.slice(start, start + count);
      const splits = splitsSofa(plan, seats);
      if (splits && !inOneSofa(seats)) continue;
      const side = Math.abs((seats[0]!.col + seats.at(-1)!.col) / 2 - middle) / halfWidth;
      const depth = 1 - seats[0]!.row / lastRow;
      // Être trop près de l'écran gêne plus qu'être un peu décalé.
      const distance = Math.hypot(side, 1.5 * (depth - IDEAL_DEPTH)) + (splits ? 1 : 0);
      const spot = spotOf(side, depth);
      const better =
        spot === "good" && best?.spot !== "good"
          ? true
          : distance < bestDistance && (spot === "good" || best?.spot !== "good");
      if (better) {
        bestDistance = distance;
        best = { seats, spot };
      }
    }
  }
  return best;
}

function spotOf(side: number, depth: number): Spot {
  if (depth < 0.25) return "front";
  if (depth < 0.42) return "near";
  if (side > 0.55) return "side";
  return depth > 0.95 ? "back" : "good";
}

/** « H12 », « H12 et H13 », « H12 à H15 ». */
export function blockLabel({ seats }: Block): string {
  const first = seats[0]!.label;
  const last = seats.at(-1)!.label;
  if (seats.length === 1) return first;
  return `${first} ${seats.length === 2 ? "et" : "à"} ${last}`;
}
