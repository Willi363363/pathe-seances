import { useEffect, useId, useRef, useState } from "preact/hooks";

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

interface Props {
  label: string;
  /** Libellé affiché tant qu'on ne cherche pas. */
  current: string;
  value: string | null;
  options: Option[];
  /** Message quand la liste est vide (chargement, erreur). */
  emptyMessage: string;
  onOpen?: () => void;
  onChange: (option: Option) => void;
}

/** Texte sans accents ni majuscules, pour la recherche. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Liste déroulante avec recherche, utilisable au clavier (motif ARIA « combobox »). */
export function Combobox(props: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const matches = props.options.filter((option) =>
    plain(`${option.label} ${option.hint ?? ""}`).includes(plain(query.trim())),
  );

  const currentIndex = () =>
    Math.max(
      0,
      props.options.findIndex((option) => option.value === props.value),
    );

  const show = () => {
    if (open) return;
    setOpen(true);
    setQuery("");
    setActive(currentIndex());
    props.onOpen?.();
  };
  const choose = (option: Option | undefined) => {
    if (!option) return;
    setOpen(false);
    props.onChange(option);
  };

  // La liste peut arriver après l'ouverture : on se replace sur le choix en cours.
  useEffect(() => {
    if (open && query === "") setActive(currentIndex());
  }, [props.options.length]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!open) show();
      else {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((index) => Math.min(matches.length - 1, Math.max(0, index + step)));
      }
    } else if (event.key === "Enter" && open) {
      choose(matches[active]);
    } else {
      return;
    }
    // Le panneau a ses propres raccourcis (↑, ↓, Échap) : ils ne doivent pas se cumuler.
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div class="combo">
      <input
        type="text"
        role="combobox"
        aria-label={props.label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined}
        autocomplete="off"
        spellcheck={false}
        placeholder={open ? props.current : props.label}
        value={open ? query : props.current}
        onFocus={show}
        onClick={show}
        onBlur={() => setOpen(false)}
        onInput={(event) => {
          setQuery(event.currentTarget.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul
          role="listbox"
          id={`${id}-list`}
          aria-label={props.label}
          ref={list}
          // Garde le focus dans le champ, sinon toucher l'ascenseur fermerait la liste.
          onMouseDown={(event) => event.preventDefault()}
        >
          {matches.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={option.value === props.value}
              class={index === active ? "active" : ""}
              // mousedown et non click : le champ perdrait le focus et la liste se fermerait avant.
              onMouseDown={() => choose(option)}
            >
              <span>{option.label}</span>
              {option.hint && <small>{option.hint}</small>}
            </li>
          ))}
          {matches.length === 0 && (
            <li class="empty" role="presentation">
              {props.options.length === 0 ? props.emptyMessage : "Aucun résultat"}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
