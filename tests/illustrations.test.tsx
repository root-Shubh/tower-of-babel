// @vitest-environment jsdom
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { loadCorePack } from "../src/content/library";
import type { IllustrationBlock } from "../src/content/schema";
import { Illustration } from "../src/tower/Illustration";

const pictures = loadCorePack().books.flatMap((book) =>
  book.chapters
    .flatMap((chapter) => chapter.pages.flatMap((page) => page.blocks))
    .filter((block): block is IllustrationBlock => block.kind === "illustration")
    .map((block) => ({ id: book.id, block })),
);
const file = (name: string) => resolve(process.cwd(), "public", name);

describe("illustrations", () => {
  it("are present in the guides", () => {
    expect(pictures.length).toBeGreaterThanOrEqual(15);
  });

  it.each(pictures)("$id ships its picture, small enough for a phone", ({ block }) => {
    expect(existsSync(file(block.file))).toBe(true);
    expect(statSync(file(block.file)).size).toBeLessThan(1_500_000);
    const head = readFileSync(file(block.file)).subarray(0, 4);
    expect(head[0]).toBe(block.file.endsWith(".png") ? 0x89 : 0xff);
  });

  it.each(pictures)("$id credits its maker under a licence that allows reuse", ({ block }) => {
    expect(block.licence).toMatch(/^(Public domain|CC0|CC BY(-SA)? \d)/);
    expect(block.author.length).toBeGreaterThan(0);
    expect(block.source).toMatch(/^File:/);
    const credits = readFileSync(resolve(process.cwd(), "docs/illustration-credits.md"), "utf8");
    expect(credits).toContain(block.source);
  });

  it("shows the credit with the picture, which can be enlarged", () => {
    const { block } = pictures[0]!;
    render(<Illustration block={block} />);
    expect(screen.getByRole("img", { name: block.alt })).toHaveAttribute("src", block.file);
    expect(screen.getByText(new RegExp("Wikimedia Commons"))).toHaveTextContent(block.licence);
    fireEvent.click(screen.getByRole("button", { name: `Enlarge ${block.alt}` }));
    expect(screen.getByRole("dialog", { name: block.alt })).toBeInTheDocument();
  });
});
