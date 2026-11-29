import { useRef, useState } from "react";
import { Progress, running } from "../online/Progress";
import type { Job } from "../online/useDownloads";
import { ACCEPT } from "./importFile";
import {
  addGenre,
  addShelf,
  booksIn,
  placeBooks,
  removeGenre,
  removeShelf,
  renameGenre,
  renameShelf,
  type ShelfLayout,
} from "./layout";
import { NameForm } from "./NameForm";
import { progress, Spine } from "./Spine";
import type { OwnMeta } from "./types";
import type { Shelf } from "./useShelf";
import {
  autoShelves,
  filterBooks,
  isFiltered,
  ORIGINAL,
  type ShelfView,
  sortBooks,
  useShelfView,
} from "./view";
import { ViewControls } from "./ViewControls";

interface Props {
  shelf: Shelf;
  layout: ShelfLayout;
  onLayout: (change: (layout: ShelfLayout) => ShelfLayout) => void;
  onOpen: (place: string) => void;
  onBack: () => void;
  onFindOnline?: () => void;
  /** Sorting and filtering, held by the app so it lasts while a book is read. */
  shelfView?: ShelfView;
  /** Books on their way from an online library. */
  downloads?: Readonly<Record<string, Job>>;
}

/**
 * The explorer's bookshelf (SVTOB-93): their own shelves, genres on each shelf, and every
 * uploaded book or document standing spine-out.
 */
export function BookshelfScreen(props: Props) {
  const { shelf, layout, onLayout, onOpen, onBack, onFindOnline } = props;
  const input = useRef<HTMLInputElement>(null);
  /** Genre the next chosen files go to. */
  const target = useRef<string | null>(null);
  const [arranging, setArranging] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const ownView = useShelfView();
  const shelfView = props.shelfView ?? ownView;
  const { view } = shelfView;
  const filtered = isFiltered(view);
  // What is shown. The explorer's shelves themselves are never changed by it.
  const shown = sortBooks(filterBooks(shelf.books, view), view.sort);
  const mine = view.group === ORIGINAL.group;
  // Books can be moved only where they are shown in the explorer's own arrangement.
  const canArrange = mine && view.sort === ORIGINAL.sort && !filtered;
  const editing = arranging && canArrange;
  const picked = editing ? shelf.books.find((b) => b.id === selected) : undefined;
  const unsorted = booksIn(layout, shown, null);

  const choose = (genreId: string | null) => {
    target.current = genreId;
    input.current?.click();
  };

  // Applies a change and says whether it was accepted, for the naming forms.
  const attempt = (change: (current: ShelfLayout) => ShelfLayout) => {
    if (change(layout) === layout) return false;
    onLayout(change);
    return true;
  };

  const row = (books: OwnMeta[], name: string) => (
    <ul className="plank" aria-label={`Books in ${name}`}>
      {books.map((book) => (
        <li key={book.id} className="plank__slot">
          <Spine
            book={book}
            selected={editing ? book.id === selected : undefined}
            onPress={() =>
              editing
                ? setSelected(book.id === selected ? null : book.id)
                : onOpen("own:" + book.id)
            }
          />
        </li>
      ))}
      {books.length === 0 ? <li className="plank__slot plank__empty">No books here yet</li> : null}
    </ul>
  );

  return (
    <section className="shelves" aria-labelledby="shelves-title">
      <button type="button" className="text-action" onClick={onBack}>
        ← Back
      </button>
      <h1 id="shelves-title" className="floor__title">
        Your bookshelf
      </h1>

      <input
        ref={input}
        className="shelves__input"
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Choose books to add"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Cleared so the same file can be chosen again.
          event.target.value = "";
          if (!files.length) return;
          const genreId = target.current;
          void shelf.add(files).then((ids) => onLayout((l) => placeBooks(l, ids, genreId)));
        }}
      />
      <button
        type="button"
        className="primary-action shelves__add"
        disabled={shelf.adding !== null}
        onClick={() => choose(null)}
      >
        Add books or guides
      </button>
      <p className="card__empty">EPUB, PDF, text, Markdown or HTML. Files stay on this device.</p>
      {onFindOnline ? (
        <button type="button" className="shelves__mode shelves__open" onClick={onFindOnline}>
          Find books online
        </button>
      ) : null}

      {shelf.adding ? <p role="status">Adding {shelf.adding}…</p> : null}
      {Object.values(props.downloads ?? {})
        .filter(running)
        .map((job) => (
          <div key={job.id} className="online__book">
            <p className="online__title">{job.title}</p>
            <Progress job={job} />
          </div>
        ))}
      {shelf.problems.length ? (
        <ul className="shelves__problems" role="alert">
          {shelf.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
      {shelf.ready && shelf.books.length === 0 ? (
        <p className="card__empty">Your shelf is empty.</p>
      ) : null}

      {shelf.books.length > 0 ? <ViewControls shelfView={shelfView} /> : null}
      {filtered && shown.length === 0 ? (
        <p className="card__empty">No books match these filters.</p>
      ) : null}

      {canArrange ? (
        <button
          type="button"
          className="shelves__mode"
          aria-pressed={arranging}
          onClick={() => {
            setArranging(!arranging);
            setSelected(null);
          }}
        >
          {arranging ? "Done arranging" : "Arrange shelves"}
        </button>
      ) : null}
      {editing ? (
        <p className="card__empty">Tap a book to move or remove it. Rename shelves and genres.</p>
      ) : null}

      {mine
        ? null
        : autoShelves(shown, view.group as Exclude<typeof view.group, "mine">).map((auto) => (
            <section key={auto.name} className="bookcase" aria-label={`Shelf: ${auto.name}`}>
              <h2 className="bookcase__name">{auto.name}</h2>
              {row(auto.books, auto.name)}
            </section>
          ))}

      {(mine ? layout.shelves : [])
        // While filtering, shelves with nothing to show are left out.
        .filter((s) => !filtered || s.genres.some((g) => booksIn(layout, shown, g.id).length))
        .map((userShelf) => (
          <section key={userShelf.id} className="bookcase" aria-label={`Shelf: ${userShelf.name}`}>
            <h2 className="bookcase__name">{userShelf.name}</h2>
            {editing ? (
              <div className="bookcase__tools">
                <NameForm
                  key={userShelf.name}
                  label={`Rename shelf ${userShelf.name}`}
                  action="Rename"
                  initial={userShelf.name}
                  onSubmit={(name) => attempt((l) => renameShelf(l, userShelf.id, name))}
                />
                <Confirm
                  label={`Remove shelf ${userShelf.name}`}
                  text="Remove shelf"
                  onConfirm={() => onLayout((l) => removeShelf(l, userShelf.id))}
                />
              </div>
            ) : null}

            {userShelf.genres
              .filter((genre) => !filtered || booksIn(layout, shown, genre.id).length > 0)
              .map((genre) => (
                <div key={genre.id} className="genre">
                  <div className="genre__head">
                    <h3 className="genre__name">{genre.name}</h3>
                    <button
                      type="button"
                      className="genre__add"
                      aria-label={`Add books to ${genre.name}`}
                      disabled={shelf.adding !== null}
                      onClick={() => choose(genre.id)}
                    >
                      + Add
                    </button>
                  </div>
                  {row(booksIn(layout, shown, genre.id), genre.name)}
                  {editing ? (
                    <div className="bookcase__tools">
                      <NameForm
                        key={genre.name}
                        label={`Rename genre ${genre.name}`}
                        action="Rename"
                        initial={genre.name}
                        onSubmit={(name) => attempt((l) => renameGenre(l, genre.id, name))}
                      />
                      <Confirm
                        label={`Remove genre ${genre.name}`}
                        text="Remove genre"
                        onConfirm={() => onLayout((l) => removeGenre(l, genre.id))}
                      />
                    </div>
                  ) : null}
                </div>
              ))}

            <NameForm
              label={`New genre on ${userShelf.name}`}
              action="Add genre"
              onSubmit={(name) => attempt((l) => addGenre(l, userShelf.id, name))}
            />
          </section>
        ))}

      {mine && unsorted.length > 0 ? (
        <section className="bookcase" aria-label="Shelf: Unsorted">
          <h2 className="bookcase__name">Unsorted</h2>
          {row(unsorted, "Unsorted")}
        </section>
      ) : null}

      {mine && !filtered ? (
        <section className="shelves__new" aria-label="New shelf">
          <NameForm
            label="New shelf name"
            action="Add shelf"
            onSubmit={(name) => attempt((l) => addShelf(l, name))}
          />
        </section>
      ) : null}

      {picked ? (
        <div className="picked" role="group" aria-label={`Selected: ${picked.title}`}>
          <p className="picked__title">{picked.title}</p>
          <p className="picked__meta">{progress(picked.position, picked.length)}</p>
          <label className="picked__move">
            Move to
            <select
              value={layout.places[picked.id] ?? ""}
              onChange={(event) => {
                const genreId = event.target.value || null;
                onLayout((l) => placeBooks(l, [picked.id], genreId));
              }}
            >
              <option value="">Unsorted</option>
              {layout.shelves.map((s) => (
                <optgroup key={s.id} label={s.name}>
                  {s.genres.map((g) => (
                    <option key={g.id} value={g.id}>
                      {s.name} › {g.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="picked__actions">
            <button
              type="button"
              className="text-action"
              onClick={() => onOpen("own:" + picked.id)}
            >
              Open
            </button>
            <Confirm
              key={picked.id}
              label={`Remove ${picked.title}`}
              text="Remove book"
              onConfirm={() => {
                setSelected(null);
                onLayout((l) => placeBooks(l, [picked.id], null));
                void shelf.remove(picked.id);
              }}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** A removal that asks first. */
function Confirm(props: { label: string; text: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        className="text-action"
        aria-label={props.label}
        onClick={() => setAsking(true)}
      >
        {props.text}
      </button>
    );
  }
  return (
    <span className="confirm">
      <button type="button" className="text-action" onClick={props.onConfirm}>
        Yes, remove
      </button>
      <button type="button" className="text-action" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}
