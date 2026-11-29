import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { BookshelfScreen } from "./BookshelfScreen";
import { addGenre, addShelf, emptyLayout, placeBooks, type ShelfLayout } from "./layout";
import type { OwnMeta } from "./types";
import type { Shelf } from "./useShelf";
import { autoShelves, filterBooks, ORIGINAL, sortBooks, statusOf, useShelfView } from "./view";

const meta = (title: string, over: Partial<OwnMeta> = {}): OwnMeta => ({
  id: title,
  title,
  author: "",
  format: "pdf",
  fileName: title,
  size: 1,
  addedAt: "2026-11-01T00:00:00.000Z",
  length: 10,
  position: 0,
  ...over,
});

const books = [
  meta("Rope 10", { author: "Zed", size: 5, position: 9 }),
  meta("Rope 2", { format: "epub", addedAt: "2026-11-30T00:00:00.000Z", position: 3 }),
  meta("Bees", { author: "Amy", source: "Internet Archive (archive.org)", size: 9 }),
];
const titles = (list: OwnMeta[]) => list.map((b) => b.title);

describe("sorting and filtering", () => {
  it("sorts by each choice without changing the list it was given", () => {
    expect(titles(sortBooks(books, "title"))).toEqual(["Bees", "Rope 2", "Rope 10"]);
    expect(titles(sortBooks(books, "author"))).toEqual(["Bees", "Rope 10", "Rope 2"]);
    expect(titles(sortBooks(books, "newest"))[0]).toBe("Rope 2");
    expect(titles(sortBooks(books, "progress"))).toEqual(["Rope 10", "Rope 2", "Bees"]);
    expect(titles(sortBooks(books, "size"))[0]).toBe("Bees");
    expect(titles(books)).toEqual(["Rope 10", "Rope 2", "Bees"]);
  });

  it("knows how far each book has been read", () => {
    expect(books.map(statusOf)).toEqual(["finished", "reading", "unread"]);
  });

  it("combines filters", () => {
    const view = { ...ORIGINAL, words: "rope", format: "pdf" as const };
    expect(titles(filterBooks(books, view))).toEqual(["Rope 10"]);
    expect(filterBooks(books, { ...view, status: "unread" })).toEqual([]);
    expect(titles(filterBooks(books, { ...ORIGINAL, words: "amy" }))).toEqual(["Bees"]);
  });

  it("makes shelves automatically", () => {
    expect(autoShelves(books, "source").map((s) => s.name)).toEqual([
      "Added by you",
      "Internet Archive (archive.org)",
    ]);
    expect(autoShelves(books, "type").map((s) => s.books.length)).toEqual([1, 2]);
  });
});

describe("the sorted bookshelf", () => {
  let saved: ShelfLayout;
  let changes = 0;

  function Harness() {
    const [layout] = useState(() => {
      let start = addShelf(emptyLayout(), "Workshop");
      start = addGenre(start, start.shelves[0]!.id, "Cordage");
      saved = placeBooks(start, ["Rope 10", "Rope 2"], start.shelves[0]!.genres[0]!.id);
      return saved;
    });
    const view = useShelfView();
    const shelf: Shelf = {
      books,
      ready: true,
      adding: null,
      problems: [],
      texts: new Map(),
      add: async () => [],
      remove: async () => {},
      setPosition: () => {},
      loadTexts: async () => {},
    };
    return (
      <BookshelfScreen
        shelf={shelf}
        layout={layout}
        shelfView={view}
        onLayout={() => changes++}
        onOpen={() => {}}
        onBack={() => {}}
      />
    );
  }

  const pick = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const row = (name: string) =>
    within(screen.getByRole("list", { name: `Books in ${name}` }))
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label")!.split(",")[0]);

  it("shows automatic shelves and returns to the explorer's own, untouched", () => {
    changes = 0;
    render(<Harness />);
    pick("Arrange by", "type");
    expect(row("PDF documents")).toEqual(["Rope 10", "Bees"]);
    expect(screen.queryByRole("list", { name: "Books in Cordage" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Arrange shelves" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to my shelves" }));
    expect(row("Cordage")).toEqual(["Rope 10", "Rope 2"]);
    expect(row("Unsorted")).toEqual(["Bees"]);
    expect(changes).toBe(0);
  });

  it("sorts inside the explorer's genres, and undoes one step at a time", () => {
    render(<Harness />);
    pick("Sort by", "title");
    expect(row("Cordage")).toEqual(["Rope 2", "Rope 10"]);
    pick("File type", "epub");
    expect(row("Cordage")).toEqual(["Rope 2"]);
    expect(screen.queryByRole("list", { name: "Books in Unsorted" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(row("Cordage")).toEqual(["Rope 2", "Rope 10"]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(row("Cordage")).toEqual(["Rope 10", "Rope 2"]);
  });

  it("treats typing as one step, and says when nothing matches", () => {
    render(<Harness />);
    for (const words of ["z", "zz", "zzz"]) pick("Title or author", words);
    expect(screen.getByText("No books match these filters.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(row("Cordage")).toHaveLength(2);
  });
});
