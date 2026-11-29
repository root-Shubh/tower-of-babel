import { loadCorePack, subjectsOnFloor } from "./library";

describe("core books", () => {
  const pack = loadCorePack();

  it("loads every subject's books, each on a real subject", () => {
    const subjectIds = new Set(pack.subjects.map((s) => s.id));
    for (const book of pack.books) {
      expect(subjectIds.has(book.subjectId)).toBe(true);
    }
  });

  it("gives every subject at least two shelves with books", () => {
    for (const subject of pack.subjects) {
      const books = pack.books.filter((b) => b.subjectId === subject.id);
      expect(new Set(books.map((b) => b.shelf)).size).toBeGreaterThanOrEqual(2);
    }
  });

  it("files every book under the same floor as its subject", () => {
    const floorOf = new Map(pack.subjects.map((s) => [s.id, s.floorId]));
    for (const book of pack.books) {
      expect(book.floorId).toBe(floorOf.get(book.subjectId));
    }
  });

  it("keeps book ids unique", () => {
    const ids = pack.books.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has books on every floor's subjects", () => {
    const floorIds = [...new Set(pack.floors.map((f) => f.id))];
    for (const floorId of floorIds) {
      for (const subject of subjectsOnFloor(pack, floorId)) {
        expect(pack.books.some((b) => b.subjectId === subject.id)).toBe(true);
      }
    }
  });
});
