import { render, screen } from "@testing-library/react";
import { loadCorePack } from "../src/content/library";
import type { DiagramBlock } from "../src/content/schema";
import { Diagram, DIAGRAM_WIDTH } from "../src/tower/Diagram";

const diagrams = loadCorePack().books.flatMap((book) =>
  book.chapters
    .flatMap((chapter) => chapter.pages.flatMap((page) => page.blocks))
    .filter((block): block is DiagramBlock => block.kind === "diagram")
    .map((block) => ({ id: book.id, block })),
);

/** Room a label takes at 11 units high, generously. */
function box(label: { x: number; y: number; text: string; anchor: string }) {
  const width = label.text.length * 5.8;
  const left =
    label.x - (label.anchor === "middle" ? width / 2 : label.anchor === "end" ? width : 0);
  return { left, right: left + width, top: label.y - 9, bottom: label.y + 2 };
}

describe("diagrams in guides", () => {
  it("illustrate the guides that need a picture most", () => {
    const ids = diagrams.map((d) => d.id);
    for (const id of ["f03_fire_build", "f04_water_filtering_build", "f13_wells_build"]) {
      expect(ids).toContain(id);
    }
  });

  it.each(diagrams)("$id keeps every shape inside the drawing", ({ block }) => {
    for (const shape of block.shapes) {
      const points =
        shape.shape === "rect"
          ? [shape.x, shape.y, shape.x + shape.w, shape.y + shape.h]
          : shape.shape === "circle"
            ? [shape.x - shape.r, shape.y - shape.r, shape.x + shape.r, shape.y + shape.r]
            : shape.shape === "label"
              ? Object.values(box(shape)).flatMap((_, i, v) =>
                  i === 0 ? [v[0]!, v[2]!, v[1]!, v[3]!] : [],
                )
              : shape.points;
      points.forEach((value, i) => {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(i % 2 === 0 ? DIAGRAM_WIDTH : block.height);
      });
    }
  });

  it.each(diagrams)("$id has labels that do not run into each other", ({ block }) => {
    const labels = block.shapes.flatMap((s) => (s.shape === "label" ? [s] : []));
    const clashes = labels.flatMap((a, i) =>
      labels.slice(i + 1).flatMap((b) => {
        const [p, q] = [box(a), box(b)];
        const apart =
          p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top;
        return apart ? [] : [`${a.text} / ${b.text}`];
      }),
    );
    expect(clashes).toEqual([]);
  });

  it("is drawn with a name a screen reader can say", () => {
    render(<Diagram block={diagrams[0]!.block} />);
    expect(screen.getByRole("img", { name: `Diagram: ${diagrams[0]!.block.title}` })).toBeVisible();
  });
});
