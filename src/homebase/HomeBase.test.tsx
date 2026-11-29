import { fireEvent, render, screen } from "@testing-library/react";
import { loadCorePack } from "../content/library";
import type { LogEntry } from "../log/adventureLog";
import { addNote } from "../notes/notes";
import { SearchView } from "../search/SearchView";
import { buildIndex } from "../search";
import { HomeBase } from "./HomeBase";
import { booksOpened, pathByDay, recentSearches } from "./summary";

const pack = loadCorePack();
const at = "2026-11-29T10:00:00.000Z";
const log: LogEntry[] = [
  { type: "search", query: "Water", hits: 3, at: "2026-11-28T10:00:00.000Z" },
  { type: "visit", place: "floor:floor_01", label: "Primitive Survival", at },
  { type: "visit", place: "book:f01_water_foundations", label: "Water: Foundations", at },
  { type: "visit", place: "book:f01_water_foundations", label: "Water: Foundations", at },
  { type: "search", query: "water", hits: 5, at },
];

const none = () => {};

function show(props: Partial<React.ComponentProps<typeof HomeBase>> = {}) {
  render(
    <HomeBase
      pack={pack}
      explored={1}
      log={log}
      notes={[]}
      shelf={{
        books: [],
        ready: true,
        adding: null,
        problems: [],
        texts: new Map(),
        add: async () => {},
        remove: async () => {},
        setPosition: none,
        loadTexts: async () => {},
      }}
      onEnterTower={none}
      onOpen={none}
      onSearchAgain={none}
      {...props}
    />,
  );
}

describe("adventure summary", () => {
  it("lists the path newest first", () => {
    expect(pathByDay(log, 2)[0]!.visits.map((v) => v.place)).toEqual([
      "book:f01_water_foundations",
      "book:f01_water_foundations",
    ]);
  });

  it("shows each search once, keeping the latest", () => {
    expect(recentSearches(log, 5).map((s) => s.hits)).toEqual([5]);
  });

  it("counts each book once", () => {
    expect(booksOpened(log)).toBe(1);
  });
});

describe("HomeBase", () => {
  it("shows progress and the study", () => {
    show();
    expect(screen.getByRole("img", { name: /1 of 100 floors explored/ })).toBeInTheDocument();
    expect(screen.getByText("1 / 100")).toBeInTheDocument();
  });

  it("reopens a step on the path", () => {
    const opened: string[] = [];
    show({ onOpen: (p) => opened.push(p) });
    fireEvent.click(screen.getByRole("button", { name: /Primitive Survival/ }));
    expect(opened).toEqual(["floor:floor_01"]);
  });

  it("runs a past search again", () => {
    const queries: string[] = [];
    show({ onSearchAgain: (q) => queries.push(q) });
    fireEvent.click(screen.getByRole("button", { name: /water 5 found/ }));
    expect(queries).toEqual(["water"]);
  });

  it("opens the place a note was written on", () => {
    const opened: string[] = [];
    const notes = addNote([], { kind: "subject", id: "f01_water" }, "boil it", new Date(at));
    show({ notes, onOpen: (p) => opened.push(p) });
    fireEvent.click(screen.getByRole("button", { name: /boil it/ }));
    expect(opened).toEqual(["subject:f01_water"]);
  });

  it("explains an empty log", () => {
    show({ log: [], explored: 0 });
    expect(screen.getByText(/No steps yet/)).toBeInTheDocument();
  });
});

describe("returning to search", () => {
  it("shows the earlier query and its results", () => {
    render(
      <SearchView index={buildIndex(pack)} initialQuery="bronze" onSearched={none} onOpen={none} />,
    );
    expect(screen.getByLabelText(/Search floors/)).toHaveValue("bronze");
    expect(document.querySelectorAll(".search__hit").length).toBeGreaterThan(0);
  });
});
