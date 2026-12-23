import { hourMinute, parisDateTime } from "../lib/clock";
import type { PatheError } from "../lib/errors";

function message(error: PatheError, subject: string): string {
  switch (error.kind) {
    case "limited":
      return `Pathé limite les requêtes. Réessaie ${
        error.retryAt
          ? `après ${hourMinute(parisDateTime(error.retryAt))}`
          : "dans quelques minutes"
      }.`;
    case "format":
      return `Pathé a changé le format de ses réponses : ${subject} ne peut pas être lu. L'extension est à mettre à jour.`;
    case "network":
      return `${subject} indisponible : pas de réponse de Pathé. Vérifie ta connexion.`;
    default:
      return `${subject} indisponible pour le moment.`;
  }
}

interface Props {
  error: PatheError;
  /** Ce qui manque, par exemple « Programme Pathé ». */
  subject: string;
  now: number;
  onRetry: () => void;
}

export function ErrorNotice({ error, subject, now, onRetry }: Props) {
  const tooEarly = error.retryAt !== undefined && error.retryAt > now;
  return (
    <div class="notice error" role="alert">
      <p>{message(error, subject)}</p>
      <button type="button" onClick={onRetry} disabled={tooEarly}>
        Réessayer
      </button>
      {error.kind !== "limited" && (error.endpoint || error.detail) && (
        <details>
          <summary>Détail technique</summary>
          <code>
            {error.kind} {error.endpoint} {error.detail}
          </code>
        </details>
      )}
    </div>
  );
}
