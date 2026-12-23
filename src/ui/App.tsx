import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { dayLabel, hourMinute, parisDateTime, parisDay } from "../lib/clock";
import { PatheError } from "../lib/errors";
import type { OpenRequest } from "../lib/opening";
import { titleFromSlug } from "../lib/pathe/ids";
import { isPast, prepareFilms } from "../lib/pathe/normalize";
import type { SeatClient } from "../lib/pathe/seatmap";
import { FILTERABLE, matchesFilters } from "../lib/pathe/tags";
import type { Showtime } from "../lib/pathe/types";
import type { WwwClient } from "../lib/pathe/www";
import { DEFAULT_CINEMA, type Prefs } from "../lib/prefs";
import { Combobox } from "./Combobox";
import { ALL_DAYS, DayTabs } from "./DayTabs";
import { ErrorNotice } from "./ErrorNotice";
import {
  useAsync,
  useBackButton,
  useLivePlan,
  useNarrow,
  useNow,
  useOutsideKeys,
  useSchedule,
  useSeatPlans,
} from "./hooks";
import { SeatPanel } from "./SeatPanel";
import { ShowtimeList } from "./ShowtimeList";
import { TogetherPicker } from "./TogetherPicker";
import { plural, togetherLabel, type Verdict, verdictOf } from "./verdict";

export interface AppProps {
  www: WwwClient;
  seats: SeatClient;
  prefs: Prefs;
  /** Film demandé à l'ouverture ; il passe avant le dernier film vu. */
  request: OpenRequest | null;
  onPrefsChange: (prefs: Prefs) => void;
  /** Séances reçues : de quoi rouvrir l'écran plus vite la prochaine fois. */
  onSchedule: (showtimes: Showtime[]) => void;
  onClose: () => void;
  onReserve: (bookingUrl: string) => void;
}

/** Séances du soir, pour qui ne peut pas venir avant. */
const EVENING = "Dès 18 h";
const isEvening = (showtime: Showtime) => hourMinute(showtime.startsAt) >= "18:00";

/** L'écran unique : les choix en haut, les séances, et le plan de la séance ouverte (docs/UI.md). */
export function App(props: AppProps) {
  const { www, seats, prefs, request, onPrefsChange, onSchedule, onClose, onReserve } = props;
  const now = useNow();
  const today = parisDay(now);
  const narrow = useNarrow();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  /** Après un choix dans une liste, ↑ et ↓ doivent parcourir les séances. */
  const focusScreen = () => root.current?.focus();

  // Augmenté par « Réessayer » : relance tout ce qui a échoué. Le reste revient du cache.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const [together, setTogether] = useState(prefs.together);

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
    if (film) onPrefsChange({ cinema, filmSlug: film.slug, together });
  }, [cinema, film?.slug, together]);

  // --- Jours et séances ---
  const [wantedDay, setWantedDay] = useState<string | null>(null);
  const allDays = wantedDay === ALL_DAYS && film !== null && film.days.length > 1;
  const day = film ? (film.days.find((d) => d === wantedDay) ?? film.days[0]!) : null;
  const days = !film || !day ? [] : allDays ? film.days : [day];
  const nextDay = film?.days.find((d) => day !== null && d > day);
  /** « Arrêter » : la recherche sur tous les jours garde ce qu'elle a trouvé. */
  const [stopped, setStopped] = useState(false);
  const paused = allDays && stopped;

  const scheduleOf = useSchedule(www, cinema.slug, film?.slug ?? null, days, attempt, paused);
  const showtimesOf = (d: string) => {
    const known = scheduleOf(d);
    return known && !(known instanceof PatheError) ? known : null;
  };
  const scheduleError = days.map(scheduleOf).find((known) => known instanceof PatheError);
  const all = days.flatMap((d) => showtimesOf(d) ?? []);
  const pendingDays = days.filter((d) => !scheduleOf(d)).length;
  useEffect(() => {
    if (all.length > 0) onSchedule(all);
  }, [all.length, cinema.slug, film?.slug, day]);

  const parisNow = parisDateTime(now);
  const isOver = (showtime: Showtime) => isPast(showtime, now, parisNow);
  const upcoming = all.filter((s) => !isOver(s));
  const past = allDays ? [] : all.filter(isOver);
  const [showPast, setShowPast] = useState(false);

  // --- Filtres : seulement ceux qui séparent vraiment les séances affichées ---
  const [filters, setFilters] = useState<string[]>([]);
  const passes = (showtime: Showtime, filter: string) =>
    filter === EVENING ? isEvening(showtime) : showtime.badges.includes(filter);
  const available = [...FILTERABLE, EVENING].filter((filter) => {
    const count = upcoming.filter((s) => passes(s, filter)).length;
    return count > 0 && count < upcoming.length;
  });
  const activeFilters = filters.filter((filter) => available.includes(filter));
  const filtered = upcoming.filter(
    (s) =>
      matchesFilters(s.badges, activeFilters) && (!activeFilters.includes(EVENING) || isEvening(s)),
  );

  // --- Places ---
  const { plans, setPlan, limited } = useSeatPlans(seats, filtered, attempt, {
    scan: allDays,
    paused,
  });
  const verdict = (showtime: Showtime) => verdictOf(showtime, plans[showtime.id], together);
  const verdicts = new Map(filtered.map((s) => [s.id, verdict(s)]));
  /** « Bien placées » : ne compte plus les places tout devant ou sur le côté. */
  const [wellPlaced, setWellPlaced] = useState(false);
  const fits = (v: Verdict) => v.kind === "fits" && (!wellPlaced || v.block.spot === "good");
  const fitting = filtered.filter((s) => fits(verdicts.get(s.id)!));
  const checked = filtered.filter((s) => verdicts.get(s.id)!.kind !== "loading").length;
  // Sur tous les jours, on ne montre que ce qui convient : c'est une liste de réponses.
  const visible = allDays || wellPlaced ? fitting : filtered;

  const counts = new Map<string, number>();
  for (const d of film?.days ?? []) {
    const known = showtimesOf(d)
      ?.filter((s) => !isOver(s))
      .map(verdict);
    if (known?.every((v) => v.kind !== "loading")) counts.set(d, known.filter(fits).length);
  }

  // --- Séance ouverte ---
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const chosen = visible.find((s) => s.id === selectedId);
  // D'office : la prochaine séance qui convient, plutôt qu'une séance déjà commencée.
  const hopeful = visible.filter((s) => ["fits", "loading"].includes(verdicts.get(s.id)!.kind));
  const suggested = hopeful.find((s) => s.startsAt > parisNow) ?? hopeful[0] ?? visible[0] ?? null;
  // Sur téléphone, le plan couvre la liste : il ne s'ouvre que si on le demande.
  const selected = chosen ?? (narrow ? null : suggested);
  // Dès qu'on sait qu'elle convient, on fixe la séance choisie d'office : si elle se remplit
  // ensuite, l'écran ne doit pas sauter tout seul à une autre.
  const settled = selected !== null && verdicts.get(selected.id)!.kind === "fits";
  useEffect(() => {
    if (selected && !chosen && settled) setSelectedId(selected.id);
  }, [selected?.id, chosen, settled]);

  const live = useLivePlan(seats, selected, attempt, setPlan);
  const known = selected ? plans[selected.id] : undefined;
  const selectedPlan = known && known !== "error" ? known : null;
  const detail = narrow && selected !== null;
  useBackButton(detail, () => {
    const id = selected?.id;
    setSelectedId(null);
    // Le focus revient sur la séance qu'on vient de quitter.
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? "")}"]`)?.focus(),
    );
  });

  // --- Erreurs ---
  const programError = rawFilms.error ?? scheduleError ?? null;
  const limitedError = [programError, limited, live.error, cinemas.error].find(
    (error) => error?.kind === "limited",
  );

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      if (detail) history.back();
      else onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = visible[visible.findIndex((s) => s.id === selected?.id) + step];
      if (next) setSelectedId(next.id);
    } else {
      return;
    }
    event.preventDefault();
  };

  useOutsideKeys(root, onKeyDown);

  const toggleFilter = (filter: string) =>
    setFilters((current) =>
      current.includes(filter) ? current.filter((f) => f !== filter) : [...current, filter],
    );
  const pickDay = (value: string) => {
    setStopped(false);
    setWantedDay(value);
  };

  const done = pendingDays === 0 && checked === filtered.length;
  const nothingFits = done && filtered.length > 0 && fitting.length === 0;
  const list = (showtimes: Showtime[]) => (
    <ShowtimeList
      showtimes={showtimes}
      verdicts={verdicts}
      together={together}
      selectedId={selected?.id ?? null}
      onSelect={setSelectedId}
    />
  );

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
      <div class="browse" inert={detail}>
        <header>
          <h1>Pathé Séances</h1>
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
            onChange={(option) => {
              setWantedFilm({ slug: option.value, explicit: true });
              setStopped(false);
              focusScreen();
            }}
          />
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
              setStopped(false);
              focusScreen();
            }}
          />
          <TogetherPicker value={together} onChange={setTogether} />
          <button type="button" class="close" onClick={onClose}>
            Fermer
          </button>
        </header>

        {film && (
          <DayTabs
            days={film.days}
            today={today}
            value={allDays ? ALL_DAYS : day!}
            counts={counts}
            onChange={pickDay}
          />
        )}

        <div class="alerts">
          {limitedError && (
            <ErrorNotice error={limitedError} subject="Pathé" now={now} onRetry={retry} />
          )}
          {programError && programError.kind !== "limited" && (
            <ErrorNotice
              error={programError}
              subject="Le programme Pathé"
              now={now}
              onRetry={retry}
            />
          )}
          {cinemas.error && cinemas.error.kind !== "limited" && (
            <ErrorNotice
              error={cinemas.error}
              subject="La liste des cinémas"
              now={now}
              onRetry={retry}
            />
          )}
        </div>

        <section class="list" aria-label="Séances">
          {upcoming.length > 0 && (
            <div class="filters" role="group" aria-label="Filtres">
              <button
                type="button"
                aria-pressed={wellPlaced}
                onClick={() => setWellPlaced(!wellPlaced)}
              >
                Bien placées
              </button>
              {available.map((filter) => (
                <button
                  type="button"
                  key={filter}
                  aria-pressed={activeFilters.includes(filter)}
                  onClick={() => toggleFilter(filter)}
                >
                  {filter}
                </button>
              ))}
            </div>
          )}

          {allDays && (
            <div class="progress">
              <p role="status">
                <strong>{plural(fitting.length, "séance", "séances")}</strong> avec{" "}
                {togetherLabel(together, wellPlaced)}
              </p>
              {!done && (
                <>
                  <progress max={filtered.length || 1} value={checked} aria-label="Recherche" />
                  <p>
                    {checked} / {filtered.length}
                    {pendingDays > 0 && "…"} vérifiées
                    {!limitedError && (
                      <button type="button" onClick={() => setStopped(!stopped)}>
                        {stopped ? "Reprendre" : "Arrêter"}
                      </button>
                    )}
                  </p>
                </>
              )}
            </div>
          )}

          {(rawFilms.loading || (!allDays && pendingDays > 0)) && (
            <div class="skeleton" role="status" aria-label="Séances en cours de chargement" />
          )}
          {missingFilm && (
            <p class="notice">
              « {titles.data?.[missingFilm] ?? titleFromSlug(missingFilm)} » ne passe pas à{" "}
              {cinema.name}. Choisis un autre film ou un autre cinéma.
            </p>
          )}
          {films?.length === 0 && <p class="notice">Aucun film à l'affiche à {cinema.name}.</p>}
          {!allDays && day && showtimesOf(day) && upcoming.length === 0 && (
            <div class="notice">
              <p>Plus aucune séance {dayLabel(day, today).toLowerCase()}.</p>
              {nextDay && (
                <button type="button" onClick={() => pickDay(nextDay)}>
                  Voir {dayLabel(nextDay, today).toLowerCase()}
                </button>
              )}
            </div>
          )}
          {upcoming.length > 0 && filtered.length === 0 && (
            <p class="notice">Aucune séance avec ces filtres.</p>
          )}
          {nothingFits && (
            <div class="notice" role="status">
              <p>
                Aucune séance avec {togetherLabel(together, wellPlaced)}
                {allDays ? "." : ` ${dayLabel(day!, today).toLowerCase()}.`}
              </p>
              {!allDays && film!.days.length > 1 && (
                <button type="button" onClick={() => pickDay(ALL_DAYS)}>
                  Chercher tous les jours
                </button>
              )}
              {wellPlaced && (
                <button type="button" onClick={() => setWellPlaced(false)}>
                  Accepter toutes les places
                </button>
              )}
              {together > 1 && (
                <button type="button" onClick={() => setTogether(together - 1)}>
                  Essayer avec {together - 1}
                </button>
              )}
            </div>
          )}

          {allDays
            ? days.map((d) => {
                const ofDay = visible.filter((s) => showtimesOf(d)?.includes(s));
                return (
                  ofDay.length > 0 && (
                    <section key={d} class="day">
                      <h2>{dayLabel(d, today)}</h2>
                      {list(ofDay)}
                    </section>
                  )
                );
              })
            : list(visible)}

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
      </div>

      {selected ? (
        <SeatPanel
          showtime={selected}
          day={dayLabel(
            days.find((d) => showtimesOf(d)?.includes(selected))!,
            today,
          )}
          plan={selectedPlan}
          verdict={verdicts.get(selected.id)!}
          together={together}
          error={live.error}
          busy={live.busy}
          now={now}
          onBack={narrow ? () => history.back() : null}
          onRefresh={live.refresh}
          onRetry={retry}
          onReserve={onReserve}
        />
      ) : (
        !narrow && <section class="plan" aria-label="Plan de salle" />
      )}
    </div>
  );
}
