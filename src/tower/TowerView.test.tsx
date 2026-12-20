import { fireEvent, render, screen, within } from "@testing-library/react";
import { floorsInOrder, loadCorePack, subjectsOnFloor } from "../content/library";
import { FloorView } from "./FloorView";
import { floorState, TowerView } from "./TowerView";

const pack = loadCorePack();
const floors = floorsInOrder(pack);

describe("TowerView", () => {
  it("shows every floor, highest first, so the ground floor is at the bottom", () => {
    render(<TowerView floors={floors} visited={new Set()} onEnterFloor={() => {}} />);
    const list = screen.getByRole("list", { name: "Floors, highest first" });
    const buttons = within(list).getAllByRole("button");
    const top = floors.length;
    expect(buttons).toHaveLength(top);
    expect(buttons[0]).toHaveAccessibleName(`Floor ${top}: ${floors[top - 1]!.title}`);
    expect(buttons[top - 1]).toHaveAccessibleName(`Floor 1: ${floors[0]!.title}`);
  });

  it("tapers: higher floors are narrower", () => {
    render(<TowerView floors={floors} visited={new Set()} onEnterFloor={() => {}} />);
    const items = screen.getAllByRole("listitem");
    const widths = items.map((li) => parseFloat(li.style.width));
    expect(widths[0]).toBeLessThan(widths[widths.length - 1]!);
    expect(widths[widths.length - 1]).toBe(100);
  });

  it("marks visited floors and leaves the rest unvisited", () => {
    render(<TowerView floors={floors} visited={new Set(["floor_03"])} onEnterFloor={() => {}} />);
    const visited = screen.getByRole("button", { name: /Floor 3: .*, visited/ });
    expect(visited).toHaveAttribute("data-visited", "true");
    expect(screen.getByRole("button", { name: `Floor 4: ${floors[3]!.title}` })).toHaveAttribute(
      "data-visited",
      "false",
    );
  });

  it("enters any floor; none are locked", () => {
    const entered: string[] = [];
    render(
      <TowerView floors={floors} visited={new Set()} onEnterFloor={(id) => entered.push(id)} />,
    );
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Floor ${floors.length}:`) }));
    fireEvent.click(screen.getByRole("button", { name: /^Floor 1:/ }));
    expect(entered).toEqual([`floor_${String(floors.length).padStart(2, "0")}`, "floor_01"]);
  });

  it("draws each storey locally as SVG", () => {
    const { container } = render(
      <TowerView floors={floors} visited={new Set()} onEnterFloor={() => {}} />,
    );
    expect(container.querySelectorAll("svg.facade")).toHaveLength(floors.length);
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });
});

describe("floor state chips (SVTOB-107)", () => {
  it("puts a state chip on every card", () => {
    const { container } = render(
      <TowerView floors={floors} visited={new Set(["floor_01"])} onEnterFloor={() => {}} />,
    );
    expect(container.querySelectorAll(".storey__state")).toHaveLength(floors.length);
    const chips = [...container.querySelectorAll(".storey__state")].map((chip) => chip.textContent);
    expect(chips.filter((text) => text === "Visited")).toHaveLength(1);
    expect(chips.filter((text) => text === "New")).toHaveLength(floors.length - 1);
  });

  it("derives new, visited, in progress and complete", () => {
    expect(floorState(false)).toBe("new");
    expect(floorState(true)).toBe("visited");
    expect(floorState(true, { done: 0, total: 4 })).toBe("visited");
    expect(floorState(true, { done: 1, total: 4 })).toBe("progress");
    expect(floorState(true, { done: 4, total: 4 })).toBe("complete");
    expect(floorState(false, { done: 0, total: 0 })).toBe("new");
  });

  it("shows progress from the guides done on each floor", () => {
    const progress = new Map([
      ["floor_01", { done: 1, total: 4 }],
      ["floor_02", { done: 3, total: 3 }],
    ]);
    render(
      <TowerView
        floors={floors}
        visited={new Set(["floor_01", "floor_02"])}
        progress={progress}
        onEnterFloor={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^Floor 1: .*, visited, in progress$/ }),
    ).toHaveAttribute("data-state", "progress");
    expect(
      screen.getByRole("button", { name: /^Floor 2: .*, visited, complete$/ }),
    ).toHaveAttribute("data-state", "complete");
  });
});

describe("FloorView", () => {
  it("shows the floor's number, title, era and context", () => {
    const floor = floors[4]!;
    render(
      <FloorView
        floor={floor}
        totalFloors={floors.length}
        subjects={subjectsOnFloor(pack, floor.id)}
        onBack={() => {}}
        onOpenSubject={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(floor.title);
    expect(screen.getByText(`Floor 05 of ${floors.length} · ${floor.era}`)).toBeInTheDocument();
    expect(screen.getByText(floor.context)).toBeInTheDocument();
  });

  it("shows the floor as a pie of its subjects, not as text", () => {
    render(
      <FloorView
        floor={floors[0]!}
        totalFloors={floors.length}
        subjects={subjectsOnFloor(pack, "floor_01")}
        onBack={() => {}}
        onOpenSubject={() => {}}
      />,
    );
    expect(screen.getByRole("list", { name: "Subjects, in pie order" })).toBeInTheDocument();
    expect(document.querySelectorAll(".pie__slice")).toHaveLength(
      subjectsOnFloor(pack, "floor_01").length,
    );
  });

  it("goes back", () => {
    let backs = 0;
    render(
      <FloorView
        floor={floors[0]!}
        totalFloors={floors.length}
        subjects={subjectsOnFloor(pack, "floor_01")}
        onBack={() => backs++}
        onOpenSubject={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(backs).toBe(1);
  });
});
