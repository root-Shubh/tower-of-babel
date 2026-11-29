import { Spine } from "./Spine";
import type { OwnMeta } from "./types";

const PREVIEW = 8;

interface Props {
  books: OwnMeta[];
  onOpen: (place: string) => void;
  onOpenShelf: () => void;
}

/** The Home Base's way to the bookshelf, with the newest books on show (SVTOB-93). */
export function BookshelfCard({ books, onOpen, onOpenShelf }: Props) {
  return (
    <section className="card" aria-labelledby="bookshelf-title">
      <h2 id="bookshelf-title" className="card__title">
        Your bookshelf
      </h2>
      {books.length === 0 ? (
        <p className="card__empty">Add your own ebooks and guides.</p>
      ) : (
        <ul className="plank plank--preview" aria-label="Newest books">
          {books.slice(0, PREVIEW).map((book) => (
            <li key={book.id} className="plank__slot">
              <Spine book={book} onPress={() => onOpen("own:" + book.id)} />
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="primary-action shelves__open" onClick={onOpenShelf}>
        Open your bookshelf
      </button>
    </section>
  );
}
