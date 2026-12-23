import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";
import { type ActivateReply, isActivate, type OpenMessage } from "../lib/messages";
import { filmSlugFromPath } from "../lib/pathe/ids";

/**
 * Ajoute un bouton flottant « Voir les places » sur les pages film de www.pathe.fr.
 * Il ne s'accroche à aucun élément du site : il ne dépend que de l'adresse de la page.
 */
export default defineContentScript({
  matches: ["https://www.pathe.fr/*"],
  main(ctx) {
    const host = document.createElement("pathe-seances-bouton");
    host.style.cssText = "all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483646";
    const button = document.createElement("button");
    button.type = "button";
    button.style.cssText =
      "font:600 15px system-ui,sans-serif;color:#14161c;background:#ffc72c;border:0;" +
      "border-radius:999px;padding:12px 20px;cursor:pointer;box-shadow:0 4px 16px rgb(0 0 0/.4)";
    host.attachShadow({ mode: "open" }).append(button);

    const ready = () => {
      button.textContent = "Voir les places";
      button.disabled = false;
    };
    ready();

    button.addEventListener("click", async () => {
      const filmSlug = filmSlugFromPath(location.pathname);
      if (!filmSlug) return;
      button.textContent = "Ouverture…";
      button.disabled = true;
      const message: OpenMessage = { type: "open", filmSlug };
      try {
        await browser.runtime.sendMessage(message);
        ready();
      } catch {
        // L'extension a été rechargée ou mise à jour depuis l'ouverture de la page.
        button.textContent = "Recharge la page";
      }
    });

    const update = (pathname: string) => {
      if (filmSlugFromPath(pathname)) document.documentElement.append(host);
      else host.remove();
    };
    update(location.pathname);
    // Le site change de page sans recharger : on suit l'adresse. L'événement arrive avant que
    // `location` ne change, il faut donc lire l'adresse qu'il annonce.
    ctx.addEventListener(window, "wxt:locationchange", (event) => update(event.newUrl.pathname));
    ctx.onInvalidated(() => host.remove());

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isActivate(message)) return;
      const filmSlug = filmSlugFromPath(location.pathname);
      sendResponse({ handled: false, filmSlug } satisfies ActivateReply);
    });
  },
});
