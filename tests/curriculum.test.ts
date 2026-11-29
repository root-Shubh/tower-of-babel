import curriculum from "../content/curriculum.txt?raw";
import { floorsInOrder, loadCorePack, subjectsOnFloor } from "../src/content/library";
import { blockTexts } from "../src/links/graph";
import { guidePath } from "../src/progress/path";

/** The library must follow the rebuild sequence in content/curriculum.txt (SVTOB-89). */
const planned = curriculum
  .split(/\r?\n/)
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => {
    const [title, era, sections] = line.split("|");
    return { title: title!, era: era!, sections: sections!.split("; ").map((s) => s.trim()) };
  });
const pack = loadCorePack();
const floors = floorsInOrder(pack);

describe("rebuild curriculum", () => {
  it("has the planned floors and sections, in order", () => {
    expect(floors.map((f) => f.title)).toEqual(planned.map((f) => f.title));
    floors.forEach((floor, i) => {
      expect(subjectsOnFloor(pack, floor.id).map((s) => s.title)).toEqual(planned[i]!.sections);
    });
  });

  it("never repeats a section", () => {
    const titles = pack.subjects.map((s) => s.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("gives floors as many sections as they need, up to eight", () => {
    const counts = new Set(floors.map((f) => subjectsOnFloor(pack, f.id).length));
    expect(counts.size).toBeGreaterThan(1);
    expect(Math.max(...counts)).toBeLessThanOrEqual(8);
  });

  it("puts an Understand and a Build guide on the path for every section, floor by floor", () => {
    const path = guidePath(pack);
    expect(path).toHaveLength(pack.subjects.length * 2);
    const numbers = path.map((b) => floors.find((f) => f.id === b.floorId)!.number);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it("only writes [[links]] to sections or floors that exist", () => {
    const titles = new Set([...pack.subjects, ...pack.floors].map((s) => s.title.toLowerCase()));
    const unknown = new Set<string>();
    for (const match of JSON.stringify(pack.books).matchAll(/\[\[([^\]]+)\]\]/g)) {
      if (!titles.has(match[1]!.toLowerCase())) unknown.add(match[1]!);
    }
    expect([...unknown]).toEqual([]);
  });

  it("says so when something needed before you start comes from a later floor", () => {
    const floorNumber = new Map(floors.map((f) => [f.id, f.number]));
    const sectionFloor = new Map(
      pack.subjects.map((s) => [s.title.toLowerCase(), floorNumber.get(s.floorId)!]),
    );
    const later: string[] = [];
    for (const book of pack.books.filter((b) => b.shelf === "Build")) {
      const start = book.chapters.find((c) => /before you start/i.test(c.title));
      for (const block of start?.pages.flatMap((p) => p.blocks) ?? []) {
        for (const match of blockTexts(block)
          .join(" ")
          .matchAll(/\[\[([^\]]+)\]\](?! \(covered later)/g)) {
          const floor = sectionFloor.get(match[1]!.toLowerCase()) ?? 0;
          if (floor > floorNumber.get(book.floorId)!) {
            later.push(`${book.id} needs ${match[1]} from floor ${floor}`);
          }
        }
      }
    }
    expect(later).toEqual([]);
  });
});
