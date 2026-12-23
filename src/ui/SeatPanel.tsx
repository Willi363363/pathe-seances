import { agoLabel, hourMinute } from "../lib/clock";
import type { PatheError } from "../lib/errors";
import type { SeatPlan, Showtime } from "../lib/pathe/types";
import { ErrorNotice } from "./ErrorNotice";
import { SeatLegend, SeatMap } from "./SeatMap";

interface Props {
  showtime: Showtime;
  plan: SeatPlan | null;
  /** Les erreurs `limited` sont affichées une seule fois, en haut de l'écran. */
  error: PatheError | null;
  busy: boolean;
  now: number;
  onRefresh: () => void;
  onRetry: () => void;
  onReserve: (url: string) => void;
}

function freeLabel(plan: SeatPlan): string {
  if (plan.free === 0) return "COMPLET";
  const count = `${plan.free} ${plan.free > 1 ? "places libres" : "place libre"} / ${plan.capacity}`;
  return plan.freeWheelchair > 0 ? `${count} (dont ${plan.freeWheelchair} PMR)` : count;
}

export function SeatPanel(props: Props) {
  const { showtime, plan, error, busy, now } = props;
  return (
    <section class="plan" aria-label="Plan de salle" aria-busy={busy}>
      <h2>
        {[hourMinute(showtime.startsAt), showtime.room, ...showtime.badges]
          .filter((part, index, parts) => parts.indexOf(part) === index)
          .join(" · ")}
      </h2>

      <div class="plan-body">
        {plan && <SeatMap plan={plan} />}
        {!plan && busy && (
          <div class="skeleton" role="status" aria-label="Plan en cours de chargement" />
        )}
        {!showtime.booking && (
          <p class="notice">
            Cette séance ne se réserve pas en ligne : Pathé ne donne pas son plan.
          </p>
        )}
        {!plan && error?.kind === "limited" && <p class="notice">Plan non chargé.</p>}
      </div>
      {error && error.kind !== "limited" && (
        <ErrorNotice error={error} subject="Le plan de salle" now={now} onRetry={props.onRetry} />
      )}

      <footer>
        {plan && (
          <div class="plan-info">
            <SeatLegend plan={plan} />
            <p class={`free-count ${plan.free === 0 ? "full" : ""}`} role="status">
              {freeLabel(plan)}
            </p>
            <p class="updated">
              Mis à jour {agoLabel(plan.fetchedAt, now)}
              <button
                type="button"
                class="refresh"
                aria-label="Actualiser le plan"
                title="Actualiser le plan"
                disabled={busy || error?.kind === "limited"}
                onClick={props.onRefresh}
              >
                ↻
              </button>
            </p>
          </div>
        )}
        {showtime.booking && (
          <button
            type="button"
            class="reserve"
            onClick={() => props.onReserve(showtime.booking!.url)}
          >
            Réserver cette séance →
          </button>
        )}
      </footer>
    </section>
  );
}
