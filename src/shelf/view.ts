/**
 * Ways of looking at the bookshelf (SVTOB-101). A view groups, sorts and filters what is
 * shown. It never touches the explorer's own shelves and genres, so leaving it, or undoing,
 * always brings their arrangement back.
 */
import { useCallback, useState } from "react";
import type { OwnFormat, OwnMeta } from "./types";

export const GROUPS = {
  mine: "My shelves",
  type: "File type",
  status: "Reading progress",
  author: "Author",
  source: "Where it came from",
} as const;

export const SORTS = {
  mine: "My order",
  title: "Title A to Z",
  author: "Author A to Z",
  newest: "Newest first",
  oldest: "Oldest first",
  progress: "Most read first",
  size: "Largest first",
} as const;

export const STATUSES = {
  unread: "Not started",
  reading: "Reading",
  finished: "Finished",
} as const;

export type Group = keyof typeof GROUPS;
export type Sort = keyof typeof SORTS;
export type Status = keyof typeof STATUSES;

export interface View {
  group: Group;
  sort: Sort;
  /** Show only this file type, or all of them. */
  format: OwnFormat | "all";
  status: Status | "all";
  /** Words that must appear in the title or author. */
  words: string;
}

export const ORIGINAL: View = {
  group: "mine",
  sort: "mine",
  format: "all",
  status: "all",
  words: "",
};

export const isOriginal = (view: View) =>
  (Object.keys(ORIGINAL) as (keyof View)[]).every((key) => view[key] === ORIGINAL[key]);

export const isFiltered = (view: View) =>
  view.format !== "all" || view.status !== "all" || view.words.trim() !== "";

export function statusOf(book: OwnMeta): Status {
  if (book.position <= 0) return "unread";
  return book.position >= book.length - 1 ? "finished" : "reading";
}

export function filterBooks(books: readonly OwnMeta[], view: View): OwnMeta[] {
  const words = view.words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return books.filter((book) => {
    const text = `${book.title} ${book.author}`.toLowerCase();
    return (
      (view.format === "all" || book.format === view.format) &&
      (view.status === "all" || statusOf(book) === view.status) &&
      words.every((word) => text.includes(word))
    );
  });
}

const readShare = (book: OwnMeta) =>
  book.position <= 0 ? 0 : (book.position + 1) / Math.max(1, book.length);

const byText = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Books without an author go last. */
const byAuthor = (a: OwnMeta, b: OwnMeta) =>
  Number(!a.author) - Number(!b.author) || byText(a.author, b.author);

const ORDER: Record<Exclude<Sort, "mine">, (a: OwnMeta, b: OwnMeta) => number> = {
  title: (a, b) => byText(a.title, b.title),
  author: (a, b) => byAuthor(a, b) || byText(a.title, b.title),
  newest: (a, b) => b.addedAt.localeCompare(a.addedAt),
  oldest: (a, b) => a.addedAt.localeCompare(b.addedAt),
  progress: (a, b) => readShare(b) - readShare(a) || byText(a.title, b.title),
  size: (a, b) => b.size - a.size,
};

/** A sorted copy; the list given is left as it was. */
export function sortBooks(books: readonly OwnMeta[], sort: Sort): OwnMeta[] {
  return sort === "mine" ? [...books] : [...books].sort(ORDER[sort]);
}

const TYPES: Record<OwnFormat, string> = {
  epub: "EPUB books",
  pdf: "PDF documents",
  text: "Text files",
  markdown: "Markdown files",
  html: "Web pages",
};

const LABEL: Record<Exclude<Group, "mine">, (book: OwnMeta) => string> = {
  type: (book) => TYPES[book.format],
  status: (book) => STATUSES[statusOf(book)],
  author: (book) => book.author || "Unknown author",
  source: (book) => book.source ?? "Added by you",
};

/** Automatic shelves for a grouping, in name order. */
export function autoShelves(
  books: readonly OwnMeta[],
  group: Exclude<Group, "mine">,
): { name: string; books: OwnMeta[] }[] {
  const shelves = new Map<string, OwnMeta[]>();
  for (const book of books) {
    const name = LABEL[group](book);
    shelves.set(name, [...(shelves.get(name) ?? []), book]);
  }
  return [...shelves]
    .sort(([a], [b]) => byText(a, b))
    .map(([name, inside]) => ({ name, books: inside }));
}

export interface ShelfView {
  view: View;
  change: (change: Partial<View>) => void;
  /** Steps back one change. */
  undo: () => void;
  /** Returns to the explorer's own arrangement. */
  reset: () => void;
  canUndo: boolean;
}

export function useShelfView(): ShelfView {
  const [history, setHistory] = useState<View[]>([ORIGINAL]);
  const view = history[history.length - 1]!;
  const change = useCallback((next: Partial<View>) => {
    setHistory((all) => {
      const last = all[all.length - 1]!;
      const before = all[all.length - 2];
      const updated = { ...last, ...next };
      // Typing counts as one step, however many letters it takes.
      const typing =
        "words" in next &&
        before !== undefined &&
        before.words !== last.words &&
        before.group === last.group &&
        before.sort === last.sort &&
        before.format === last.format &&
        before.status === last.status;
      return typing ? [...all.slice(0, -1), updated] : [...all.slice(-30), updated];
    });
  }, []);
  const undo = useCallback(
    () => setHistory((all) => (all.length > 1 ? all.slice(0, -1) : all)),
    [],
  );
  const reset = useCallback(() => setHistory([ORIGINAL]), []);
  return { view, change, undo, reset, canUndo: history.length > 1 };
}
