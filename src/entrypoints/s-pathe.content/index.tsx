import "./style.css";
import { render } from "preact";
import { browser } from "wxt/browser";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { defineContentScript } from "wxt/utils/define-content-script";
import { Http } from "../../lib/http";
import { type ActivateReply, isActivate } from "../../lib/messages";
import { type OpenRequest, parseOpenRequest } from "../../lib/opening";
import { parseBookingUrl } from "../../lib/pathe/ids";
import { SeatClient } from "../../lib/pathe/seatmap";
import { WwwClient } from "../../lib/pathe/www";
import { loadPrefs, savePrefs } from "../../lib/prefs";
import { extensionStore } from "../../lib/store";
import { App } from "../../ui/App";

/**
 * Affiche l'écran par-dessus la page de réservation officielle. C'est le seul endroit d'où
 * le plan de salle est lisible (docs/ARCHITECTURE.md). La page officielle reste intacte dessous.
 */
export default defineContentScript({
  matches: ["https://s.pathe.fr/*"],
  // Tôt, pour lire la demande d'ouverture avant que le site ne touche à l'adresse.
  runAt: "document_start",
  cssInjectionMode: "ui",
  async main(ctx) {
    const request = parseOpenRequest(location.hash);
    if (request) history.replaceState(history.state, "", location.pathname + location.search);

    const store = extensionStore();
    const http = new Http({ fetch: (...args) => fetch(...args), store });
    const www = new WwwClient(http, store);
    // On laisse la page officielle finir de se charger avant de demander des plans.
    const pageReady = whenReady(() => document.readyState === "complete", window, "load");
    const seats = new SeatClient(http, pageReady);
    const domReady = whenReady(
      () => document.readyState !== "loading",
      document,
      "DOMContentLoaded",
    );

    /** Ferme l'écran ouvert ; `null` quand il est fermé. */
    let close: (() => void) | null = null;
    let opening = false;

    async function open(openRequest: OpenRequest | null) {
      if (close || opening) return;
      opening = true;
      await domReady;
      const prefs = await loadPrefs(store);
      const ui = await createShadowRootUi(ctx, {
        name: "pathe-seances",
        position: "modal",
        zIndex: 2147483647,
        // Sur <html> et non dans <body> : l'application de Pathé peut réécrire son <body>.
        anchor: "html",
        append: "last",
        // Les raccourcis clavier de Pathé ne doivent pas réagir à ce qu'on tape ici.
        isolateEvents: ["keydown", "keyup", "keypress"],
        onMount(container) {
          render(
            <App
              www={www}
              seats={seats}
              prefs={prefs}
              request={openRequest}
              onPrefsChange={(next) => void savePrefs(store, next)}
              onClose={() => close?.()}
              onReserve={reserve}
            />,
            container,
          );
          return container;
        },
        onRemove: (container) => container && render(null, container),
      });
      ui.mount();

      // La page du dessous ne défile plus et ne reçoit plus le focus tant que l'écran est ouvert.
      const { body, documentElement } = document;
      const overflow = documentElement.style.overflow;
      documentElement.style.overflow = "hidden";
      body.inert = true;
      close = () => {
        close = null;
        ui.remove();
        documentElement.style.overflow = overflow;
        body.inert = false;
      };
      opening = false;
    }

    /** Rend la page officielle, sur la séance choisie. L'achat se fait là, jamais dans l'écran. */
    function reserve(bookingUrl: string) {
      const target = parseBookingUrl(bookingUrl);
      const here = parseBookingUrl(location.href);
      if (!target) return;
      if (here?.sessionId === target.sessionId && here.cinemaId === target.cinemaId) close?.();
      else location.assign(bookingUrl);
    }

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isActivate(message)) return;
      if (close) close();
      else void open(null);
      sendResponse({ handled: true } satisfies ActivateReply);
    });

    if (request) await open(request);
    void www.purge();
  },
});

function whenReady(isReady: () => boolean, target: EventTarget, event: string): Promise<void> {
  return isReady()
    ? Promise.resolve()
    : new Promise((resolve) => target.addEventListener(event, () => resolve(), { once: true }));
}
