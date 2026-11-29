import "fake-indexeddb/auto";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { importFile } from "../shelf/importFile";
import { OwnReader } from "../shelf/OwnReader";
import { addBook } from "../shelf/store";
import type { OwnMeta } from "../shelf/types";
import { addHighlight, loadHighlights, marked } from "./highlights";
import { loadSettings } from "./settings";
import { Zoomable } from "./ZoomView";

let meta: OwnMeta;

beforeAll(async () => {
  const bytes = new TextEncoder().encode("Dig the well deep and line it with stone.");
  const book = await importFile({
    name: "well.txt",
    size: bytes.length,
    arrayBuffer: () => Promise.resolve(bytes.slice().buffer as ArrayBuffer),
  });
  await addBook(book);
  meta = book.meta;
});

beforeEach(() => localStorage.clear());

const open = async () => {
  render(<OwnReader book={meta} onBack={() => {}} onPosition={() => {}} />);
  await screen.findByText(/Dig the well/);
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("zoom", () => {
  it("opens a picture full screen and steps in and out", () => {
    render(
      <Zoomable label="a well">
        <span>drawing</span>
      </Zoomable>,
    );
    press("Enlarge a well");
    const dialog = screen.getByRole("dialog", { name: "a well" });
    expect(within(dialog).getByText("100%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
    for (let i = 0; i < 6; i++) press("Zoom in");
    expect(within(dialog).getByText("400%")).toBeInTheDocument();
    press("Zoom out");
    expect(within(dialog).getByText("300%")).toBeInTheDocument();
    press("Close");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("changes the size of the words from the bar and with two fingers", async () => {
    await open();
    press("Zoom in");
    expect(loadSettings().size).toBe(3);
    const page = screen.getByTestId("page");
    const fingers = (apart: number) => [
      { clientX: 0, clientY: 0 },
      { clientX: apart, clientY: 0 },
    ];
    fireEvent.touchStart(page, { touches: fingers(100) });
    fireEvent.touchMove(page, { touches: fingers(60) });
    expect(loadSettings().size).toBe(2);
  });
});

describe("highlights", () => {
  it("marks stretches of a paragraph and joins overlaps", () => {
    expect(marked("abcdefg", ["bcd", "cde", "zz"])).toEqual([
      { text: "a", mark: false },
      { text: "bcde", mark: true },
      { text: "fg", mark: false },
    ]);
  });

  it("keeps each highlight once, and ignores empty ones", () => {
    const h = { position: 0, block: 0, text: " well " };
    const list = addHighlight(addHighlight([], h), h);
    expect(list).toEqual([{ position: 0, block: 0, text: "well" }]);
    expect(addHighlight(list, { ...h, text: "  " })).toHaveLength(1);
  });

  it("highlights selected words, lists them and removes them", async () => {
    await open();
    const paragraph = screen.getByText(/Dig the well/);
    const selection = vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "well deep",
      anchorNode: paragraph.firstChild,
      removeAllRanges: () => {},
    } as unknown as Selection);
    act(() => {
      document.dispatchEvent(new Event("selectionchange"));
    });
    press("Highlight");
    selection.mockRestore();
    expect(loadHighlights(meta.id)).toHaveLength(1);
    expect(screen.getByText("well deep").tagName).toBe("MARK");
    press("Highlights");
    press("Remove highlight well deep");
    expect(loadHighlights(meta.id)).toEqual([]);
  });
});

describe("reading comfort", () => {
  it("sets margins, edges and shading, and says how long is left", async () => {
    await open();
    expect(screen.getByText("1 min left in chapter")).toBeInTheDocument();
    press("Appearance");
    press("Wide");
    press("Justified");
    press("Medium");
    expect(screen.getByRole("article")).toHaveClass("reader--margin-wide", "reader--justify");
    expect(loadSettings()).toMatchObject({ margin: "wide", align: "justify", dim: "2" });
  });

  it("steps automatic scrolling through its speeds and off", async () => {
    await open();
    press("▶ Auto scroll");
    press("❚❚ Slow");
    press("❚❚ Medium");
    press("❚❚ Fast");
    expect(screen.getByRole("button", { name: "▶ Auto scroll" })).toBeInTheDocument();
  });
});
