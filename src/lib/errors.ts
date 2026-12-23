/**
 * Erreurs de la couche Pathé. L'interface choisit son message d'après `kind`,
 * jamais d'après le texte de l'erreur.
 */
export type PatheErrorKind =
  /** 403 ou 429 : Pathé limite les requêtes. On s'arrête, sans nouvel essai automatique. */
  | "limited"
  /** 401 malgré un jeton renouvelé. */
  | "unauthorized"
  /** Autre code HTTP en erreur. */
  | "http"
  /** Pas de réponse : hors ligne, délai dépassé, CORS. */
  | "network"
  /** La réponse n'a plus la forme attendue : Pathé a changé son API. */
  | "format"
  /** Aucune séance à ouvrir. */
  | "empty";

export class PatheError extends Error {
  readonly kind: PatheErrorKind;
  /** Chemin appelé, sans domaine ni en-tête : peut être montré et copié sans risque. */
  readonly endpoint: string;
  /** Détail technique (code HTTP, champs invalides). Ne contient jamais le jeton. */
  readonly detail: string;
  /** Pour `limited` : instant (ms) à partir duquel on peut réessayer à la main. */
  readonly retryAt: number | undefined;

  constructor(
    kind: PatheErrorKind,
    options: { endpoint?: string; detail?: string; retryAt?: number } = {},
  ) {
    super(`Pathé (${kind}) ${options.endpoint ?? ""} ${options.detail ?? ""}`.trim());
    this.name = "PatheError";
    this.kind = kind;
    this.endpoint = options.endpoint ?? "";
    this.detail = options.detail ?? "";
    this.retryAt = options.retryAt;
  }
}

/** Ramène n'importe quelle exception à une `PatheError`. */
export function toPatheError(error: unknown): PatheError {
  if (error instanceof PatheError) return error;
  return new PatheError("network", {
    detail: error instanceof Error ? error.message : String(error),
  });
}
