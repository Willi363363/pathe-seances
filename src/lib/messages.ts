/** Messages entre le service worker et les pages Pathé. */

/** Service worker → page : l'icône a été cliquée sur cet onglet. */
export interface ActivateMessage {
  type: "activate";
}
/** Réponse de la page. Sans réponse, l'onglet n'est pas une page Pathé. */
export type ActivateReply =
  /** Page s.pathe.fr : l'écran s'est ouvert (ou fermé) sur place. */
  | { handled: true }
  /** Page www.pathe.fr : le service worker doit ouvrir l'écran, sur ce film s'il y en a un. */
  | { handled: false; filmSlug: string | null };

/** Page www.pathe.fr → service worker : ouvrir l'écran sur ce film. */
export interface OpenMessage {
  type: "open";
  filmSlug: string;
}

export const isActivate = (message: unknown): message is ActivateMessage =>
  (message as ActivateMessage | null)?.type === "activate";
export const isOpen = (message: unknown): message is OpenMessage =>
  (message as OpenMessage | null)?.type === "open";
