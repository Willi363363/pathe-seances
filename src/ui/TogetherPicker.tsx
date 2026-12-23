import { MAX_TOGETHER } from "../lib/prefs";

interface Props {
  value: number;
  onChange: (value: number) => void;
}

/** La première question à poser : combien de places, l'une à côté de l'autre ? */
export function TogetherPicker({ value, onChange }: Props) {
  return (
    <div class="together" role="group" aria-label="Places côte à côte">
      <span aria-hidden="true">Places côte à côte</span>
      <div class="segments">
        {Array.from({ length: MAX_TOGETHER }, (_, index) => index + 1).map((count) => (
          <button
            type="button"
            key={count}
            aria-label={count === 1 ? "1 place" : `${count} places`}
            aria-pressed={count === value}
            onClick={() => onChange(count)}
          >
            {count}
          </button>
        ))}
      </div>
    </div>
  );
}
