import { GROUPS, isOriginal, type ShelfView, SORTS, STATUSES } from "./view";

const FORMATS = { epub: "EPUB", pdf: "PDF", text: "Text", markdown: "Markdown", html: "HTML" };

function Choice(props: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="view__field">
      {props.label}
      <select value={props.value} onChange={(event) => props.onChange(event.target.value)}>
        {Object.entries(props.options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Sort and filter controls for the bookshelf, with undo (SVTOB-101). */
export function ViewControls({ shelfView }: { shelfView: ShelfView }) {
  const { view, change, undo, reset, canUndo } = shelfView;
  const set = (key: string) => (value: string) => change({ [key]: value });
  return (
    <section className="view" aria-label="Sort and filter">
      <details>
        <summary className="view__summary">Sort and filter</summary>
        <div className="view__fields">
          <Choice label="Arrange by" value={view.group} options={GROUPS} onChange={set("group")} />
          <Choice label="Sort by" value={view.sort} options={SORTS} onChange={set("sort")} />
          <Choice
            label="File type"
            value={view.format}
            options={{ all: "All types", ...FORMATS }}
            onChange={set("format")}
          />
          <Choice
            label="Progress"
            value={view.status}
            options={{ all: "Any progress", ...STATUSES }}
            onChange={set("status")}
          />
          <label className="view__field view__field--wide">
            Title or author
            <input
              type="search"
              className="name-form__input"
              value={view.words}
              onChange={(event) => change({ words: event.target.value })}
            />
          </label>
        </div>
      </details>
      {canUndo || !isOriginal(view) ? (
        <div className="view__undo">
          <button type="button" className="name-form__button" disabled={!canUndo} onClick={undo}>
            Undo
          </button>
          {!isOriginal(view) ? (
            <>
              <button type="button" className="name-form__button" onClick={reset}>
                Back to my shelves
              </button>
              <p className="card__empty">Your own arrangement is unchanged.</p>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
