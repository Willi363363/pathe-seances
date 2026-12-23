import { filmSlugFromPath } from "../lib/pathe/ids";

/** Le site change de page sans recharger : on relit l'adresse à ce rythme. */
const WATCH_MS = 500;

/**
 * Ajoute un bouton flottant « Voir les places » sur les pages film de www.pathe.fr.
 * Il ne s'accroche à aucun élément du site : il ne dépend que de l'adresse de la page.
 * Rend de quoi le retirer.
 */
export function startFilmButton(openFilm: (filmSlug: string) => Promise<void>): () => void {
  const host = document.createElement("pathe-seances-bouton");
  host.style.cssText = "all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483646";
  const button = document.createElement("button");
  button.type = "button";
  button.style.cssText =
    "font:600 16px system-ui,sans-serif;color:#14161c;background:#ffc72c;border:0;" +
    "border-radius:999px;min-height:48px;padding:0 22px;cursor:pointer;" +
    "box-shadow:0 4px 16px rgb(0 0 0/.4)";
  host.attachShadow({ mode: "open" }).append(button);

  const ready = () => {
    button.textContent = "Voir les places";
    button.disabled = false;
  };
  ready();
  // Page retrouvée avec « Précédent » : le bouton était resté sur « Ouverture… ».
  addEventListener("pageshow", ready);

  button.addEventListener("click", async () => {
    const filmSlug = filmSlugFromPath(location.pathname);
    if (!filmSlug) return;
    button.textContent = "Ouverture…";
    button.disabled = true;
    try {
      await openFilm(filmSlug);
      ready();
    } catch {
      button.textContent = "Recharge la page";
    }
  });

  const update = () => {
    const wanted = filmSlugFromPath(location.pathname) !== null;
    // Au tout début du chargement, la page peut encore être vide : on réessaie au tour suivant.
    if (wanted && !host.isConnected) document.documentElement?.append(host);
    else if (!wanted) host.remove();
  };
  update();
  const timer = setInterval(update, WATCH_MS);
  return () => {
    clearInterval(timer);
    removeEventListener("pageshow", ready);
    host.remove();
  };
}
