import { useState } from "react";
import { MAX_NAME } from "./layout";

interface Props {
  label: string;
  action: string;
  initial?: string;
  /** Returns false when the name cannot be used. */
  onSubmit: (name: string) => boolean;
}

/** A one-line form for naming a shelf or a genre. */
export function NameForm({ label, action, initial = "", onSubmit }: Props) {
  const [name, setName] = useState(initial);
  const [refused, setRefused] = useState(false);
  return (
    <form
      className="name-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        const accepted = onSubmit(name);
        setRefused(!accepted);
        if (accepted) setName(initial);
      }}
    >
      <input
        className="name-form__input"
        aria-label={label}
        placeholder={label}
        maxLength={MAX_NAME}
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setRefused(false);
        }}
      />
      <button type="submit" className="name-form__button" disabled={!name.trim()}>
        {action}
      </button>
      {refused ? (
        <p className="name-form__problem" role="alert">
          That name is already used.
        </p>
      ) : null}
    </form>
  );
}
