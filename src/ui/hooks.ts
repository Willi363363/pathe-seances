import type { RefObject } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { type PatheError, toPatheError } from "../lib/errors";
import { LIVE_TTL_MS, type SeatClient } from "../lib/pathe/seatmap";
import type { SeatPlan, Showtime } from "../lib/pathe/types";
import type { WwwClient } from "../lib/pathe/www";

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

/** Ouvriers en parallèle. Il reste toujours une place dans la file pour un clic (lib/queue.ts). */
const LIST_WORKERS = 3;
/** Plus lent quand on parcourt tous les jours : la recherche peut dépasser cent séances. */
const SCAN_WORKERS = 2;

/** Fait passer `items` dans `work`, à quelques-uns de front, tant que `keepGoing` dit oui. */
function runPool<T>(
  items: readonly T[],
  workers: number,
  keepGoing: () => boolean,
  work: (item: T) => Promise<void>,
): void {
  let next = 0;
  const worker = async () => {
    while (next < items.length && keepGoing()) await work(items[next++]!);
  };
  for (let i = 0; i < workers; i++) void worker();
}

/** Séances d'un jour, ou l'erreur qui les remplace. */
export type DaySchedule = Showtime[] | PatheError;

/** Séances des jours demandés, dans l'ordre. Une clé absente du résultat est en chargement. */
export function useSchedule(
  www: WwwClient,
  cinemaSlug: string,
  filmSlug: string | null,
  days: readonly string[],
  attempt: number,
  paused: boolean,
) {
  const [schedule, setSchedule] = useState<Record<string, DaySchedule>>({});
  const keyOf = (day: string) => `${cinemaSlug}/${filmSlug}/${day}`;
  const wanted = filmSlug ? days.map(keyOf).join() : "";
  useEffect(() => {
    if (!filmSlug || paused) return;
    let current = true;
    let blocked = false;
    runPool(
      days,
      SCAN_WORKERS,
      () => current && !blocked,
      async (day) => {
        let result: DaySchedule;
        try {
          result = await www.showtimes(filmSlug, cinemaSlug, day);
        } catch (error) {
          result = toPatheError(error);
          blocked = result.kind === "limited";
        }
        setSchedule((previous) => ({ ...previous, [keyOf(day)]: result }));
      },
    );
    return () => {
      current = false;
    };
    // `wanted` résume le cinéma, le film et les jours.
  }, [www, wanted, attempt, paused]);
  return (day: string): DaySchedule | undefined => schedule[keyOf(day)];
}

/** Plan connu d'une séance ; `"error"` s'il n'a pas pu être lu. */
export type Known = SeatPlan | "error";

/** Au-delà, une séance revue dans la liste est redemandée. */
const STALE_MS = 10 * 60_000;

/**
 * Plans des séances listées, dans l'ordre de la liste. Un 403 ou un 429 arrête tout.
 * Les plans déjà connus restent affichés quand on change de jour ou de film.
 */
export function useSeatPlans(
  seats: SeatClient,
  showtimes: readonly Showtime[],
  attempt: number,
  options: { scan: boolean; paused: boolean },
) {
  const [plans, setPlans] = useState<Record<string, Known>>({});
  const [limited, setLimited] = useState<PatheError | null>(null);
  const latest = useRef(plans);
  latest.current = plans;

  const setPlan = useCallback(
    (id: string, plan: SeatPlan) => setPlans((previous) => ({ ...previous, [id]: plan })),
    [],
  );

  const bookable = showtimes.filter((showtime) => showtime.booking && !showtime.soldOut);
  const ids = bookable.map((showtime) => showtime.id).join();
  const { scan, paused } = options;
  useEffect(() => {
    setLimited(null);
    if (paused) return;
    let current = true;
    let blocked = false;
    const missing = bookable.filter(({ id }) => {
      const known = latest.current[id];
      return !known || known === "error" || Date.now() - known.fetchedAt > STALE_MS;
    });
    const markError = (ids: string[]) =>
      setPlans((previous) => ({
        ...Object.fromEntries(ids.map((id) => [id, "error" as const])),
        ...previous,
      }));
    runPool(
      missing,
      scan ? SCAN_WORKERS : LIST_WORKERS,
      () => current && !blocked,
      async (showtime) => {
        const { id } = showtime;
        try {
          const plan = await seats.quickPlan(showtime);
          // Le plan complet a pu arriver entre-temps : il est plus sûr, on le garde.
          setPlans((previous) => {
            const known = previous[id];
            const newer = known && known !== "error" && known.fetchedAt >= plan.fetchedAt;
            return newer ? previous : { ...previous, [id]: plan };
          });
        } catch (error) {
          const failure = toPatheError(error);
          if (failure.kind !== "limited") return markError([id]);
          blocked = true;
          if (!current) return;
          setLimited(failure);
          // Les suivantes ne seront pas demandées : elles ne sont plus « en chargement ».
          markError(missing.map((showtime) => showtime.id));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [seats, ids, attempt, scan, paused]);

  return { plans, setPlan, limited };
}

/** En parcourant la liste au clavier, on ne vérifie que la séance où l'on s'arrête. */
const SETTLE_MS = 200;

/**
 * Tient à jour le plan de la séance ouverte : plan complet à l'ouverture, puis toutes les 2 min
 * tant que l'onglet est visible. Le résultat passe par `onPlan`.
 */
export function useLivePlan(
  seats: SeatClient,
  showtime: Showtime | null,
  attempt: number,
  onPlan: (id: string, plan: SeatPlan) => void,
) {
  const id = showtime?.booking ? showtime.id : null;
  const [state, setState] = useState<{
    id: string | null;
    error: PatheError | null;
    busy: boolean;
  }>({ id: null, error: null, busy: false });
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
      setState((s) => ({ id, error: s.id === id ? s.error : null, busy: true }));
      try {
        const plan = await seats.plan(ref, { fresh });
        if (!current) return;
        loadedAt = Date.now();
        setState({ id, error: null, busy: false });
        onPlan(id, plan);
      } catch (error) {
        if (!current) return;
        // Pas de nouvel essai automatique après une erreur : c'est à la personne de décider.
        // Le dernier plan connu reste à l'écran, avec son heure.
        stopped = true;
        setState({ id, error: toPatheError(error), busy: false });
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
    error: mine ? state.error : null,
    busy: id !== null && (!mine || state.busy),
    refresh,
  };
}

/** Vrai quand la liste et le plan ne tiennent pas côte à côte. */
const NARROW = "(max-width: 839px)";

export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => {
    const query = matchMedia(NARROW);
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return narrow;
}

/**
 * Tant que `active`, le bouton « Retour » du téléphone appelle `onBack` au lieu de quitter la page.
 */
export function useBackButton(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    history.pushState(history.state, "");
    const onPopState = (event: PopStateEvent) => {
      // Ce retour ne regarde que nous : l'application de Pathé ne doit pas y réagir.
      event.stopImmediatePropagation();
      latest.current();
    };
    addEventListener("popstate", onPopState, { capture: true });
    return () => removeEventListener("popstate", onPopState, { capture: true });
  }, [active]);
}

/**
 * Traite aussi les touches qui arrivent hors de l'écran. En se chargeant, la page de Pathé peut
 * garder ou reprendre le focus : Échap et les flèches doivent marcher quand même.
 */
export function useOutsideKeys(
  root: RefObject<HTMLElement | null>,
  onKeyDown: (event: KeyboardEvent) => void,
) {
  const latest = useRef(onKeyDown);
  latest.current = onKeyDown;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (root.current && event.composedPath().includes(root.current)) return;
      latest.current(event);
      if (event.defaultPrevented) event.stopImmediatePropagation();
    };
    addEventListener("keydown", listener, { capture: true });
    return () => removeEventListener("keydown", listener, { capture: true });
  }, []);
}
