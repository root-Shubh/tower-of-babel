/** Places in the explorer's books: bookmarks, and where they stopped reading (SVTOB-102). */
export interface Bookmark {
  /** Chapter or page, from 0. */
  position: number;
  /** How far down that chapter or page, from 0 to 1. */
  offset: number;
  label: string;
}

const MARKS = "tob.bookmarks.v1";
const STOPS = "tob.readerStops.v1";

function read<T>(key: string): Record<string, T> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function write(key: string, bookId: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ...read(key), [bookId]: value }));
  } catch {
    // Kept until the app closes.
  }
}

export function loadBookmarks(bookId: string): Bookmark[] {
  const list = read<unknown>(MARKS)[bookId];
  return Array.isArray(list)
    ? list.filter(
        (m): m is Bookmark => typeof m?.position === "number" && typeof m?.label === "string",
      )
    : [];
}

export function saveBookmarks(bookId: string, marks: Bookmark[]): void {
  write(MARKS, bookId, marks);
}

/** Adds the bookmark, or removes the one already on that chapter or page near that spot. */
export function toggleBookmark(marks: readonly Bookmark[], mark: Bookmark): Bookmark[] {
  const rest = marks.filter((m) => !sameSpot(m, mark));
  if (rest.length < marks.length) return rest;
  return [...rest, mark].sort((a, b) => a.position - b.position || a.offset - b.offset);
}

export const sameSpot = (a: Bookmark, b: Pick<Bookmark, "position" | "offset">) =>
  a.position === b.position && Math.abs(a.offset - b.offset) < 0.03;

export function loadStop(bookId: string): number {
  const offset = Number(read<number>(STOPS)[bookId]);
  return offset > 0 && offset <= 1 ? offset : 0;
}

export function saveStop(bookId: string, offset: number): void {
  write(STOPS, bookId, Math.round(offset * 1000) / 1000);
}
