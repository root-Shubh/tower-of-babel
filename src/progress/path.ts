import type { Book, ContentPack } from "../content/schema";

/**
 * The rebuild path (SVTOB-89): every section's "Understand" guide and then its "Build" guide,
 * floor by floor from the ground up. Other books are extra reading and are not on the path.
 */
export const PATH_SHELVES = ["Understand", "Build"];

export function guidePath(pack: ContentPack): Book[] {
  const floor = new Map(pack.floors.map((f) => [f.id, f.number]));
  const order = new Map(pack.subjects.map((s, i) => [s.id, i]));
  return pack.books
    .filter((b) => PATH_SHELVES.includes(b.shelf))
    .sort(
      (a, b) =>
        floor.get(a.floorId)! - floor.get(b.floorId)! ||
        order.get(a.subjectId)! - order.get(b.subjectId)! ||
        PATH_SHELVES.indexOf(a.shelf) - PATH_SHELVES.indexOf(b.shelf),
    );
}

/** The first guide on the path not yet marked done. */
export function nextGuide(path: Book[], done: ReadonlySet<string>): Book | undefined {
  return path.find((b) => !done.has(b.id));
}

/** The guides before and after one on the path. Books off the path have neither. */
export function neighbours(path: Book[], bookId: string): { previous?: Book; next?: Book } {
  const at = path.findIndex((b) => b.id === bookId);
  return at < 0 ? {} : { previous: path[at - 1], next: path[at + 1] };
}

/** Sections whose path guides are all done. */
export function doneSections(path: Book[], done: ReadonlySet<string>): Set<string> {
  const open = new Set(path.filter((b) => !done.has(b.id)).map((b) => b.subjectId));
  return new Set(path.map((b) => b.subjectId).filter((id) => !open.has(id)));
}

const KEY = "tob.done.v1";

export function loadDone(storage: Storage | undefined = safeStorage()): Set<string> {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveDone(
  done: ReadonlySet<string>,
  storage: Storage | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(KEY, JSON.stringify([...done].sort()));
  } catch {
    // Kept in memory for this session.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
