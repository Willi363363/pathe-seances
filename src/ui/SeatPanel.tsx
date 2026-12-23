import { useEffect, useMemo, useRef } from "preact/hooks";
import { agoLabel, hourMinute } from "../lib/clock";
import type { PatheError } from "../lib/errors";
import { blockLabel } from "../lib/pathe/adjacent";
import type { SeatPlan, Showtime } from "../lib/pathe/types";
import { ErrorNotice } from "./ErrorNotice";
import { SeatLegend, SeatMap } from "./SeatMap";
import { apartLabel, plural, SPOT_LABEL, type Verdict } from "./verdict";

interface Props {
  showtime: Showtime;
  /** « Sam. 26 déc. » */
  day: string;
  plan: SeatPlan | null;
  verdict: Verdict;
  together: number;
  /** Les erreurs `limited` sont affichées une seule fois, en haut de l'écran. */
  error: PatheError | null;
  busy: boolean;
  now: number;
  /** Présent quand le plan couvre toute la largeur : revient à la liste. */
  onBack: (() => void) | null;
  onRefresh: () => void;
  onRetry: () => void;
  onReserve: (url: string) => void;
}

function headline(verdict: Verdict, showtime: Showtime, together: number): string {
  if (verdict.kind === "full") {
    return showtime.soldOut ? "COMPLET : Pathé a fermé les ventes" : "COMPLET";
  }
  if (verdict.kind === "apart") {
    const label = apartLabel(verdict.plan, together);
    return together === 1 ? label : `${label} : pas ${together} côte à côte`;
  }
  if (verdict.kind !== "fits") return "";
  const spot = SPOT_LABEL[verdict.block.spot];
  const seats = blockLabel(verdict.block);
  return together === 1
    ? `${seats} est libre, ${spot.replace("placées", "placée")}`
    : `${seats} sont libres, ${spot}`;
}

function freeLabel(plan: SeatPlan): string {
  const count = `${plural(plan.free, "place libre", "places libres")} / ${plan.capacity}`;
  return plan.freeWheelchair > 0 ? `${count} (dont ${plan.freeWheelchair} PMR)` : count;
}

export function SeatPanel(props: Props) {
  const { showtime, plan, verdict, together, error, busy, now, onBack } = props;
  const block = verdict.kind === "fits" ? verdict.block : null;

  // En plein écran, le lecteur d'écran et le clavier doivent suivre.
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);

  // L'écran se redessine toutes les 10 s pour les heures : pas la peine de refaire 400 sièges.
  const drawing = useMemo(
    () => plan && <SeatMap plan={plan} block={block} together={together} />,
    [plan, block, together],
  );

  return (
    <section class="plan" aria-label="Plan de salle" aria-busy={busy}>
      <div class="plan-head">
        {onBack && (
          <button type="button" ref={back} onClick={onBack}>
            ← Séances
          </button>
        )}
        <h2>
          {[hourMinute(showtime.startsAt), showtime.room, ...showtime.badges]
            .filter((part, index, parts) => parts.indexOf(part) === index)
            .join(" · ")}
          <small>{props.day}</small>
        </h2>
      </div>

      <div class="plan-body">
        {drawing}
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
            <SeatLegend plan={plan} block={block} together={together} />
            <p class={`headline ${verdict.kind}`} role="status">
              {headline(verdict, showtime, together)}
            </p>
            <p class="updated">
              {freeLabel(plan)} · {agoLabel(plan.fetchedAt, now)}
              <button
                type="button"
                class="refresh"
                disabled={busy || error?.kind === "limited"}
                onClick={props.onRefresh}
              >
                Actualiser
              </button>
            </p>
          </div>
        )}
        {showtime.booking && !showtime.soldOut && (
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
