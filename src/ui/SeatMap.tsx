import type { Seat, SeatPlan } from "../lib/pathe/types";

/**
 * L'écran est dessiné en bas, et la rangée d'indice 0 en haut, comme sur le site de Pathé
 * d'après docs/UI.md. Si le vrai plan est dans l'autre sens, c'est ici que ça se change.
 */
const SCREEN: "top" | "bottom" = "bottom";

const CELL = 24;
const SEAT = 18;
/** Marge pour les noms de rangée. */
const GUTTER = 24;
const SCREEN_HEIGHT = 34;

const KIND_LABEL = {
  standard: "",
  wheelchair: "emplacement fauteuil roulant",
  companion: "place accompagnateur",
  special: "siège spécial",
} as const;

export function describeSeat(seat: Seat): string {
  const kind =
    seat.kind === "special" ? `${KIND_LABEL.special} ${seat.type}` : KIND_LABEL[seat.kind];
  return [seat.label, kind, seat.taken ? "occupé" : "libre"].filter(Boolean).join(", ");
}

/**
 * Le dessin d'un siège, centré sur (0, 0). L'état se lit à la forme, pas seulement à la couleur :
 * libre = contour vide, pris = plein avec une croix. Un symbole distingue les places PMR,
 * accompagnateur et spéciales.
 */
export function SeatShape({ kind, taken }: Pick<Seat, "kind" | "taken">) {
  const half = SEAT / 2;
  const symbol = { standard: "", wheelchair: "♿", companion: "A", special: "★" }[kind];
  return (
    <g class={`seat ${kind} ${taken ? "taken" : "free"}`}>
      <rect x={-half} y={-half} width={SEAT} height={SEAT} rx={kind === "standard" ? 6 : 2} />
      {taken ? (
        <path d="M-4 -4 L4 4 M4 -4 L-4 4" />
      ) : (
        symbol && (
          <text text-anchor="middle" dominant-baseline="central">
            {symbol}
          </text>
        )
      )}
    </g>
  );
}

/** Plan de salle en SVG. Lecture seule : aucun siège n'est cliquable. */
export function SeatMap({ plan }: { plan: SeatPlan }) {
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
          <SeatShape kind={seat.kind} taken={seat.taken} />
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

const LEGEND: { kind: Seat["kind"]; taken: boolean; label: string }[] = [
  { kind: "standard", taken: false, label: "libre" },
  { kind: "standard", taken: true, label: "pris" },
  { kind: "wheelchair", taken: false, label: "PMR" },
  { kind: "companion", taken: false, label: "accompagnateur" },
  { kind: "special", taken: false, label: "siège spécial" },
];

/** Légende, réduite aux types de sièges présents dans la salle. */
export function SeatLegend({ plan }: { plan: SeatPlan }) {
  const kinds = new Set(plan.seats.map((seat) => seat.kind));
  return (
    <ul class="legend" aria-label="Légende">
      {LEGEND.filter(({ kind }) => kind === "standard" || kinds.has(kind)).map((item) => (
        <li key={item.label}>
          <svg viewBox="-10 -10 20 20" aria-hidden="true">
            <SeatShape kind={item.kind} taken={item.taken} />
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  );
}
