import { floorsInOrder, loadCorePack, subjectsOnFloor } from "./library";

describe("core subjects", () => {
  const pack = loadCorePack();
  const floors = floorsInOrder(pack);

  it("gives every floor at least four subjects", () => {
    for (const floor of floors) {
      expect(subjectsOnFloor(pack, floor.id).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("only attaches subjects to floors that exist", () => {
    const floorIds = new Set(floors.map((f) => f.id));
    for (const subject of pack.subjects) {
      expect(floorIds.has(subject.floorId)).toBe(true);
    }
  });

  it("uses unique subject ids", () => {
    const ids = pack.subjects.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
