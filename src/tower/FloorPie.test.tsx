import { fireEvent, render, screen, within } from "@testing-library/react";
import { loadCorePack, subjectsOnFloor } from "../content/library";
import { FloorPie, SLOTS, slotOf, splitLabel } from "./FloorPie";

const pack = loadCorePack();
const floor1Subjects = subjectsOnFloor(pack, "floor_01");

describe("FloorPie", () => {
  it("draws one slice per subject and lists each subject as a button", () => {
    render(<FloorPie subjects={floor1Subjects} onOpenSubject={() => {}} />);
    const legend = screen.getByRole("list", { name: "Subjects, in pie order" });
    expect(within(legend).getAllByRole("button")).toHaveLength(floor1Subjects.length);
    const slices = screen
      .getAllByRole("button")
      .filter((el) => el.classList.contains("pie__slice"));
    expect(slices).toHaveLength(floor1Subjects.length);
  });

  it("opens the subject a slice or legend item stands for", () => {
    const opened: string[] = [];
    render(<FloorPie subjects={floor1Subjects} onOpenSubject={(id) => opened.push(id)} />);
    fireEvent.click(screen.getByRole("button", { name: "Shelter" }));
    expect(opened).toEqual(["f01_shelter"]);
  });

  it("opens a slice from the keyboard", () => {
    const opened: string[] = [];
    render(<FloorPie subjects={floor1Subjects} onOpenSubject={(id) => opened.push(id)} />);
    const slice = document.querySelector('[data-subject="f01_water"]') as HTMLElement;
    fireEvent.keyDown(slice, { key: "Enter" });
    expect(opened).toEqual(["f01_water"]);
  });

  it("gives a single-subject floor a full circle", () => {
    render(<FloorPie subjects={[floor1Subjects[0]!]} onOpenSubject={() => {}} />);
    const path = document.querySelector(".pie__wedge");
    expect(path?.getAttribute("d")).toContain("A");
  });
});

describe("slice colour slots (SVTOB-107)", () => {
  it("never gives two neighbouring slices the same slot, including the wrap", () => {
    for (let count = 2; count <= 20; count++) {
      for (let index = 0; index < count; index++) {
        expect(slotOf(index, count)).not.toBe(slotOf((index + 1) % count, count));
      }
    }
  });

  it("uses only the six validated slots", () => {
    for (let index = 0; index < 30; index++) {
      expect(slotOf(index, 30)).toBeLessThan(SLOTS);
    }
  });

  it("draws a texture over every slice, so colour is never the only cue", () => {
    render(<FloorPie subjects={floor1Subjects} onOpenSubject={() => {}} />);
    expect(document.querySelectorAll(".pie__texture")).toHaveLength(floor1Subjects.length);
    expect(document.querySelectorAll("pattern")).toHaveLength(SLOTS);
  });
});

describe("splitLabel", () => {
  it("keeps a short title on one line", () => {
    expect(splitLabel("Water")).toEqual(["Water"]);
  });

  it("splits a long title over two lines", () => {
    expect(splitLabel("Modern Civil Engineering")).toEqual(["Modern Civil", "Engineering"]);
  });
});
