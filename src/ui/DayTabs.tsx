import { useEffect, useRef } from "preact/hooks";
import { dayLabel } from "../lib/clock";
import { plural } from "./verdict";

/** Onglet qui cherche dans tous les jours à la fois. */
export const ALL_DAYS = "all";

interface Props {
  days: string[];
  today: string;
  /** Un jour « AAAA-MM-JJ », ou `ALL_DAYS`. */
  value: string;
  /** Séances qui conviennent, par jour ; absent tant que le jour n'est pas entièrement vérifié. */
  counts: ReadonlyMap<string, number>;
  onChange: (value: string) => void;
}

export function DayTabs({ days, today, value, counts, onChange }: Props) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [value]);
  const tab = (key: string, label: string) => {
    const count = counts.get(key);
    return (
      <button
        type="button"
        key={key}
        aria-current={key === value ? "date" : undefined}
        class={count === 0 ? "none" : undefined}
        onClick={() => onChange(key)}
      >
        {label}
        {count !== undefined && <small>{plural(count, "séance", "séances")}</small>}
      </button>
    );
  };
  return (
    <nav class="days" aria-label="Jour" ref={nav}>
      {days.length > 1 && tab(ALL_DAYS, "Tous les jours")}
      {days.map((day) => tab(day, dayLabel(day, today)))}
    </nav>
  );
}
