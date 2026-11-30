import { loadCorePack } from "../src/content/library";

/**
 * Regression test for SVTOB-95: 182 books claimed reading times several times too long.
 * Every book uses one rule: its words at 200 a minute, and never less than a minute.
 */
function words(value: unknown): number {
  if (typeof value === "string") return value.split(/\s+/).filter(Boolean).length;
  if (!value || typeof value !== "object") return 0;
  return Object.entries(value)
    .filter(([key]) => !["id", "kind", "level", "type", "evidence"].includes(key))
    .reduce((total, [, inner]) => total + words(inner), 0);
}

describe("reading times", () => {
  it("match the length of every book", () => {
    const wrong = loadCorePack()
      .books.map((book) => {
        const pages = book.chapters.flatMap((chapter) => chapter.pages);
        const drawn = new Set(["diagram", "illustration"]);
        const prose = pages.flatMap((p) => p.blocks).filter((block) => !drawn.has(block.kind));
        const expected = Math.max(1, Math.round(words(prose) / 200));
        return { id: book.id, says: book.readingMinutes, expected };
      })
      .filter((book) => book.says !== book.expected);
    expect(wrong).toEqual([]);
  });
});
