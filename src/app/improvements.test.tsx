import { fireEvent, render, screen, within } from "@testing-library/react";
import { floorsInOrder, loadCorePack } from "../content/library";
import { URGENT } from "../homebase/UrgentHelp";
import { loadSaved, toggleSaved } from "../progress/saved";
import { loadTextSize, SIZES } from "../reader/textSize";
import { eraRuns } from "../tower/EraJump";
import { App } from "./App";

const pack = loadCorePack();

beforeEach(() => localStorage.clear());

const openUrgent = () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: URGENT[0]!.trouble }));
};

describe("urgent help", () => {
  it("points only at guides the library holds", () => {
    const ids = new Set(pack.books.map((b) => b.id));
    expect(URGENT.filter((item) => !ids.has(item.book))).toEqual([]);
  });

  it("opens the guide for the trouble", () => {
    openUrgent();
    const book = pack.books.find((b) => b.id === URGENT[0]!.book)!;
    expect(screen.getByRole("heading", { level: 1, name: book.title })).toBeInTheDocument();
  });
});

describe("saved guides", () => {
  it("adds newest first and removes on a second tap", () => {
    expect(toggleSaved(toggleSaved([], "a"), "b")).toEqual(["b", "a"]);
    expect(toggleSaved(["b", "a"], "b")).toEqual(["a"]);
  });

  it("survives damaged storage", () => {
    localStorage.setItem("tob.saved.v1", "{oops");
    expect(loadSaved()).toEqual([]);
  });

  it("lists a saved guide on the Home Base until removed", () => {
    openUrgent();
    fireEvent.click(screen.getByRole("button", { name: "☆ Save for later" }));
    expect(loadSaved()).toEqual([URGENT[0]!.book]);
    fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Home Base" }));
    const remove = screen.queryByRole("button", { name: /from saved$/ });
    expect(remove).toBeInTheDocument();
    fireEvent.click(remove!);
    expect(screen.queryByRole("heading", { name: "Saved for later" })).not.toBeInTheDocument();
  });
});

describe("reading text size", () => {
  it("grows, stops at the largest size and is remembered", () => {
    openUrgent();
    const larger = screen.getByRole("button", { name: "Larger text" });
    for (let i = 0; i < SIZES; i++) fireEvent.click(larger);
    expect(larger).toBeDisabled();
    expect(loadTextSize()).toBe(SIZES - 1);
    expect(screen.getByRole("article")).toHaveClass(`reading--size${SIZES - 1}`);
  });

  it("ignores a stored size that makes no sense", () => {
    localStorage.setItem("tob.textSize.v1", "99");
    expect(loadTextSize()).toBe(1);
  });
});

describe("era jumps", () => {
  const floors = floorsInOrder(pack);

  it("covers every floor once, in order", () => {
    const runs = eraRuns(floors);
    expect(runs[0]!.from.number).toBe(1);
    expect(runs[runs.length - 1]!.to).toBe(floors.length);
    runs.slice(1).forEach((run, i) => expect(run.from.number).toBe(runs[i]!.to + 1));
  });

  it("scrolls to the chosen era's first floor", () => {
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function () {
      seen.push(this.id);
    };
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Enter the Tower" }));
    const target = eraRuns(floors)[3]!.from.id;
    fireEvent.change(screen.getByLabelText("Jump to"), { target: { value: target } });
    expect(seen).toEqual(["storey-" + target]);
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
});

// Regression for SVTOB-96: search and the era jump floated over the Tower and clashed.
describe("the top bar", () => {
  it("holds search on every screen, and the era jump on the Tower", () => {
    render(<App />);
    const bar = () => screen.getByRole("navigation", { name: "Top bar" });
    expect(within(bar()).getByRole("button", { name: "Search the library" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Jump to")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enter the Tower" }));
    expect(within(bar()).getByLabelText("Jump to")).toBeInTheDocument();
    expect(within(bar()).getByRole("button", { name: "Search" })).toBeInTheDocument();
  });
});
