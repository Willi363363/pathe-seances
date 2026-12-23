import { render } from "preact";
import { Http } from "../lib/http";
import { type OpenRequest, parseOpenRequest, rememberDoorway } from "../lib/opening";
import { parseBookingUrl } from "../lib/pathe/ids";
import { SeatClient } from "../lib/pathe/seatmap";
import { WwwClient } from "../lib/pathe/www";
import { loadPrefs, savePrefs } from "../lib/prefs";
import type { KeyValueStore } from "../lib/store";
import { App } from "../ui/App";
import css from "../ui/style.css?inline";

export interface Screen {
  toggle(): void;
  close(): void;
}

/**
 * Pose l'écran par-dessus la page de réservation officielle, qui reste intacte dessous.
 * C'est le seul endroit d'où le plan de salle est lisible (docs/ARCHITECTURE.md).
 * À appeler au tout début du chargement, avant que le site ne touche à l'adresse.
 */
export function startScreen(store: KeyValueStore): Screen {
  const request = parseOpenRequest(location.hash);
  if (request) history.replaceState(history.state, "", location.pathname + location.search);

  const http = new Http({ fetch: (...args) => fetch(...args), store });
  const www = new WwwClient(http, store);
  const domReady = new Promise<void>((resolve) => {
    if (document.readyState !== "loading") resolve();
    else document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
  });
  const seats = new SeatClient(http, store, domReady);

  let unmount: (() => void) | null = null;
  let opening = false;

  async function open(openRequest: OpenRequest | null) {
    if (unmount || opening) return;
    opening = true;
    const prefs = await loadPrefs(store);
    if (!document.documentElement) await domReady;

    const { host, container } = createHost();
    render(
      <App
        www={www}
        seats={seats}
        prefs={prefs}
        request={openRequest}
        onPrefsChange={(next) => void savePrefs(store, next)}
        onSchedule={(showtimes) => void rememberDoorway(store, showtimes)}
        onClose={close}
        onReserve={reserve}
      />,
      container,
    );
    const releasePage = holdPage(domReady);
    unmount = () => {
      render(null, container);
      host.remove();
      releasePage();
    };
    opening = false;
  }

  function close() {
    unmount?.();
    unmount = null;
  }

  /** Rend la page officielle, sur la séance choisie. L'achat se fait là, jamais dans l'écran. */
  function reserve(bookingUrl: string) {
    const target = parseBookingUrl(bookingUrl);
    const here = parseBookingUrl(location.href);
    if (!target) return;
    if (here?.sessionId === target.sessionId && here.cinemaId === target.cinemaId) close();
    else location.assign(bookingUrl);
  }

  if (request) void open(request);
  void www.purge();
  return { toggle: () => (unmount ? close() : void open(null)), close };
}

/** Un élément à nous, dont les styles et le clavier sont isolés de ceux de Pathé. */
function createHost() {
  const host = document.createElement("pathe-seances");
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  const container = document.createElement("div");
  root.append(style, container);
  // Les raccourcis de Pathé ne doivent pas réagir à ce qu'on tape ici.
  for (const type of ["keydown", "keyup", "keypress"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  // Sur <html> et non dans <body> : l'application de Pathé peut réécrire son <body>.
  document.documentElement.append(host);
  return { host, container };
}

/** La page du dessous ne défile plus et ne reçoit plus le focus. Rend de quoi la libérer. */
function holdPage(domReady: Promise<void>): () => void {
  const { documentElement } = document;
  const { overflow } = documentElement.style;
  let held = true;
  documentElement.style.overflow = "hidden";
  void domReady.then(() => {
    if (held) document.body.inert = true;
  });
  return () => {
    held = false;
    documentElement.style.overflow = overflow;
    if (document.body) document.body.inert = false;
  };
}
