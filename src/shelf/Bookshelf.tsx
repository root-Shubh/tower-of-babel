import { useRef, useState } from "react";
import { ACCEPT } from "./importFile";
import type { Shelf } from "./useShelf";

interface Props {
  shelf: Shelf;
  onOpen: (place: string) => void;
}

/** The bookshelf in the Home Base for the explorer's own ebooks and guides (SVTOB-91). */
export function Bookshelf({ shelf, onOpen }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [managing, setManaging] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <section className="card bookshelf" aria-labelledby="bookshelf-title">
      <h2 id="bookshelf-title" className="card__title">
        Your bookshelf
      </h2>
      <input
        ref={input}
        className="bookshelf__input"
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Choose books to add"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Cleared so the same file can be chosen again.
          event.target.value = "";
          if (files.length) void shelf.add(files);
        }}
      />
      <button
        type="button"
        className="primary-action"
        disabled={shelf.adding !== null}
        onClick={() => input.current?.click()}
      >
        Add books or guides
      </button>
      <p className="card__empty">EPUB, PDF, text, Markdown or HTML. Files stay on this device.</p>

      {shelf.adding ? <p role="status">Adding {shelf.adding}…</p> : null}
      {shelf.problems.length ? (
        <ul className="bookshelf__problems" role="alert">
          {shelf.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}

      {shelf.books.length === 0 ? (
        shelf.ready ? (
          <p className="card__empty">Your shelf is empty.</p>
        ) : null
      ) : (
        <>
          <ul className="bookshelf__books">
            {shelf.books.map((book) => (
              <li key={book.id}>
                <button
                  type="button"
                  className={`spine spine--${book.format}`}
                  onClick={() => onOpen("own:" + book.id)}
                >
                  <span className="spine__title">{book.title}</span>
                  <span className="spine__meta">
                    {book.format.toUpperCase()} · {progress(book.position, book.length)}
                  </span>
                </button>
                {managing ? (
                  confirming === book.id ? (
                    <span className="bookshelf__confirm">
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => void shelf.remove(book.id)}
                      >
                        Yes, remove
                      </button>
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => setConfirming(null)}
                      >
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="text-action"
                      aria-label={`Remove ${book.title}`}
                      onClick={() => setConfirming(book.id)}
                    >
                      Remove
                    </button>
                  )
                ) : null}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="text-action"
            onClick={() => {
              setManaging(!managing);
              setConfirming(null);
            }}
          >
            {managing ? "Done" : "Manage shelf"}
          </button>
        </>
      )}
    </section>
  );
}

function progress(position: number, length: number): string {
  if (position === 0) return "not started";
  return `${Math.round(((position + 1) / Math.max(1, length)) * 100)}% read`;
}
