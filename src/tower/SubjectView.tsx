import type { Book, Floor, Subject } from "../content/schema";
import { shelvesOf } from "./shelves";

interface Props {
  floor: Floor;
  subject: Subject;
  books: Book[];
  onBack: () => void;
  onOpenBook: (bookId: string) => void;
  /** Books marked done. */
  done?: ReadonlySet<string>;
  /** Links to other places, shown under the shelves (SVTOB-80). */
  children?: React.ReactNode;
}

/**
 * One subject of a floor (SVTOB-82). Its books stand on shelves; each shelf holds several
 * books, and tapping a book opens it in the reader.
 */
export function SubjectView({ floor, subject, books, onBack, onOpenBook, children, done }: Props) {
  const shelves = shelvesOf(books);
  return (
    <article className="subject" aria-labelledby="subject-title">
      <button type="button" className="text-action" onClick={onBack}>
        ← {floor.title}
      </button>
      <p className="floor__kicker">
        Floor {String(floor.number).padStart(2, "0")} · {floor.era}
      </p>
      <h1 id="subject-title" className="floor__title">
        {subject.title}
      </h1>
      <p className="floor__context">{subject.description}</p>

      {shelves.length === 0 ? (
        <p className="floor__note">No books are on these shelves yet.</p>
      ) : (
        shelves.map((shelf) => (
          <section key={shelf.name} className="shelf" aria-label={`Shelf: ${shelf.name}`}>
            <h2 className="shelf__name">{shelf.name}</h2>
            <ul className="shelf__books">
              {shelf.books.map((book) => (
                <li key={book.id}>
                  <button type="button" className="book-spine" onClick={() => onOpenBook(book.id)}>
                    <span className="book-spine__title">{book.title}</span>
                    <span className="book-spine__meta">
                      {book.readingMinutes} min · {book.difficulty}
                      {done?.has(book.id) ? " · ✓ done" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {children}
    </article>
  );
}
