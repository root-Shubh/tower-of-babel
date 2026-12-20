import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Regression test for SVTOB-86: screens shipped with no side padding. jsdom does no layout,
 * so this checks that the stylesheet gives each screen a gutter.
 */
const styles = resolve(process.cwd(), "src/styles");
const css = (readdirSync(styles, { recursive: true }) as string[])
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(join(styles, f), "utf8"))
  .join("\n");

function declarationsFor(selector: string): string {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g);
  return [...rules]
    .filter(([, selectors]) => selectors!.split(",").some((s) => s.trim() === selector))
    .map(([, , body]) => body)
    .join(";");
}

describe("screen gutters", () => {
  for (const selector of [
    ".home",
    ".floor__body",
    ".subject",
    ".book",
    ".search",
    ".notes",
    ".shelves",
    ".reader__page .own__chapter",
  ]) {
    it(`pads ${selector} away from the screen edges`, () => {
      expect(declarationsFor(selector)).toMatch(/padding(-inline)?:[^;]*var\(--space-/);
    });
  }
});

// Links in running text must not take the tap height of a button, which spread the lines apart.
describe("links in text", () => {
  it("keep the line spacing of the paragraph", () => {
    expect(declarationsFor(".wiki-link")).toMatch(/min-height:\s*0/);
  });
});
