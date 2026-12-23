import { useEffect, useRef } from "preact/hooks";
import { hourMinute } from "../lib/clock";
import type { SeatPlan, Showtime } from "../lib/pathe/types";
import { apartLabel, plural, SPOT_LABEL, type Verdict } from "./verdict";

/** Part de la salle encore libre : plus la barre est longue, plus il y a de choix. */
function FreeBar({ plan }: { plan: SeatPlan | null }) {
  const ratio = plan ? Math.min(1, plan.free / plan.capacity) : 0;
  return (
    <span class="bar" aria-hidden="true">
      <span style={{ width: `${ratio * 100}%` }} />
    </span>
  );
}

const MESSAGE = {
  loading: "…",
  unknown: "Places inconnues",
  offline: "Pas de réservation en ligne",
  full: "COMPLET",
} as const;

function VerdictView({ verdict, together }: { verdict: Verdict; together: number }) {
  if (verdict.kind !== "fits" && verdict.kind !== "apart") {
    return (
      <span
        class={`verdict ${verdict.kind}`}
        aria-label={verdict.kind === "loading" ? "Places en cours de chargement" : undefined}
      >
        <strong>{MESSAGE[verdict.kind]}</strong>
        {verdict.kind === "loading" && <FreeBar plan={null} />}
      </span>
    );
  }
  const { plan } = verdict;
  return (
    <span class={`verdict ${verdict.kind} ${verdict.kind === "fits" ? verdict.block.spot : ""}`}>
      {verdict.kind === "apart" ? (
        <strong>{apartLabel(plan, together)}</strong>
      ) : (
        <strong>
          ✓ {together === 1 ? "De la place" : `${together} côte à côte`}
          <small>
            {together === 1
              ? SPOT_LABEL[verdict.block.spot].replace("placées", "placée")
              : SPOT_LABEL[verdict.block.spot]}
          </small>
        </strong>
      )}
      <FreeBar plan={plan} />
      <small class="left">{plural(plan.free, "place", "places")}</small>
    </span>
  );
}

interface Props {
  showtimes: Showtime[];
  verdicts: ReadonlyMap<string, Verdict>;
  together: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Liste des séances. Les flèches ↑ et ↓ sont gérées par l'écran. */
export function ShowtimeList({ showtimes, verdicts, together, selectedId, onSelect }: Props) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);
  // Pathé marque presque toutes ses séances « PMR » : le badge n'aide que s'il les distingue.
  const allWheelchair = showtimes.every((showtime) => showtime.badges.includes("PMR"));
  return (
    <ul class="showtimes" ref={list}>
      {showtimes.map((showtime) => {
        const verdict = verdicts.get(showtime.id) ?? { kind: "loading" };
        return (
          <li key={showtime.id}>
            <button
              type="button"
              class={verdict.kind}
              data-id={showtime.id}
              aria-current={showtime.id === selectedId}
              onClick={() => onSelect(showtime.id)}
            >
              <span class="time">
                {hourMinute(showtime.startsAt)}
                {showtime.endsAt && <small>fin {hourMinute(showtime.endsAt)}</small>}
              </span>
              <span class="where">
                <span class="room">{showtime.room}</span>
                {showtime.badges
                  .filter((badge) => badge !== showtime.room && !(allWheelchair && badge === "PMR"))
                  .map((badge) => (
                    <span class="badge" key={badge}>
                      {badge}
                    </span>
                  ))}
                {showtime.unusualStatus && <span class="badge warn">{showtime.unusualStatus}</span>}
              </span>
              <VerdictView verdict={verdict} together={together} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
