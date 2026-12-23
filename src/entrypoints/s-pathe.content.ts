import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";
import { type ActivateReply, isActivate } from "../lib/messages";
import { extensionStore } from "../lib/store";
import { startScreen } from "../screen/screen";

/** L'écran, sur s.pathe.fr. */
export default defineContentScript({
  matches: ["https://s.pathe.fr/*"],
  runAt: "document_start",
  main(ctx) {
    const screen = startScreen(extensionStore());
    ctx.onInvalidated(() => screen.close());

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isActivate(message)) return;
      screen.toggle();
      sendResponse({ handled: true } satisfies ActivateReply);
    });

    // Builds d'essai seulement (docs/TESTS.md) : recharge l'extension sans passer par
    // chrome://extensions. Absent d'un build normal.
    if (import.meta.env.WXT_ESSAI) {
      document.addEventListener("pathe-seances:recharger", () => {
        void browser.runtime.sendMessage({ type: "reload" });
      });
    }
  },
});
