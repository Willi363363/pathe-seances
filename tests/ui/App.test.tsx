// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PatheError } from "@/lib/errors";
import type { SeatClient } from "@/lib/pathe/seatmap";
import type { Film, SeatPlan, SessionRef, Showtime } from "@/lib/pathe/types";
import type { WwwClient } from "@/lib/pathe/www";
import { DEFAULT_CINEMA } from "@/lib/prefs";
import { App, type AppProps } from "@/ui/App";
import { room } from "../fixtures/room";

/** Logique de l'écran, avec de faux clients. Le rendu réel est testé dans tests/e2e. */
const DAY = "2026-12-03";
const NEXT = "2026-12-04";

const film = (slug: string, days = [DAY]): Film => ({ slug, title: slug, days, soonCount: 0 });
const showtime = (id: string, time: string, extra: Partial<Showtime> = {}): Showtime => ({
  id,
  startsAt: `${DAY} ${time}:00`,
  endsAt: null,
  salesEndAt: null,
  badges: ["VF"],
  room: `Salle ${id}`,
  capacity: 100,
  soldOut: false,
  unusualStatus: null,
  booking: {
    ref: { cinemaId: "3335", sessionId: id },
    url: `https://s.pathe.fr/fr/V3335S${id}/booking`,
  },
  ...extra,
});

/** Salle de 100 places : combien sont prises, ou une sur deux. Modifiable pendant un test. */
let occupied: Record<string, number | "une sur deux">;

function planOf(id: string): SeatPlan {
  const taken = occupied[id] ?? 0;
  const isTaken = (seat: number) => (taken === "une sur deux" ? seat % 2 === 0 : seat < taken);
  return room(
    Array.from({ length: 10 }, (_, row) =>
      Array.from({ length: 10 }, (_, col) => (isTaken(row * 10 + col) ? "x" : ".")).join(""),
    ),
  );
}

/** Taille de fenêtre d'un téléphone, ou d'un ordinateur. */
const resize = (width: number) =>
  (window as unknown as { happyDOM: { setViewport(size: object): void } }).happyDOM.setViewport({
    width,
    height: 800,
  });

function setup(options: {
  films?: Film[];
  showtimes?: Showtime[] | ((day: string) => Showtime[]);
  props?: Partial<AppProps>;
}) {
  const plan = vi.fn(async ({ sessionId }: SessionRef) => planOf(sessionId));
  const quickPlan = vi.fn(async (asked: Showtime) => planOf(asked.id));
  const films = vi.fn(async () => options.films ?? [film("film-1")]);
  const showtimes = vi.fn(async (_film: string, _cinema: string, day: string) =>
    typeof options.showtimes === "function" ? options.showtimes(day) : (options.showtimes ?? []),
  );
  const props: AppProps = {
    www: {
      films,
      showtimes,
      titles: async () => ({}),
      cinemas: async () => [],
    } as unknown as WwwClient,
    seats: { plan, quickPlan } as unknown as SeatClient,
    prefs: { cinema: DEFAULT_CINEMA, filmSlug: null, together: 2 },
    request: null,
    onPrefsChange: vi.fn(),
    onSchedule: vi.fn(),
    onClose: vi.fn(),
    onReserve: vi.fn(),
    ...options.props,
  };
  render(<App {...props} />);
  return { props, plan, quickPlan, films, showtimes };
}

const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const selected = () =>
  document.querySelector('.showtimes [aria-current="true"] .time')?.textContent;
const listed = () =>
  [...document.querySelectorAll(".showtimes .time")].map((element) => element.textContent);

beforeEach(() => {
  occupied = {};
  resize(1280);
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

  it("préfère la prochaine séance à une séance déjà commencée", async () => {
    // Il est 18:00 ; la première se vend encore.
    const salesEndAt = Date.now() + 10 * 60_000;
    setup({ showtimes: [showtime("1", "17:50", { salesEndAt }), showtime("2", "20:00")] });
    await advance(500);
    expect(listed()).toEqual(["17:50", "20:00"]);
    expect(selected()).toBe("20:00");
  });

  it("croit Pathé quand il annonce complet, même s'il reste un siège libre", async () => {
    occupied = { "1": 99 };
    const { quickPlan } = setup({
      showtimes: [showtime("1", "19:00", { soldOut: true }), showtime("2", "20:00")],
    });
    await advance(500);
    expect(selected()).toBe("20:00");
    screen.getByText("COMPLET");
    expect(quickPlan.mock.calls.map(([asked]) => asked.id)).toEqual(["2"]);
    fireEvent.click(screen.getByText("19:00"));
    await advance(500);
    screen.getByText("COMPLET : Pathé a fermé les ventes");
    expect(screen.queryByText(/Réserver cette séance/)).toBeNull();
  });

  it("ne change pas quand elle devient complète sous nos yeux", async () => {
    setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(selected()).toBe("19:00");
    occupied = { "1": 100 };
    fireEvent.click(screen.getByRole("button", { name: "Actualiser" }));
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
    const { quickPlan } = setup({ showtimes: [showtime("1", "14:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(listed()).toEqual(["20:00"]);
    expect(quickPlan).toHaveBeenCalledTimes(1);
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

  it("garde les séances du soir", async () => {
    vi.setSystemTime(Date.parse(`${DAY}T09:00:00Z`));
    setup({ showtimes: [showtime("1", "14:00"), showtime("2", "20:00")] });
    await advance(500);
    fireEvent.click(screen.getByRole("button", { name: "Dès 18 h" }));
    await advance(100);
    expect(listed()).toEqual(["20:00"]);
  });

  it("n'invente rien pour une séance sans réservation en ligne ou sans capacité", async () => {
    const { plan } = setup({
      showtimes: [
        showtime("1", "19:00", { booking: null }),
        showtime("2", "20:00", { capacity: null, unusualStatus: "inconnu" }),
      ],
    });
    await advance(500);
    screen.getByText("Pas de réservation en ligne");
    screen.getByText("inconnu");
    screen.getByText("100 places");
    fireEvent.click(screen.getByText("19:00"));
    await advance(500);
    screen.getByText(/Pathé ne donne pas son plan/);
    expect(plan).toHaveBeenCalledTimes(1);
  });
});

describe("places côte à côte", () => {
  it("dit pour chaque séance s'il y en a assez, et où", async () => {
    occupied = { "2": "une sur deux", "3": 80 };
    setup({
      showtimes: [showtime("1", "19:00"), showtime("2", "20:00"), showtime("3", "21:00")],
    });
    await advance(500);
    const rows = [...document.querySelectorAll(".showtimes .verdict")].map((v) => v.textContent);
    expect(rows).toEqual([
      "✓ 2 côte à côtebien placées100 places",
      "Places séparées50 places",
      "✓ 2 côte à côtetout devant20 places",
    ]);
    screen.getByText(/sont libres, bien placées/);
    expect(document.querySelectorAll(".seatmap .picked")).toHaveLength(2);
  });

  it("change de nombre sans rien redemander à Pathé, et le retient", async () => {
    occupied = { "1": "une sur deux" };
    const { props, plan, quickPlan } = setup({
      showtimes: [showtime("1", "19:00"), showtime("2", "20:00")],
    });
    await advance(500);
    expect(selected()).toBe("20:00");
    const calls = plan.mock.calls.length + quickPlan.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "1 place" }));
    await advance(500);
    expect(screen.getAllByText(/✓ De la place/)).toHaveLength(2);
    expect(plan.mock.calls.length + quickPlan.mock.calls.length).toBe(calls);
    expect(props.onPrefsChange).toHaveBeenLastCalledWith(expect.objectContaining({ together: 1 }));
  });

  it("« Bien placées » écarte les séances où il ne reste que le premier rang", async () => {
    occupied = { "1": 80, "2": 90 };
    const { quickPlan } = setup({
      films: [film("film-1", [DAY, NEXT])],
      showtimes: [showtime("1", "19:00"), showtime("2", "20:00"), showtime("3", "21:00")],
    });
    await advance(500);
    const calls = quickPlan.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Bien placées" }));
    await advance(500);
    expect(listed()).toEqual(["21:00"]);
    expect(selected()).toBe("21:00");
    expect(quickPlan).toHaveBeenCalledTimes(calls);
    occupied = { "3": 90 };
    fireEvent.click(screen.getByRole("button", { name: "Actualiser" }));
    await advance(500);
    screen.getByText(/Aucune séance avec 2 places côte à côte bien placées/);
    fireEvent.click(screen.getByRole("button", { name: "Accepter toutes les places" }));
    await advance(100);
    expect(listed()).toEqual(["19:00", "20:00", "21:00"]);
  });

  it("propose une suite quand aucune séance ne convient", async () => {
    occupied = { "1": "une sur deux" };
    setup({ films: [film("film-1", [DAY, NEXT])], showtimes: [showtime("1", "19:00")] });
    await advance(500);
    screen.getByText("Aucune séance avec 2 places côte à côte aujourd'hui.");
    screen.getByRole("button", { name: "Chercher tous les jours" });
    fireEvent.click(screen.getByRole("button", { name: "Essayer avec 1" }));
    await advance(100);
    expect(screen.queryByText(/Aucune séance/)).toBeNull();
  });
});

describe("tous les jours", () => {
  const films = [film("film-1", [DAY, NEXT])];
  const schedule = (day: string) =>
    day === DAY
      ? [showtime("1", "19:00"), showtime("2", "20:00")]
      : [showtime("3", "21:00", { startsAt: `${NEXT} 21:00:00` })];

  it("ne garde que les séances qui conviennent, jour par jour", async () => {
    occupied = { "1": 100 };
    setup({ films, showtimes: schedule });
    await advance(500);
    fireEvent.click(screen.getByRole("button", { name: "Tous les jours" }));
    await advance(1_000);
    expect(listed()).toEqual(["20:00", "21:00"]);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(["Aujourd'hui", "Demain"]),
    );
    expect(document.querySelector(".progress")?.textContent).toBe(
      "2 séances avec 2 places côte à côte",
    );
    // Le nombre par jour reste visible sur les onglets.
    screen.getByRole("button", { name: /Demain.*1 séance/ });
  });

  it("s'arrête et reprend à la demande", async () => {
    const { quickPlan } = setup({ films, showtimes: schedule });
    await advance(500);
    quickPlan.mockImplementation(() => new Promise(() => undefined));
    fireEvent.click(screen.getByRole("button", { name: "Tous les jours" }));
    await advance(100);
    fireEvent.click(screen.getByRole("button", { name: "Arrêter" }));
    await advance(100);
    screen.getByText(/2 \/ 3/);
    quickPlan.mockImplementation(async (asked: Showtime) => planOf(asked.id));
    fireEvent.click(screen.getByRole("button", { name: "Reprendre" }));
    await advance(500);
    expect(listed()).toEqual(["19:00", "20:00", "21:00"]);
    expect(screen.queryByRole("button", { name: "Arrêter" })).toBeNull();
  });
});

describe("téléphone", () => {
  beforeEach(() => resize(390));

  it("montre d'abord la liste, puis le plan en plein écran, et revient en arrière", async () => {
    setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    expect(document.querySelector(".plan")).toBeNull();
    fireEvent.click(screen.getByText("20:00"));
    await advance(500);
    expect(document.querySelector(".seatmap")).not.toBeNull();
    expect(document.querySelector<HTMLElement>(".browse")!.inert).toBe(true);
    dispatchEvent(new PopStateEvent("popstate"));
    await advance(100);
    expect(document.querySelector(".plan")).toBeNull();
    expect(document.querySelector<HTMLElement>(".browse")!.inert).toBe(false);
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

  it("ouvre la liste des cinémas sur le cinéma en cours, même si elle arrive après", async () => {
    const cinema = (slug: string) => ({ slug, name: slug, city: "" });
    const www = {
      films: async () => [film("film-1")],
      showtimes: async () => [],
      titles: async () => ({}),
      cinemas: async () => [cinema("a"), cinema("b"), DEFAULT_CINEMA],
    } as unknown as WwwClient;
    setup({ props: { www } });
    await advance(100);
    fireEvent.click(screen.getByRole("combobox", { name: "Cinéma" }));
    await advance(100);
    const active = screen.getByRole("listbox").querySelector(".active");
    expect(active?.textContent).toContain(DEFAULT_CINEMA.name);
  });

  it("↓ passe aux séances juste après le choix d'un film", async () => {
    setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    const input = screen.getByRole("combobox", { name: "Film" });
    input.focus();
    await advance(50);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    await advance(50);
    expect(selected()).toBe("20:00");
  });

  it("répond même si le focus est resté sur la page de Pathé", async () => {
    const { props } = setup({ showtimes: [showtime("1", "19:00"), showtime("2", "20:00")] });
    await advance(500);
    fireEvent.keyDown(document.body, { key: "ArrowDown" });
    await advance(50);
    expect(selected()).toBe("20:00");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowUp" });
    await advance(50);
    expect(selected()).toBe("19:00");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledOnce();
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
    const prefs = (filmSlug: string) => ({
      prefs: { cinema: DEFAULT_CINEMA, filmSlug, together: 2 },
    });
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
    screen.getByText(/100 places libres \/ 100/);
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
