/**
 * How the explorer arranges their bookshelf (SVTOB-93): shelves they name, any number of
 * genres on each shelf, and which genre each book stands in. A book with no place is
 * "unsorted". Kept apart from the books themselves, and changed only through these pure
 * functions.
 */
export interface Genre {
  id: string;
  name: string;
}

export interface UserShelf {
  id: string;
  name: string;
  genres: Genre[];
}

export interface ShelfLayout {
  shelves: UserShelf[];
  /** Genre id of each placed book, by book id. */
  places: Record<string, string>;
}

export const MAX_NAME = 40;
const KEY = "tob.shelves.v1";

export const emptyLayout = (): ShelfLayout => ({ shelves: [], places: {} });

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function tidy(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME);
}

function taken(names: { id: string; name: string }[], name: string, except?: string): boolean {
  const wanted = name.toLowerCase();
  return names.some((n) => n.id !== except && n.name.toLowerCase() === wanted);
}

/** Every function returns the same layout when the change is not allowed. */
export function addShelf(layout: ShelfLayout, name: string): ShelfLayout {
  const clean = tidy(name);
  if (!clean || taken(layout.shelves, clean)) return layout;
  const shelf = { id: newId("shelf"), name: clean, genres: [] };
  return { ...layout, shelves: [...layout.shelves, shelf] };
}

export function renameShelf(layout: ShelfLayout, shelfId: string, name: string): ShelfLayout {
  const clean = tidy(name);
  if (!clean || taken(layout.shelves, clean, shelfId)) return layout;
  return {
    ...layout,
    shelves: layout.shelves.map((s) => (s.id === shelfId ? { ...s, name: clean } : s)),
  };
}

/** The shelf's books become unsorted. No book is deleted. */
export function removeShelf(layout: ShelfLayout, shelfId: string): ShelfLayout {
  const gone = layout.shelves.find((s) => s.id === shelfId);
  if (!gone) return layout;
  return {
    shelves: layout.shelves.filter((s) => s !== gone),
    places: without(layout.places, new Set(gone.genres.map((g) => g.id))),
  };
}

export function addGenre(layout: ShelfLayout, shelfId: string, name: string): ShelfLayout {
  const clean = tidy(name);
  const shelf = layout.shelves.find((s) => s.id === shelfId);
  if (!shelf || !clean || taken(shelf.genres, clean)) return layout;
  return withGenres(layout, shelfId, [...shelf.genres, { id: newId("genre"), name: clean }]);
}

export function renameGenre(layout: ShelfLayout, genreId: string, name: string): ShelfLayout {
  const clean = tidy(name);
  const shelf = layout.shelves.find((s) => s.genres.some((g) => g.id === genreId));
  if (!shelf || !clean || taken(shelf.genres, clean, genreId)) return layout;
  return withGenres(
    layout,
    shelf.id,
    shelf.genres.map((g) => (g.id === genreId ? { ...g, name: clean } : g)),
  );
}

export function removeGenre(layout: ShelfLayout, genreId: string): ShelfLayout {
  const shelf = layout.shelves.find((s) => s.genres.some((g) => g.id === genreId));
  if (!shelf) return layout;
  const next = withGenres(
    layout,
    shelf.id,
    shelf.genres.filter((g) => g.id !== genreId),
  );
  return { ...next, places: without(next.places, new Set([genreId])) };
}

/** Stands books in a genre, or makes them unsorted when the genre is null or unknown. */
export function placeBooks(
  layout: ShelfLayout,
  bookIds: readonly string[],
  genreId: string | null,
): ShelfLayout {
  if (bookIds.length === 0) return layout;
  const places = { ...layout.places };
  const known = layout.shelves.some((s) => s.genres.some((g) => g.id === genreId));
  for (const id of bookIds) {
    if (genreId && known) places[id] = genreId;
    else delete places[id];
  }
  return { ...layout, places };
}

/** Books standing in a genre, or the unsorted books when the genre is null. */
export function booksIn<T extends { id: string }>(
  layout: ShelfLayout,
  books: readonly T[],
  genreId: string | null,
): T[] {
  const known = new Set(layout.shelves.flatMap((s) => s.genres.map((g) => g.id)));
  return books.filter((book) => {
    const place = layout.places[book.id];
    const here = place && known.has(place) ? place : null;
    return here === genreId;
  });
}

function withGenres(layout: ShelfLayout, shelfId: string, genres: Genre[]): ShelfLayout {
  return {
    ...layout,
    shelves: layout.shelves.map((s) => (s.id === shelfId ? { ...s, genres } : s)),
  };
}

function without(places: Record<string, string>, genres: Set<string>): Record<string, string> {
  return Object.fromEntries(Object.entries(places).filter(([, genre]) => !genres.has(genre)));
}

const isNamed = (v: unknown): v is { id: string; name: string } =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as Genre).id === "string" &&
  typeof (v as Genre).name === "string";

export function loadLayout(): ShelfLayout {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as ShelfLayout | null;
    if (!stored || !Array.isArray(stored.shelves)) return emptyLayout();
    const shelves = stored.shelves
      .filter((s) => isNamed(s) && Array.isArray(s.genres))
      .map((s) => ({ id: s.id, name: s.name, genres: s.genres.filter(isNamed) }));
    const places = Object.fromEntries(
      Object.entries(stored.places ?? {}).filter(([, genre]) => typeof genre === "string"),
    );
    return { shelves, places };
  } catch {
    return emptyLayout();
  }
}

export function saveLayout(layout: ShelfLayout): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(layout));
  } catch {
    // Storage is full or blocked: the arrangement lasts until the app closes.
  }
}
