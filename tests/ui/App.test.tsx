// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PatheError } from "@/lib/errors";
import type { SeatClient } from "@/lib/pathe/seatmap";
import type { Film, SeatPlan, SessionRef, Showtime } from "@/lib/pathe/types";
import type { WwwClient } from "@/lib/pathe/www";
import { DEFAULT_CINEMA } from "@/lib/prefs";
import { App, type AppProps } from "@/ui/App";

/** Logique de l'écran, avec de faux clients. Le rendu réel est testé dans tests/e2e. */
const DAY = "2026-12-03";

const film = (slug: string, days = [DAY]): Film => ({ slug, title: slug, days, soonCount: 0 });
const showtime = (id: string, time: string, extra: Partial<Showtime> = {}): Showtime => ({
  id,
  startsAt: `${DAY} ${time}:00`,
  endsAt: null,
  salesEndAt: null,
  badges: ["VF"],
  room: `Salle ${id}`,
  capacity: 100,
  unusualStatus: null,
  booking: {
    ref: { cinemaId: "3335", sessionId: id },
    url: `https://s.pathe.fr/fr/V3335S${id}/booking`,
  },
  ...extra,
});

/** Places occupées par séance, modifiable pendant un test. */
let occupied: Record<string, number>;

function setup(options: { films?: Film[]; showtimes?: Showtime[]; props?: Partial<AppProps> }) {
  const plan = vi.fn(async ({ sessionId }: SessionRef): Promise<SeatPlan> => {
    const taken = occupied[sessionId] ?? 0;
    return {
      room: "",
      rows: [],
      rowCount: 1,
      colCount: 1,
      seats: [],
      capacity: 100,
      occupied: taken,
      free: 100 - taken,
      freeWheelchair: 0,
      fetchedAt: Date.now(),
    };
  });
  const occupancy = vi.fn(async ({ sessionId }: SessionRef) => ({
    occupied: occupied[sessionId] ?? 0,
    takenPositions: [],
  }));
  const films = vi.fn(async () => options.films ?? [film("film-1")]);
  const showtimes = vi.fn(async () => options.showtimes ?? []);
  const props: AppProps = {
    www: {
      films,
      showtimes,
      titles: async () => ({}),
      cinemas: async () => [],
    } as unknown as WwwClient,
    seats: { plan, occupancy } as unknown as SeatClient,
    prefs: { cinema: DEFAULT_CINEMA, filmSlug: null },
    request: null,
    onPrefsChange: vi.fn(),
    onClose: vi.fn(),
    onReserve: vi.fn(),
    ...options.props,
  };
  render(<App {...props} />);
  return { props, plan, occupancy, films, showtimes };
}

const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const selected = () =>
  document.querySelector('.showtimes [aria-current="true"] .time')?.textContent;
const listed = () =>
  [...document.querySelectorAll(".showtimes .time")].map((element) => element.textContent);

beforeEach(() => {
  occupied = {};
  vi.useFakeTimers({ now: Date.parse(`${DAY}T17:00:00Z`) }); // 18:00 à Paris
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("séance choisie d'office", () => {
  it("saute les séances complètes", async () => {
    occupied = { "1": 100 };
    setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(selected()).toBe("20:00");
  });

  it("ne change pas quand elle devient complète sous nos yeux", async () => {
    setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(selected()).toBe("19:00");
    occupied = { "1": 100 };
    fireEvent.click(screen.getByRole("button", { name: "Actualiser le plan" }));
    await advance(500);
    expect(selected()).toBe("19:00");
    expect(screen.getByRole("status").textContent).toBe("COMPLET");
  });

  it("montre la première si toutes sont complètes", async () => {
    occupied = { "1": 100, "2": 100 };
    setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(selected()).toBe("19:00");
  });
});

describe("liste", () => {
  it("replie les séances passées et ne demande pas leurs places", async () => {
    const { occupancy } = setup({ showtimes: [showtime("1", "14:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(listed()).toEqual(["20:00"]);
    expect(occupancy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Séances passées (1)" }));
    expect(screen.getByText("14:00 · Salle 1 · VF")).toBeTruthy();
  });

  it("propose le jour suivant quand tout est passé", async () => {
    const { showtimes } = setup({
      films: [film("film-1", [DAY, "2026-12-04"])],
      showtimes: [showtime("1", "14:00")],
    });
    await advance(500);
    screen.getByText("Plus aucune séance aujourd'hui.");
    fireEvent.click(screen.getByRole("button", { name: "Voir demain" }));
    await advance(500);
    expect(showtimes).toHaveBeenLastCalledWith("film-1", DEFAULT_CINEMA.slug, "2026-12-04");
  });

  it("filtre par version", async () => {
    setup({
      showtimes: [showtime("1", "19:00"), showtime("2", "20:00", { badges: ["VOST"] })],
    });
    await advance(500);
    fireEvent.click(screen.getByRole("button", { name: "VOST" }));
    await advance(500);
    expect(listed()).toEqual(["20:00"]);
    expect(selected()).toBe("20:00");
  });

  it("n'invente rien pour une séance sans réservation en ligne ou sans capacité", async () => {
    const { plan } = setup({
      showtimes: [
        showtime("1", "19:00", { booking: null }),
        showtime("2", "20:00", { capacity: null, unusualStatus: "soldout" }),
      ],
    });
    await advance(50);
    screen.getByText("Pas de réservation en ligne");
    screen.getByText("Places inconnues");
    screen.getByText("soldout");
    await advance(500);
    // Le plan de la seconde donne sa capacité : la jauge se complète.
    screen.getByText("100 places");
    fireEvent.click(screen.getByText("19:00"));
    await advance(500);
    screen.getByText(/Pathé ne donne pas son plan/);
    expect(plan).toHaveBeenCalledTimes(1);
  });
});

describe("clavier", () => {
  it("↓ parcourt la liste et ne charge que la séance où l'on s'arrête", async () => {
    const times = ["19:00", "20:00", "21:00", "22:00"];
    const { plan } = setup({ showtimes: times.map((time, i) => showtime(String(i), time)) });
    await advance(500);
    plan.mockClear();
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(dialog, { key: "ArrowDown" });
      await advance(50);
    }
    await advance(500);
    expect(selected()).toBe("22:00");
    expect(plan.mock.calls.map(([ref]) => ref.sessionId)).toEqual(["3"]);
  });

  it("Échap ferme d'abord la liste des films, puis l'écran", async () => {
    const { props } = setup({});
    await advance(100);
    const input = screen.getByRole("combobox", { name: "Film" });
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledOnce();
  });
});

describe("film", () => {
  it("rouvre le dernier film vu, sinon le premier de la liste", async () => {
    const films = [film("a-1"), film("b-2")];
    const prefs = (filmSlug: string) => ({ prefs: { cinema: DEFAULT_CINEMA, filmSlug } });
    const first = setup({ films, props: prefs("b-2") });
    await advance(100);
    expect(first.showtimes).toHaveBeenCalledWith("b-2", DEFAULT_CINEMA.slug, DAY);
    cleanup();
    const second = setup({ films, props: prefs("disparu-9") });
    await advance(100);
    expect(second.showtimes).toHaveBeenCalledWith("a-1", DEFAULT_CINEMA.slug, DAY);
  });

  it("signale un film demandé qui ne passe pas ici, sans en choisir un autre", async () => {
    const { showtimes } = setup({ props: { request: { filmSlug: "l-autre-film-7" } } });
    await advance(100);
    screen.getByText(/« L autre film » ne passe pas à Pathé Odysseum/);
    expect(showtimes).not.toHaveBeenCalled();
  });
});

describe("rafraîchissement automatique", () => {
  const visibility = (value: string) => {
    Object.defineProperty(document, "visibilityState", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  afterEach(() => visibility("visible"));

  it("toutes les 2 min, et jamais quand l'onglet est caché", async () => {
    const { plan } = setup({ showtimes: [showtime("1", "20:00")] });
    await advance(500);
    expect(plan).toHaveBeenCalledTimes(1);
    await advance(120_000);
    expect(plan).toHaveBeenCalledTimes(2);
    visibility("hidden");
    await advance(600_000);
    expect(plan).toHaveBeenCalledTimes(2);
    visibility("visible");
    await advance(100);
    expect(plan).toHaveBeenCalledTimes(3);
  });

  it("s'arrête après une erreur et garde le dernier plan", async () => {
    const { plan } = setup({ showtimes: [showtime("1", "20:00")] });
    await advance(500);
    plan.mockRejectedValue(new PatheError("http", { detail: "HTTP 500" }));
    await advance(120_000);
    screen.getByText("100 places libres / 100");
    expect(within(screen.getByRole("alert")).getByText(/indisponible/)).toBeTruthy();
    await advance(600_000);
    expect(plan).toHaveBeenCalledTimes(2);
  });
});

describe("erreurs", () => {
  it("après un 403, attend la fin de la pause puis repart à la demande", async () => {
    const { films } = setup({ showtimes: [showtime("1", "20:00")] });
    cleanup();
    films.mockRejectedValueOnce(new PatheError("limited", { retryAt: Date.now() + 5 * 60_000 }));
    const again = setup({
      showtimes: [showtime("1", "20:00")],
      props: {
        www: {
          films,
          showtimes: async () => [showtime("1", "20:00")],
          titles: async () => ({}),
        } as unknown as WwwClient,
      },
    });
    await advance(100);
    const retry = () => screen.getByRole<HTMLButtonElement>("button", { name: "Réessayer" });
    screen.getByText(/Réessaie après 18:05/);
    expect(retry().disabled).toBe(true);
    await advance(5 * 60_000 + 10_000);
    expect(retry().disabled).toBe(false);
    fireEvent.click(retry());
    await advance(500);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(again.plan).toHaveBeenCalledOnce();
  });

  it("dit clairement que le format de Pathé a changé", async () => {
    const { films } = setup({});
    cleanup();
    films.mockRejectedValue(
      new PatheError("format", { endpoint: "/api/x", detail: "shows : invalid_type" }),
    );
    setup({ props: { www: { films } as unknown as WwwClient } });
    await advance(100);
    screen.getByText(/Pathé a changé le format de ses réponses/);
    screen.getByText(/shows : invalid_type/);
  });
});
