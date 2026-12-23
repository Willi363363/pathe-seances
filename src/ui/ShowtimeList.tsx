import { useEffect, useRef } from "preact/hooks";
import { hourMinute } from "../lib/clock";
import type { Showtime } from "../lib/pathe/types";
import type { Gauge } from "./hooks";

/** Places restantes, ou `null` si on ne sait pas. */
export function remaining(showtime: Showtime, gauge: Gauge | undefined): number | null {
  if (!gauge || gauge === "error") return null;
  const capacity = gauge.capacity ?? showtime.capacity;
  return capacity === null ? null : Math.max(0, capacity - gauge.occupied);
}

function GaugeView({ showtime, gauge }: { showtime: Showtime; gauge: Gauge | undefined }) {
  if (!showtime.booking) return <span class="gauge-text muted">Pas de réservation en ligne</span>;
  if (!gauge) {
    return (
      <span class="gauge loading" aria-label="Places en cours de chargement">
        <span class="bar" />
        <span class="gauge-text">…</span>
      </span>
    );
  }
  const free = remaining(showtime, gauge);
  if (gauge === "error" || free === null) {
    return <span class="gauge-text muted">Places inconnues</span>;
  }
  const capacity = gauge.capacity ?? showtime.capacity!;
  const ratio = Math.min(1, gauge.occupied / capacity);
  const level = free === 0 ? "full" : ratio > 0.85 ? "high" : ratio >= 0.5 ? "medium" : "low";
  return (
    <span class={`gauge ${level}`}>
      <span class="bar">
        <span style={{ width: `${ratio * 100}%` }} />
      </span>
      <span class="gauge-text">
        {free === 0 ? "COMPLET" : `${free} ${free > 1 ? "places" : "place"}`}
      </span>
    </span>
  );
}

interface Props {
  showtimes: Showtime[];
  gauges: Record<string, Gauge>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Liste des séances. Les flèches ↑ et ↓ sont gérées par le panneau. */
export function ShowtimeList({ showtimes, gauges, selectedId, onSelect }: Props) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);
  return (
    <ul class="showtimes" ref={list}>
      {showtimes.map((showtime) => (
        <li key={showtime.id}>
          <button
            type="button"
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
                .filter((badge) => badge !== showtime.room)
                .map((badge) => (
                  <span class="badge" key={badge}>
                    {badge}
                  </span>
                ))}
              {showtime.unusualStatus && <span class="badge warn">{showtime.unusualStatus}</span>}
            </span>
            <GaugeView showtime={showtime} gauge={gauges[showtime.id]} />
          </button>
        </li>
      ))}
    </ul>
  );
}
