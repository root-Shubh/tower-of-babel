import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { App } from "../app/App";
import { BookshelfScreen } from "./BookshelfScreen";
import {
  addGenre,
  addShelf,
  booksIn,
  emptyLayout,
  loadLayout,
  placeBooks,
  removeGenre,
  removeShelf,
  renameGenre,
  renameShelf,
  saveLayout,
  type ShelfLayout,
} from "./layout";
import { Spine } from "./Spine";
import type { OwnMeta } from "./types";
import type { Shelf } from "./useShelf";

const meta = (id: string, over: Partial<OwnMeta> = {}): OwnMeta => ({
  id,
  title: id,
  author: "",
  format: "pdf",
  fileName: id + ".pdf",
  size: 1,
  addedAt: "2026-11-29T00:00:00.000Z",
  length: 10,
  position: 0,
  ...over,
});

const seeds = meta("own_1", { title: "Seeds", position: 4 });

function arranged() {
  let layout = addShelf(emptyLayout(), "Workshop");
  const shelfId = layout.shelves[0]!.id;
  layout = addGenre(addGenre(layout, shelfId, "Wood"), shelfId, "Metal");
  const [wood, metal] = layout.shelves[0]!.genres.map((g) => g.id) as [string, string];
  return { layout, shelfId, wood, metal };
}

describe("arranging shelves", () => {
  it("keeps many genres on one shelf", () => {
    expect(arranged().layout.shelves[0]!.genres.map((g) => g.name)).toEqual(["Wood", "Metal"]);
  });

  it("refuses empty and repeated names", () => {
    const { layout, shelfId, wood } = arranged();
    expect(addShelf(layout, "  ")).toBe(layout);
    expect(addShelf(layout, "workshop")).toBe(layout);
    expect(addGenre(layout, shelfId, "WOOD")).toBe(layout);
    expect(renameGenre(layout, wood, "Metal")).toBe(layout);
  });

  it("renames shelves and genres", () => {
    const { layout, shelfId, wood } = arranged();
    const next = renameGenre(renameShelf(layout, shelfId, "Shed"), wood, "Timber");
    expect(next.shelves[0]).toMatchObject({ name: "Shed" });
    expect(next.shelves[0]!.genres[0]!.name).toBe("Timber");
  });

  it("moves books between genres and back to unsorted", () => {
    const { layout, wood, metal } = arranged();
    const books = [seeds, meta("own_2")];
    let next = placeBooks(layout, ["own_1"], wood);
    expect(booksIn(next, books, wood)).toEqual([seeds]);
    expect(booksIn(next, books, null).map((b) => b.id)).toEqual(["own_2"]);
    next = placeBooks(next, ["own_1"], metal);
    expect(booksIn(next, books, wood)).toEqual([]);
    expect(booksIn(placeBooks(next, ["own_1"], null), books, null)).toHaveLength(2);
  });

  it("keeps the books when a genre or a shelf is removed", () => {
    const { layout, shelfId, wood } = arranged();
    const placed = placeBooks(layout, ["own_1"], wood);
    expect(booksIn(removeGenre(placed, wood), [seeds], null)).toEqual([seeds]);
    const emptied = removeShelf(placed, shelfId);
    expect(emptied.shelves).toEqual([]);
    expect(booksIn(emptied, [seeds], null)).toEqual([seeds]);
  });

  it("remembers the arrangement, and survives damaged storage", () => {
    const { layout } = arranged();
    saveLayout(layout);
    expect(loadLayout()).toEqual(layout);
    localStorage.setItem("tob.shelves.v1", "{oops");
    expect(loadLayout()).toEqual(emptyLayout());
    localStorage.removeItem("tob.shelves.v1");
  });
});

describe("book spines", () => {
  it("stands every file type on the shelf as a labelled spine", () => {
    for (const format of ["epub", "pdf", "text", "markdown", "html"] as const) {
      const { container, unmount } = render(
        <Spine book={meta("b", { format })} onPress={() => {}} />,
      );
      expect(container.querySelector(`.spine.spine--${format} .spine__title`)).not.toBeNull();
      unmount();
    }
  });

  it("marks a started book with a ribbon", () => {
    const { container } = render(<Spine book={seeds} onPress={() => {}} />);
    expect(container.querySelector(".spine__ribbon")).not.toBeNull();
  });
});

describe("the bookshelf screen", () => {
  const removed: string[] = [];
  const opened: string[] = [];

  function Harness(props: { start?: ShelfLayout; shelf?: Partial<Shelf> }) {
    const [layout, setLayout] = useState(props.start ?? emptyLayout());
    const shelf: Shelf = {
      books: [seeds],
      ready: true,
      adding: null,
      problems: [],
      texts: new Map(),
      add: () => Promise.resolve([]),
      remove: (id) => {
        removed.push(id);
        return Promise.resolve();
      },
      setPosition: () => {},
      loadTexts: () => Promise.resolve(),
      ...props.shelf,
    };
    return (
      <BookshelfScreen
        shelf={shelf}
        layout={layout}
        onLayout={(change) => setLayout(change)}
        onOpen={(place) => opened.push(place)}
        onBack={() => {}}
      />
    );
  }

  const type = (label: string, value: string, button: string) => {
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value } });
    fireEvent.click(within(input.closest("form")!).getByRole("button", { name: button }));
  };

  beforeEach(() => {
    removed.length = 0;
    opened.length = 0;
  });

  it("opens a book from its spine", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /Seeds.*50% read/ }));
    expect(opened).toEqual(["own:own_1"]);
  });

  it("adds a shelf and several genres, then moves a book there", () => {
    render(<Harness />);
    type("New shelf name", "Farm", "Add shelf");
    type("New genre on Farm", "Soil", "Add genre");
    type("New genre on Farm", "Crops", "Add genre");
    fireEvent.click(screen.getByRole("button", { name: "Arrange shelves" }));
    fireEvent.click(screen.getByRole("button", { name: /Seeds/ }));
    expect(opened).toEqual([]);
    const crops = screen.getByRole("option", { name: "Farm › Crops" }) as HTMLOptionElement;
    fireEvent.change(screen.getByLabelText("Move to"), { target: { value: crops.value } });
    const row = screen.getByRole("list", { name: "Books in Crops" });
    expect(within(row).getByRole("button", { name: /Seeds/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Shelf: Unsorted" })).not.toBeInTheDocument();
  });

  it("says when a name is already used", () => {
    render(<Harness start={arranged().layout} />);
    type("New genre on Workshop", "wood", "Add genre");
    expect(screen.getByRole("alert")).toHaveTextContent("already used");
  });

  it("puts files added from a genre into that genre", async () => {
    render(<Harness start={arranged().layout} shelf={{ add: () => Promise.resolve(["own_1"]) }} />);
    fireEvent.click(screen.getByRole("button", { name: "Add books to Metal" }));
    fireEvent.change(screen.getByLabelText("Choose books to add"), {
      target: { files: [new File(["x"], "a.txt")] },
    });
    const row = screen.getByRole("list", { name: "Books in Metal" });
    await waitFor(() =>
      expect(within(row).getByRole("button", { name: /Seeds/ })).toBeInTheDocument(),
    );
  });

  it("asks before removing a book", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Arrange shelves" }));
    fireEvent.click(screen.getByRole("button", { name: /Seeds/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Seeds" }));
    expect(removed).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect(removed).toEqual(["own_1"]);
  });

  it("shows why a file was refused", () => {
    render(<Harness shelf={{ problems: ["a.docx: no"] }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("a.docx: no");
  });

  it("is its own screen, reached from the Home Base and left with Back", () => {
    render(<App />);
    expect(screen.queryByRole("button", { name: "Add books or guides" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open your bookshelf" }));
    expect(screen.getByRole("heading", { level: 1, name: "Your bookshelf" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByRole("heading", { level: 1, name: "Home Base" })).toBeInTheDocument();
  });
});
