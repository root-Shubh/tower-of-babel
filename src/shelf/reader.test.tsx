import "fake-indexeddb/auto";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { findInBook, MOST } from "../reader/find";
import { loadBookmarks, loadStop, saveStop, toggleBookmark } from "../reader/marks";
import { loadSettings, saveSettings } from "../reader/settings";
import { importFile, type Imported } from "./importFile";
import { OwnReader } from "./OwnReader";
import { addBook } from "./store";
import type { OwnMeta } from "./types";

// A heading starts a new chapter only after a few blocks, so each section is padded.
const section = (title: string, line: string) =>
  [`# ${title}`, line, "First.", "Second.", "Third."].join(String.fromCharCode(10, 10));
const text = [
  section("One", "Dig the well deep."),
  section("Two", "Line it with stone."),
  section("Three", "Cover it."),
].join(String.fromCharCode(10, 10));
let book: Imported;

beforeAll(async () => {
  const bytes = new TextEncoder().encode(text);
  book = await importFile({
    name: "wells.md",
    size: bytes.length,
    arrayBuffer: () => Promise.resolve(bytes.slice().buffer as ArrayBuffer),
  });
  await addBook(book);
});

beforeEach(() => localStorage.clear());

function Reader({ start = 0 }: { start?: number }) {
  const [meta, setMeta] = useState<OwnMeta>({ ...book.meta, position: start });
  return (
    <OwnReader
      book={meta}
      onBack={() => {}}
      onPosition={(position) => setMeta({ ...meta, position })}
      notes={<p>My note</p>}
    />
  );
}

const open = async (start = 0) => {
  render(<Reader start={start} />);
  await screen.findByText(/Dig the well|Line it|Cover it/);
};
const tool = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const where = () => screen.getByText(/Chapter \d of \d/).textContent;

describe("reading a book", () => {
  it("turns chapters with the buttons and says how far you are", async () => {
    await open();
    expect(where()).toBe(`Chapter 1 of ${book.meta.length} · 0%`);
    tool("Next");
    expect(screen.getByText("Line it with stone.")).toBeInTheDocument();
    tool("Previous");
    expect(screen.getByText("Dig the well deep.")).toBeInTheDocument();
  });

  it("turns pages from the sides, and hides the controls from the middle", async () => {
    await open();
    const page = screen.getByTestId("page");
    page.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    fireEvent.click(page, { clientX: 90 });
    expect(screen.getByText("Line it with stone.")).toBeInTheDocument();
    fireEvent.click(page, { clientX: 5 });
    expect(screen.getByText("Dig the well deep.")).toBeInTheDocument();
    fireEvent.click(page, { clientX: 50 });
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
    fireEvent.click(page, { clientX: 50 });
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
  });

  it("turns on a sideways swipe but not on an up-and-down one", async () => {
    await open();
    const page = screen.getByTestId("page");
    const swipe = (dx: number, dy: number) => {
      fireEvent.touchStart(page, { touches: [{ clientX: 200, clientY: 200 }] });
      fireEvent.touchEnd(page, { changedTouches: [{ clientX: 200 + dx, clientY: 200 + dy }] });
    };
    swipe(-30, -300);
    expect(screen.getByText("Dig the well deep.")).toBeInTheDocument();
    swipe(-120, 10);
    expect(screen.getByText("Line it with stone.")).toBeInTheDocument();
    swipe(120, 0);
    expect(screen.getByText("Dig the well deep.")).toBeInTheDocument();
  });

  it("jumps with the slider when it is let go", async () => {
    await open();
    const slider = screen.getByLabelText("Move through the book");
    fireEvent.change(slider, { target: { value: "999" } });
    expect(where()).toContain(`Chapter ${book.meta.length} of`);
    expect(screen.getByText("Dig the well deep.")).toBeInTheDocument();
    fireEvent.pointerUp(slider);
    expect(screen.getByText("Cover it.")).toBeInTheDocument();
  });

  it("lists the contents and searches inside the book", async () => {
    await open();
    tool("Contents");
    fireEvent.click(
      within(screen.getByRole("region", { name: "Contents" })).getByRole("button", {
        name: "Two",
      }),
    );
    expect(screen.getByText("Line it with stone.")).toBeInTheDocument();
    tool("Search");
    fireEvent.change(screen.getByLabelText("Search in this book"), { target: { value: "cover" } });
    fireEvent.click(screen.getByRole("button", { name: /Cover it\.\s*chapter/ }));
    expect(screen.getByText("Cover it.")).toBeInTheDocument();
  });

  it("keeps bookmarks and goes back to them", async () => {
    await open();
    tool("Bookmark this place");
    expect(loadBookmarks(book.meta.id)).toHaveLength(1);
    tool("Next");
    tool("Bookmarks");
    fireEvent.click(screen.getByRole("button", { name: "One · 0%" }));
    expect(screen.getByText("Dig the well deep.")).toBeInTheDocument();
    tool("Remove this bookmark");
    expect(loadBookmarks(book.meta.id)).toEqual([]);
  });

  it("changes colours and lettering, and remembers them", async () => {
    await open();
    tool("Appearance");
    tool("Sepia");
    tool("Plain");
    tool("Larger text");
    expect(screen.getByRole("article")).toHaveClass(
      "reader--sepia",
      "reader--sans",
      "reader--size3",
    );
    expect(loadSettings()).toMatchObject({ theme: "sepia", font: "sans", size: 3 });
  });

  it("shows the notes for the book", async () => {
    await open();
    tool("Notes");
    expect(screen.getByText("My note")).toBeInTheDocument();
  });
});

describe("reading helpers", () => {
  it("finds words with their surroundings, and no more than a hundred", () => {
    const content = { chapters: [], images: {}, pageText: Array(150).fill("a stone wall") };
    expect(findInBook(content, true, "STONE")).toHaveLength(MOST);
    expect(findInBook(content, true, "s")).toEqual([]);
  });

  it("removes a bookmark tapped again nearby", () => {
    const mark = { position: 1, offset: 0.5, label: "x" };
    expect(toggleBookmark([mark], { ...mark, offset: 0.51 })).toEqual([]);
    expect(toggleBookmark([mark], { ...mark, offset: 0.9 })).toHaveLength(2);
  });

  it("remembers where reading stopped, and ignores nonsense", () => {
    saveStop("b", 0.42);
    expect(loadStop("b")).toBe(0.42);
    localStorage.setItem("tob.readerStops.v1", "{oops");
    expect(loadStop("b")).toBe(0);
    saveSettings({ theme: "pink" as never, font: "serif", spacing: "normal", size: 99 });
    expect(loadSettings()).toMatchObject({ theme: "light", size: 2 });
  });
});
