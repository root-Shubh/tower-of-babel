import { fireEvent, render, screen } from "@testing-library/react";
import { loadCorePack, subjectsOnFloor } from "../content/library";
import { buildLinkGraph } from "../links/graph";
import { BookView } from "../tower/BookView";
import { FloorPie } from "../tower/FloorPie";
import { doneSections, guidePath, loadDone, neighbours, nextGuide, saveDone } from "./path";

const pack = loadCorePack();
const path = guidePath(pack);

describe("rebuild path", () => {
  it("starts on the ground floor with Understand, then Build", () => {
    expect(path.slice(0, 2).map((b) => b.shelf)).toEqual(["Understand", "Build"]);
    expect(path[0]!.floorId).toBe("floor_01");
    expect(path[1]!.subjectId).toBe(path[0]!.subjectId);
  });

  it("continues from the first guide not done", () => {
    expect(nextGuide(path, new Set())).toBe(path[0]);
    expect(nextGuide(path, new Set([path[0]!.id]))).toBe(path[1]);
    expect(nextGuide(path, new Set(path.map((b) => b.id)))).toBeUndefined();
  });

  it("knows the guides either side", () => {
    expect(neighbours(path, path[0]!.id)).toEqual({ previous: undefined, next: path[1] });
    expect(neighbours(path, "not-on-path")).toEqual({});
  });

  it("counts a section done only when all its guides are", () => {
    const section = path[0]!.subjectId;
    expect(doneSections(path, new Set([path[0]!.id])).has(section)).toBe(false);
    expect(doneSections(path, new Set([path[0]!.id, path[1]!.id])).has(section)).toBe(true);
  });

  it("remembers what is done, and survives damaged storage", () => {
    saveDone(new Set(["b", "a"]));
    expect([...loadDone()]).toEqual(["a", "b"]);
    localStorage.setItem("tob.done.v1", "{");
    expect(loadDone().size).toBe(0);
    localStorage.clear();
  });
});

describe("path controls", () => {
  it("marks a guide done and moves to the next one", () => {
    const opened: string[] = [];
    let toggled = 0;
    render(
      <BookView
        book={path[0]!}
        graph={buildLinkGraph(pack)}
        onBack={() => {}}
        onOpen={(p) => opened.push(p)}
        progress={{ done: false, onToggle: () => toggled++, next: path[1] }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    fireEvent.click(screen.getByRole("button", { name: `Next: ${path[1]!.title}` }));
    expect(toggled).toBe(1);
    expect(opened).toEqual(["book:" + path[1]!.id]);
  });

  it("numbers the slices of a floor with many sections and ticks finished ones", () => {
    const subjects = subjectsOnFloor(pack, "floor_01");
    expect(subjects.length).toBeGreaterThan(5);
    render(
      <FloorPie subjects={subjects} onOpenSubject={() => {}} done={new Set([subjects[1]!.id])} />,
    );
    const labels = [...document.querySelectorAll(".pie__label")].map((l) => l.textContent);
    expect(labels[0]).toBe("1");
    expect(labels[1]).toBe("2 ✓");
    expect(document.querySelectorAll(".pie__slice")).toHaveLength(subjects.length);
  });
});
