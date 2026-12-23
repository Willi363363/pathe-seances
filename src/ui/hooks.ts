import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { type PatheError, toPatheError } from "../lib/errors";
import { LIVE_TTL_MS, type SeatClient } from "../lib/pathe/seatmap";
import type { SeatPlan, Showtime } from "../lib/pathe/types";

export interface Async<T> {
  data: T | null;
  error: PatheError | null;
  loading: boolean;
}

/**
 * Charge une valeur quand `key` change (`null` = rien à charger).
 * Le résultat d'une ancienne clé est ignoré : il n'écrase jamais l'affichage en cours.
 * Quand `attempt` augmente, on recommence seulement si le dernier essai a échoué.
 */
export function useAsync<T>(key: string | null, attempt: number, load: () => Promise<T>): Async<T> {
  const [state, setState] = useState<{ key: string; data?: T; error?: PatheError } | null>(null);
  useEffect(() => {
    if (key === null || (state?.key === key && !state.error)) return;
    setState(null);
    let current = true;
    load().then(
      (data) => current && setState({ key, data }),
      (error) => current && setState({ key, error: toPatheError(error) }),
    );
    return () => {
      current = false;
    };
    // `load` change à chaque rendu : c'est `key` qui décrit la demande.
  }, [key, attempt]);
  const settled = state !== null && state.key === key;
  return {
    data: settled ? (state.data ?? null) : null,
    error: settled ? (state.error ?? null) : null,
    loading: key !== null && !settled,
  };
}

/** Heure courante, rafraîchie régulièrement pour « il y a 30 s » et les séances passées. */
export function useNow(periodMs = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), periodMs);
    return () => clearInterval(timer);
  }, [periodMs]);
  return now;
}

/** Places occupées connues d'une séance ; `"error"` si la jauge n'a pas pu être lue. */
export type Gauge = { occupied: number; capacity: number | null } | "error";

/**
 * Jauges de la liste, une séance après l'autre. La boucle attend chaque réponse avant de
 * demander la suivante : un clic sur une séance passe donc après une jauge au plus.
 * Un 403 ou un 429 arrête la boucle.
 */
export function useGauges(seats: SeatClient, showtimes: Showtime[], attempt: number) {
  const [gauges, setGauges] = useState<Record<string, Gauge>>({});
  const [limited, setLimited] = useState<PatheError | null>(null);
  const setGauge = useCallback(
    (id: string, gauge: Gauge) => setGauges((previous) => ({ ...previous, [id]: gauge })),
    [],
  );

  const bookable = showtimes.filter((showtime) => showtime.booking);
  const ids = bookable.map((showtime) => showtime.id).join();
  useEffect(() => {
    let current = true;
    setLimited(null);
    void (async () => {
      for (const { id, booking, capacity } of bookable) {
        try {
          const { occupied } = await seats.occupancy(booking!.ref);
          if (!current) return;
          setGauge(id, { occupied, capacity });
        } catch (error) {
          if (!current) return;
          setGauge(id, "error");
          const failure = toPatheError(error);
          if (failure.kind === "limited") {
            setLimited(failure);
            // Les suivantes ne seront pas demandées : elles ne sont plus « en chargement ».
            setGauges((previous) => ({
              ...Object.fromEntries(bookable.map((showtime) => [showtime.id, "error" as const])),
              ...previous,
            }));
            return;
          }
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [seats, ids, attempt]);

  return { gauges, setGauge, limited };
}

/** En parcourant la liste au clavier, on ne charge que la séance où l'on s'arrête. */
const SETTLE_MS = 200;

/** Plan de la séance sélectionnée, rafraîchi toutes les 2 min tant que l'onglet est visible. */
export function useSeatPlan(
  seats: SeatClient,
  showtime: Showtime | null,
  attempt: number,
  onPlan: (id: string, plan: SeatPlan) => void,
) {
  const id = showtime?.booking ? showtime.id : null;
  const [state, setState] = useState<{
    id: string | null;
    plan: SeatPlan | null;
    error: PatheError | null;
    busy: boolean;
  }>({ id: null, plan: null, error: null, busy: false });
  /** Relit la séance affichée sans passer par le cache. */
  const reload = useRef<(() => void) | null>(null);
  const refresh = useCallback(() => reload.current?.(), []);

  useEffect(() => {
    if (!showtime?.booking || id === null) return;
    const { ref } = showtime.booking;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loadedAt = 0;
    let stopped = false;

    const load = async (fresh: boolean) => {
      clearTimeout(timer);
      stopped = false;
      setState((s) =>
        s.id === id ? { ...s, busy: true } : { id, plan: null, error: null, busy: true },
      );
      try {
        const plan = await seats.plan(ref, { fresh });
        if (!current) return;
        loadedAt = Date.now();
        setState({ id, plan, error: null, busy: false });
        onPlan(id, plan);
      } catch (error) {
        if (!current) return;
        const failure = toPatheError(error);
        // Pas de nouvel essai automatique après une erreur : c'est à la personne de décider.
        stopped = true;
        // On garde le dernier plan connu à l'écran, avec son heure.
        setState((s) => ({ id, plan: s.id === id ? s.plan : null, error: failure, busy: false }));
        return;
      }
      timer = setTimeout(refreshIfVisible, LIVE_TTL_MS);
    };
    const refreshIfVisible = () => {
      if (current && !stopped && document.visibilityState === "visible") void load(true);
    };
    const onVisible = () => {
      if (loadedAt > 0 && Date.now() - loadedAt >= LIVE_TTL_MS) refreshIfVisible();
    };

    timer = setTimeout(() => void load(false), SETTLE_MS);
    reload.current = () => void load(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      current = false;
      reload.current = null;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [seats, id, attempt]);

  const mine = state.id === id;
  return {
    plan: mine ? state.plan : null,
    error: mine ? state.error : null,
    busy: id !== null && (!mine || state.busy),
    refresh,
  };
}
