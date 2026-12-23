import { type Block, freeRuns } from "../lib/pathe/adjacent";
import type { Seat, SeatPlan } from "../lib/pathe/types";

/**
 * L'écran est dessiné en bas, et la rangée d'indice 0 en haut, comme sur la page officielle
 * (comparé le 2026-12-23).
 */
const SCREEN: "top" | "bottom" = "bottom";

const CELL = 24;
const SEAT = 18;
/** Marge pour les noms de rangée. */
const GUTTER = 24;
const SCREEN_HEIGHT = 34;

const KIND_LABEL = {
  standard: "",
  sofa: "place en canapé",
  wheelchair: "emplacement fauteuil roulant",
  companion: "place accompagnateur",
  special: "siège spécial",
} as const;

export function describeSeat(seat: Seat): string {
  const kind =
    seat.kind === "special" ? `${KIND_LABEL.special} ${seat.type}` : KIND_LABEL[seat.kind];
  return [seat.label, kind, seat.taken ? "occupé" : "libre"].filter(Boolean).join(", ");
}

/** Ce que vaut un siège pour le nombre de places cherché. */
type Mark = "taken" | "free" | "alone" | "picked";

/**
 * Le dessin d'un siège, centré sur (0, 0). L'état se lit à la forme, pas seulement à la couleur :
 * conseillé = plein avec une coche, libre = contour, isolé = petit contour pointillé,
 * pris = plein avec une croix. Un symbole distingue les places PMR, accompagnateur et spéciales.
 */
export function SeatShape({ kind, mark }: { kind: Seat["kind"]; mark: Mark }) {
  const size = mark === "alone" ? SEAT - 6 : SEAT;
  const symbol = { standard: "", sofa: "", wheelchair: "♿", companion: "A", special: "★" }[kind];
  return (
    <g class={`seat ${kind} ${mark}`}>
      <rect
        x={-size / 2}
        y={-size / 2}
        width={size}
        height={size}
        rx={kind === "standard" || kind === "sofa" ? 6 : 2}
      />
      {mark === "taken" && <path d="M-4 -4 L4 4 M4 -4 L-4 4" />}
      {mark === "picked" && <path d="M-5 0 L-1.5 4 L5 -4" />}
      {symbol && (mark === "free" || mark === "alone") && (
        <text text-anchor="middle" dominant-baseline="central">
          {symbol}
        </text>
      )}
    </g>
  );
}

/** Relie une place de canapé à sa voisine de gauche. */
const SofaLink = ({ taken }: { taken: boolean }) => (
  <rect
    class={`sofa-link ${taken ? "taken" : ""}`}
    x={-CELL / 2 - (CELL - SEAT) / 2}
    y={-4}
    width={CELL - SEAT}
    height={8}
  />
);

interface Props {
  plan: SeatPlan;
  /** Les places conseillées. */
  block: Block | null;
  /** Nombre de places cherché : les places libres trop isolées sont estompées. */
  together: number;
}

const aloneSeats = (plan: SeatPlan, together: number) =>
  freeRuns(plan)
    .filter((run) => run.length < together)
    .flat();

/** Plan de salle en SVG. Lecture seule : aucun siège n'est cliquable. */
export function SeatMap({ plan, block, together }: Props) {
  const picked = new Set(block?.seats);
  const alone = new Set(aloneSeats(plan, together));
  const markOf = (seat: Seat): Mark => {
    if (seat.taken) return "taken";
    if (picked.has(seat)) return "picked";
    return alone.has(seat) ? "alone" : "free";
  };
  const cols = Math.max(plan.colCount, ...plan.seats.map((seat) => seat.col + 1));
  const rows = Math.max(plan.rowCount, ...plan.seats.map((seat) => seat.row + 1));
  const width = cols * CELL + 2 * GUTTER;
  const top = SCREEN === "top" ? SCREEN_HEIGHT : 0;
  const height = rows * CELL + SCREEN_HEIGHT;
  const x = (col: number) => GUTTER + (col + 0.5) * CELL;
  const y = (row: number) => top + (row + 0.5) * CELL;
  const screenY = SCREEN === "top" ? 6 : height - 6;

  return (
    <svg
      class="seatmap"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={`Plan de la salle, écran en ${SCREEN === "top" ? "haut" : "bas"}`}
    >
      {plan.rows.map((row) => (
        <g class="row-name" key={row.index} aria-hidden="true">
          {[GUTTER / 2, width - GUTTER / 2].map((position) => (
            <text
              key={position}
              x={position}
              y={y(row.index)}
              text-anchor="middle"
              dominant-baseline="central"
            >
              {row.name}
            </text>
          ))}
        </g>
      ))}
      {plan.seats.map((seat) => (
        <g
          key={`${seat.row}:${seat.col}`}
          transform={`translate(${x(seat.col)} ${y(seat.row)})`}
          role="img"
          aria-label={describeSeat(seat)}
        >
          <title>{describeSeat(seat)}</title>
          {seat.linked && <SofaLink taken={seat.taken} />}
          <SeatShape kind={seat.kind} mark={markOf(seat)} />
        </g>
      ))}
      <g class="screen" aria-hidden="true">
        <line x1={GUTTER * 2} x2={width - GUTTER * 2} y1={screenY} y2={screenY} />
        <text x={width / 2} y={SCREEN === "top" ? 20 : height - 18} text-anchor="middle">
          ÉCRAN
        </text>
      </g>
    </svg>
  );
}

/** Légende, réduite à ce qu'on voit dans la salle. */
export function SeatLegend({ plan, block, together }: Props) {
  const has = (kind: Seat["kind"]) => plan.seats.some((seat) => seat.kind === kind);
  const items: { kind: Seat["kind"]; mark: Mark; label: string; shown: boolean }[] = [
    {
      kind: "standard",
      mark: "picked",
      label: together > 1 ? "conseillées" : "conseillée",
      shown: block !== null,
    },
    { kind: "standard", mark: "free", label: "libre", shown: true },
    {
      kind: "standard",
      mark: "alone",
      label: "trop isolée",
      shown: aloneSeats(plan, together).length > 0,
    },
    { kind: "standard", mark: "taken", label: "prise", shown: true },
    { kind: "wheelchair", mark: "free", label: "PMR", shown: has("wheelchair") },
    { kind: "companion", mark: "free", label: "accompagnateur", shown: has("companion") },
    { kind: "special", mark: "free", label: "siège spécial", shown: has("special") },
  ];
  return (
    <ul class="legend" aria-label="Légende">
      {items
        .filter((item) => item.shown)
        .map((item) => (
          <li key={item.label}>
            <svg viewBox="-10 -10 20 20" aria-hidden="true">
              <SeatShape kind={item.kind} mark={item.mark} />
            </svg>
            {item.label}
          </li>
        ))}
      {has("sofa") && (
        <li>
          <svg class="wide" viewBox="-10 -10 44 20" aria-hidden="true">
            <SeatShape kind="sofa" mark="free" />
            <g transform={`translate(${CELL} 0)`}>
              <SofaLink taken={false} />
              <SeatShape kind="sofa" mark="free" />
            </g>
          </svg>
          canapé
        </li>
      )}
    </ul>
  );
}
