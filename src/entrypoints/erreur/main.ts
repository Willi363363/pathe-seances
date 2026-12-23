import { hourMinute, parisDateTime } from "../../lib/clock";
import type { PatheErrorKind } from "../../lib/errors";

/** Page affichée quand le service worker n'a trouvé aucune page de réservation à ouvrir. */
const params = new URLSearchParams(location.search);
const kind = params.get("raison") as PatheErrorKind | null;
const cinema = params.get("cinema") ?? "ce cinéma";
const after = Number(params.get("apres"));

const messages: Partial<Record<PatheErrorKind, string>> = {
  limited: `Pathé limite les requêtes. Réessaie ${
    after ? `après ${hourMinute(parisDateTime(after))}` : "dans quelques minutes"
  }.`,
  empty: `Aucune séance réservable trouvée à ${cinema}.`,
  format: "Pathé a changé le format de ses réponses. L'extension est à mettre à jour.",
  network: "Pas de réponse de Pathé. Vérifie ta connexion, puis clique à nouveau sur l'icône.",
};

// textContent : le nom du cinéma vient de l'adresse, il ne doit jamais être lu comme du HTML.
document.querySelector("#raison")!.textContent =
  (kind && messages[kind]) ?? "Le programme Pathé est indisponible pour le moment.";
