import { fillLayout } from "@/lib/pathe/normalize";
import type { SeatKind, SeatPlan } from "@/lib/pathe/types";

const KINDS: Record<string, SeatKind> = { w: "wheelchair", c: "companion", "*": "special" };

/**
 * Une salle dessinée au clavier, le fond en premier et l'écran après la dernière ligne :
 * « . » libre, « x » pris, « w » fauteuil roulant, « c » accompagnateur, « * » spécial,
 * espace = allée.
 */
export function room(drawing: string[]): SeatPlan {
  const cells = drawing.flatMap((line, row) =>
    [...line].flatMap((cell, col) => (cell === " " ? [] : [{ cell, row, col }])),
  );
  const name = (row: number) => String.fromCharCode(65 + row);
  const taken = cells.filter(({ cell }) => cell === "x").map(({ row, col }) => `${row}:${col}`);
  return fillLayout(
    {
      room: "",
      rows: drawing.map((_, index) => ({ index, name: name(index) })),
      rowCount: drawing.length,
      colCount: Math.max(0, ...drawing.map((line) => line.length)),
      seats: cells.map(({ cell, row, col }) => ({
        row,
        col,
        label: `${name(row)}${col + 1}`,
        kind: KINDS[cell] ?? "standard",
        type: "STD",
      })),
      capacity: cells.length,
    },
    { occupied: taken.length, takenPositions: taken },
    Date.now(),
  );
}
