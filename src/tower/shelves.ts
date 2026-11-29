import type { Book } from "../content/schema";

export interface Shelf {
  name: string;
  books: Book[];
}

/**
 * Groups a subject's books into shelves (SVTOB-82). Shelves keep the order they first
 * appear in the content, and the books on each shelf keep their content order too.
 */
export function shelvesOf(books: Book[]): Shelf[] {
  const shelves = new Map<string, Shelf>();
  for (const book of books) {
    const existing = shelves.get(book.shelf);
    if (existing) {
      existing.books.push(book);
    } else {
      shelves.set(book.shelf, { name: book.shelf, books: [book] });
    }
  }
  return [...shelves.values()];
}
