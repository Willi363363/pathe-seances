import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { dayLabel, hourMinute, parisDateTime, parisDay } from "../lib/clock";
import type { OpenRequest } from "../lib/opening";
import { titleFromSlug } from "../lib/pathe/ids";
import { isPast, prepareFilms } from "../lib/pathe/normalize";
import type { SeatClient } from "../lib/pathe/seatmap";
import { FILTERABLE, matchesFilters } from "../lib/pathe/tags";
import type { SeatPlan } from "../lib/pathe/types";
import type { WwwClient } from "../lib/pathe/www";
import { DEFAULT_CINEMA, type Prefs } from "../lib/prefs";
import { Combobox } from "./Combobox";
import { ErrorNotice } from "./ErrorNotice";
import { useAsync, useGauges, useNow, useSeatPlan } from "./hooks";
import { SeatPanel } from "./SeatPanel";
import { remaining, ShowtimeList } from "./ShowtimeList";

export interface AppProps {
  www: WwwClient;
  seats: SeatClient;
  prefs: Prefs;
  /** Film demandé à l'ouverture ; il passe avant le dernier film vu. */
  request: OpenRequest | null;
  onPrefsChange: (prefs: Prefs) => void;
  onClose: () => void;
  onReserve: (bookingUrl: string) => void;
}

/** L'écran unique : choix en haut, séances à gauche, plan de salle à droite (docs/UI.md). */
export function App({ www, seats, prefs, request, onPrefsChange, onClose, onReserve }: AppProps) {
  const now = useNow();
  const today = parisDay(now);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  // Augmenté par « Réessayer » : relance tout ce qui a échoué. Le reste revient du cache.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // --- Cinéma ---
  const [cinema, setCinema] = useState(prefs.cinema);
  // La liste pèse environ 380 Ko : on ne la charge que si on ouvre le sélecteur.
  const [wantCinemas, setWantCinemas] = useState(false);
  const cinemas = useAsync(wantCinemas ? "cinemas" : null, attempt, () => www.cinemas());

  // --- Film ---
  const [wantedFilm, setWantedFilm] = useState<{ slug: string; explicit: boolean } | null>(() => {
    if (request?.filmSlug) return { slug: request.filmSlug, explicit: true };
    return prefs.filmSlug ? { slug: prefs.filmSlug, explicit: false } : null;
  });
  const rawFilms = useAsync(cinema.slug, attempt, () => www.films(cinema.slug));
  // Après les films, pour ne pas retarder l'affichage.
  const titles = useAsync(rawFilms.data ? "titles" : null, attempt, () => www.titles());
  const films = useMemo(
    () => rawFilms.data && prepareFilms(rawFilms.data, titles.data ?? {}, today),
    [rawFilms.data, titles.data, today],
  );
  const wantedMatch = films?.find((film) => film.slug === wantedFilm?.slug);
  // Un film choisi exprès mais absent d'ici est signalé ; un simple souvenir est remplacé.
  const missingFilm = films && wantedFilm?.explicit && !wantedMatch ? wantedFilm.slug : null;
  const film = wantedMatch ?? (missingFilm ? null : (films?.[0] ?? null));

  useEffect(() => {
    if (film) onPrefsChange({ cinema, filmSlug: film.slug });
  }, [cinema, film?.slug]);

  // --- Jour ---
  const [wantedDay, setWantedDay] = useState<string | null>(null);
  const day = film ? (film.days.find((d) => d === wantedDay) ?? film.days[0]!) : null;
  const nextDay = film?.days.find((d) => day !== null && d > day);

  // --- Séances ---
  const showtimes = useAsync(film && `${cinema.slug}/${film.slug}/${day}`, attempt, () =>
    www.showtimes(film!.slug, cinema.slug, day!),
  );
  const [filters, setFilters] = useState<string[]>([]);
  const [showPast, setShowPast] = useState(false);
  const all = showtimes.data ?? [];
  const parisNow = parisDateTime(now);
  const past = all.filter((s) => isPast(s, now, parisNow));
  const upcoming = all.filter((s) => !past.includes(s));
  const available = FILTERABLE.filter((badge) => all.some((s) => s.badges.includes(badge)));
  const activeFilters = filters.filter((badge) => available.includes(badge));
  const visible = upcoming.filter((s) => matchesFilters(s.badges, activeFilters));

  // --- Jauges, sélection et plan ---
  const { gauges, setGauge, limited } = useGauges(seats, visible, attempt);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const chosen = visible.find((s) => s.id === selectedId);
  const selected =
    chosen ??
    visible.find((s) => s.booking && remaining(s, gauges[s.id]) !== 0) ??
    visible[0] ??
    null;
  // Dès qu'on sait qu'il reste de la place, on fixe la séance choisie d'office : si elle se
  // remplit ensuite, l'écran ne doit pas sauter tout seul à une autre.
  const selectedRemaining = selected ? remaining(selected, gauges[selected.id]) : null;
  useEffect(() => {
    if (selected && !chosen && selectedRemaining) setSelectedId(selected.id);
  }, [selected?.id, chosen, selectedRemaining]);

  const onPlan = useCallback(
    (id: string, plan: SeatPlan) =>
      setGauge(id, { occupied: plan.occupied, capacity: plan.capacity }),
    [setGauge],
  );
  const seatPlan = useSeatPlan(seats, selected, attempt, onPlan);

  const programError = rawFilms.error ?? showtimes.error;
  const limitedError = [programError, limited, seatPlan.error, cinemas.error].find(
    (error) => error?.kind === "limited",
  );

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = visible[visible.findIndex((s) => s.id === selected?.id) + step];
      if (next) setSelectedId(next.id);
    } else {
      return;
    }
    event.preventDefault();
  };

  return (
    <div
      class="app"
      role="dialog"
      aria-modal="true"
      aria-label="Pathé Séances"
      tabIndex={-1}
      ref={root}
      onKeyDown={onKeyDown}
    >
      <header>
        <h1>Pathé Séances</h1>
        <Combobox
          label="Cinéma"
          current={cinema.name}
          value={cinema.slug}
          options={(cinemas.data ?? [DEFAULT_CINEMA]).map((c) => ({
            value: c.slug,
            label: c.name,
            hint: c.city,
          }))}
          emptyMessage="Aucun cinéma"
          onOpen={() => setWantCinemas(true)}
          onChange={(option) => {
            setCinema({ slug: option.value, name: option.label });
            setWantedFilm(film && { slug: film.slug, explicit: true });
          }}
        />
        <Combobox
          label="Film"
          current={film?.title ?? ""}
          value={film?.slug ?? null}
          options={(films ?? []).map((f) => ({
            value: f.slug,
            label: f.title,
            hint: dayLabel(f.days[0]!, today),
          }))}
          emptyMessage={rawFilms.loading ? "Chargement…" : "Aucun film"}
          onChange={(option) => setWantedFilm({ slug: option.value, explicit: true })}
        />
        <button type="button" class="close" onClick={onClose}>
          ✕ Fermer
        </button>
      </header>

      {film && (
        <nav class="days" aria-label="Jour">
          {film.days.map((d) => (
            <button
              type="button"
              key={d}
              aria-current={d === day ? "date" : undefined}
              onClick={() => setWantedDay(d)}
            >
              {dayLabel(d, today)}
            </button>
          ))}
        </nav>
      )}

      {limitedError && (
        <ErrorNotice error={limitedError} subject="Pathé" now={now} onRetry={retry} />
      )}
      {programError && programError.kind !== "limited" && (
        <ErrorNotice error={programError} subject="Le programme Pathé" now={now} onRetry={retry} />
      )}
      {cinemas.error && cinemas.error.kind !== "limited" && (
        <ErrorNotice
          error={cinemas.error}
          subject="La liste des cinémas"
          now={now}
          onRetry={retry}
        />
      )}

      <main>
        <section class="list" aria-label="Séances">
          {available.length > 1 && (
            <div class="filters" role="group" aria-label="Filtres">
              {available.map((badge) => (
                <button
                  type="button"
                  key={badge}
                  aria-pressed={activeFilters.includes(badge)}
                  onClick={() =>
                    setFilters((current) =>
                      current.includes(badge)
                        ? current.filter((b) => b !== badge)
                        : [...current, badge],
                    )
                  }
                >
                  {badge}
                </button>
              ))}
            </div>
          )}
          {(rawFilms.loading || showtimes.loading) && (
            <div class="skeleton" role="status" aria-label="Séances en cours de chargement" />
          )}
          {missingFilm && (
            <p class="notice">
              « {titles.data?.[missingFilm] ?? titleFromSlug(missingFilm)} » ne passe pas à{" "}
              {cinema.name}. Choisis un autre film ou un autre cinéma.
            </p>
          )}
          {films?.length === 0 && <p class="notice">Aucun film à l'affiche à {cinema.name}.</p>}
          {showtimes.data && upcoming.length === 0 && (
            <div class="notice">
              <p>Plus aucune séance {dayLabel(day!, today).toLowerCase()}.</p>
              {nextDay && (
                <button type="button" onClick={() => setWantedDay(nextDay)}>
                  Voir {dayLabel(nextDay, today).toLowerCase()}
                </button>
              )}
            </div>
          )}
          {upcoming.length > 0 && visible.length === 0 && (
            <p class="notice">Aucune séance avec ces filtres.</p>
          )}
          <ShowtimeList
            showtimes={visible}
            gauges={gauges}
            selectedId={selected?.id ?? null}
            onSelect={setSelectedId}
          />
          {past.length > 0 && (
            <>
              <button
                type="button"
                class="past-toggle"
                aria-expanded={showPast}
                onClick={() => setShowPast(!showPast)}
              >
                Séances passées ({past.length})
              </button>
              {showPast && (
                <ul class="past">
                  {past.map((s) => (
                    <li key={s.id}>
                      {hourMinute(s.startsAt)} · {[s.room, ...s.badges].join(" · ")}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {selected ? (
          <SeatPanel
            showtime={selected}
            plan={seatPlan.plan}
            error={seatPlan.error}
            busy={seatPlan.busy}
            now={now}
            onRefresh={seatPlan.refresh}
            onRetry={retry}
            onReserve={onReserve}
          />
        ) : (
          <section class="plan" aria-label="Plan de salle" />
        )}
      </main>
    </div>
  );
}
