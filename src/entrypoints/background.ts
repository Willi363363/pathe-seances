import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { toPatheError } from "../lib/errors";
import { Http } from "../lib/http";
import { type ActivateMessage, type ActivateReply, isOpen } from "../lib/messages";
import { findBookingUrl, withOpenRequest } from "../lib/opening";
import { WwwClient } from "../lib/pathe/www";
import { loadPrefs } from "../lib/prefs";
import { extensionStore } from "../lib/store";

/**
 * Ouvre l'écran quand on clique sur l'icône, qu'on tape le raccourci, ou qu'on utilise le bouton
 * « Voir les places ». Rien ne tourne en dehors de ces trois cas.
 */
export default defineBackground(() => {
  const store = extensionStore();
  const http = new Http({ fetch: (...args) => fetch(...args), store });
  const www = new WwwClient(http, store);

  /** Ouvre une page de réservation officielle ; le content script affiche l'écran par-dessus. */
  async function open(filmSlug: string | null): Promise<void> {
    const prefs = await loadPrefs(store);
    let url: string;
    try {
      const wanted = filmSlug ?? prefs.filmSlug;
      url = withOpenRequest(await findBookingUrl(www, prefs.cinema.slug, wanted), { filmSlug });
    } catch (error) {
      const { kind, retryAt } = toPatheError(error);
      const params = new URLSearchParams({ raison: kind, cinema: prefs.cinema.name });
      if (retryAt) params.set("apres", String(retryAt));
      url = `${browser.runtime.getURL("/erreur.html")}?${params}`;
    }
    await browser.tabs.create({ url });
  }

  browser.action.onClicked.addListener(async (tab) => {
    let reply: ActivateReply | undefined;
    if (tab.id !== undefined) {
      const message: ActivateMessage = { type: "activate" };
      // Rejeté quand l'onglet n'est pas une page Pathé : cas normal.
      reply = await browser.tabs.sendMessage(tab.id, message).catch(() => undefined);
    }
    if (!reply?.handled) await open(reply?.filmSlug ?? null);
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isOpen(message)) return;
    void open(message.filmSlug).finally(() => sendResponse(null));
    return true; // réponse asynchrone
  });
});
