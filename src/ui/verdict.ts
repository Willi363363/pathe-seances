import { type Block, bestBlock, type Spot } from "../lib/pathe/adjacent";
import type { SeatPlan, Showtime } from "../lib/pathe/types";
import type { Known } from "./hooks";

/** Réponse à la seule question qui compte : y a-t-il N places côte à côte à cette séance ? */
export type Verdict =
  | { kind: "loading" | "unknown" | "offline" | "full" }
  /** Il reste des places, mais pas assez côte à côte. */
  | { kind: "apart"; plan: SeatPlan }
  | { kind: "fits"; plan: SeatPlan; block: Block };

/** Un plan ne change jamais une fois reçu : on ne cherche qu'une fois par nombre de places. */
const blocks = new WeakMap<SeatPlan, Map<number, Block | null>>();

function blockIn(plan: SeatPlan, together: number): Block | null {
  let byCount = blocks.get(plan);
  if (!byCount) blocks.set(plan, (byCount = new Map()));
  let block = byCount.get(together);
  if (block === undefined) byCount.set(together, (block = bestBlock(plan, together)));
  return block;
}

export function verdictOf(showtime: Showtime, known: Known | undefined, together: number): Verdict {
  if (!showtime.booking) return { kind: "offline" };
  // Il reste parfois un siège marqué libre, mais Pathé ne le vend plus.
  if (showtime.soldOut) return { kind: "full" };
  if (!known) return { kind: "loading" };
  if (known === "error") return { kind: "unknown" };
  if (known.free === 0) return { kind: "full" };
  const block = blockIn(known, together);
  return block ? { kind: "fits", plan: known, block } : { kind: "apart", plan: known };
}

export const SPOT_LABEL: Record<Spot, string> = {
  good: "bien placées",
  side: "sur le côté",
  near: "plutôt devant",
  front: "tout devant",
  back: "tout au fond",
};

/** Pourquoi des places restent sans convenir. */
export function apartLabel(plan: SeatPlan, together: number): string {
  if (together === 1) {
    const sofaLeft = plan.seats.some((seat) => seat.kind === "sofa" && !seat.taken);
    return sofaLeft ? "Canapés seulement" : "Places PMR seulement";
  }
  return plan.free < together ? "Pas assez de places" : "Places séparées";
}

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count > 1 ? many : one}`;

/** « 2 places côte à côte bien placées », ou « 1 place » quand on vient seul. */
export function togetherLabel(together: number, wellPlaced: boolean): string {
  if (together === 1) return wellPlaced ? "1 place bien placée" : "1 place";
  return `${together} places côte à côte${wellPlaced ? " bien placées" : ""}`;
}
