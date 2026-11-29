import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Regression test for SVTOB-87: a feature shipped with none of its styles. Every fixed class
 * name a component uses must appear in a stylesheet.
 */
const src = resolve(process.cwd(), "src");
const files = (readdirSync(src, { recursive: true }) as string[]).map((f) => join(src, f));
const read = (ending: RegExp) =>
  files.filter((f) => ending.test(f)).map((f) => readFileSync(f, "utf8"));

const css = read(/\.css$/).join("\n");

/** Classes that mark an element for structure or tests and need no rule of their own. */
const UNSTYLED = new Set([
  "book__heading",
  "book__list",
  "book__page",
  "book__timeline",
  "floor",
  "online",
  "pie__item-title",
]);

const used = new Set(
  read(/(?<!\.test)\.tsx$/)
    .flatMap((code) => [...code.matchAll(/className="([^"]+)"/g)])
    .flatMap((match) => match[1]!.split(/\s+/)),
);

describe("styles", () => {
  it("finds the classes the components use", () => {
    expect(used.size).toBeGreaterThan(40);
  });

  it("styles every class a component uses", () => {
    const missing = [...used].filter(
      (name) => !UNSTYLED.has(name) && !new RegExp(`\\.${name}(?![A-Za-z0-9_-])`).test(css),
    );
    expect(missing).toEqual([]);
  });
});
