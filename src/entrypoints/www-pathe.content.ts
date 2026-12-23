import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";
import { type ActivateReply, isActivate, type OpenMessage } from "../lib/messages";
import { filmSlugFromPath } from "../lib/pathe/ids";
import { startFilmButton } from "../screen/film-button";

/** Le bouton « Voir les places », sur www.pathe.fr. */
export default defineContentScript({
  matches: ["https://www.pathe.fr/*"],
  main(ctx) {
    // Échoue si l'extension a été rechargée ou mise à jour depuis l'ouverture de la page.
    const stop = startFilmButton(async (filmSlug) => {
      await browser.runtime.sendMessage({ type: "open", filmSlug } satisfies OpenMessage);
    });
    ctx.onInvalidated(stop);

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isActivate(message)) return;
      const filmSlug = filmSlugFromPath(location.pathname);
      sendResponse({ handled: false, filmSlug } satisfies ActivateReply);
    });
  },
});
