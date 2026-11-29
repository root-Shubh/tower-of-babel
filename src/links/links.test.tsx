import { fireEvent, render, screen } from "@testing-library/react";
import { resolvePlace } from "../app/places";
import { loadCorePack } from "../content/library";
import { BookView } from "../tower/BookView";
import { connectedFloors } from "./connections";
import { buildLinkGraph } from "./graph";
import { PlaceLinks } from "./PlaceLinks";

const pack = loadCorePack();
const graph = buildLinkGraph(pack);

describe("linkText", () => {
  it("links an authored [[name]] once and removes the brackets", () => {
    const parts = graph.linkText("See [[Basketry]], then [[basketry]] again.", new Set());
    expect(parts.filter((p) => p.target)).toHaveLength(1);
    expect(parts.map((p) => p.text).join("")).toBe("See Basketry, then basketry again.");
  });

  it("links a name of several words found in plain prose", () => {
    const parts = graph.linkText("Study seed cultivation first.", new Set());
    expect(parts.find((p) => p.target)?.text).toBe("seed cultivation");
  });

  it("does not link a one-word name used as an ordinary word", () => {
    expect(graph.linkText("The signals showed water.", new Set()).some((p) => p.target)).toBe(
      false,
    );
  });

  it("shows an unknown [[name]] as plain text", () => {
    expect(graph.linkText("[[No Such Thing]]", new Set())).toEqual([{ text: "No Such Thing" }]);
  });

  it("does not link a place already used", () => {
    const first = graph.linkText("[[Basketry]]", new Set());
    const used = new Set([first.find((p) => p.target)!.target!]);
    expect(graph.linkText("[[Basketry]]", used).some((p) => p.target)).toBe(false);
  });
});

describe("the web of knowledge", () => {
  it("only produces places the library holds", () => {
    for (const subject of pack.subjects) {
      for (const place of graph.outgoing(subject.id)) {
        expect(resolvePlace(pack, place)).not.toBeNull();
      }
    }
  });

  it("keeps backlinks the mirror of outgoing links", () => {
    for (const subject of pack.subjects) {
      for (const place of graph.outgoing(subject.id)) {
        expect(graph.backlinks(place)).toContain(subject.id);
      }
    }
  });

  it("never links a subject to itself", () => {
    for (const subject of pack.subjects) {
      expect(graph.outgoing(subject.id)).not.toContain("subject:" + subject.id);
    }
  });

  it("gives every subject related subjects on other floors", () => {
    const floorOf = new Map(pack.subjects.map((s) => [s.id, s.floorId]));
    for (const subject of pack.subjects) {
      const related = graph.related(subject.id);
      expect(related.length).toBeGreaterThan(0);
      for (const id of related) expect(floorOf.get(id)).not.toBe(subject.floorId);
    }
  });

  it("connects every floor to other floors", () => {
    for (const floor of pack.floors) {
      const connected = connectedFloors(pack, graph, floor.id);
      expect(connected.length).toBeGreaterThan(0);
      expect(connected).not.toContain(floor.id);
    }
  });
});

describe("resolvePlace", () => {
  it("returns null for something the library no longer holds", () => {
    expect(resolvePlace(pack, "book:gone")).toBeNull();
    expect(resolvePlace(pack, "nonsense")).toBeNull();
  });

  it("finds a book's screen", () => {
    expect(resolvePlace(pack, "book:f01_water_foundations")?.location).toMatchObject({
      screen: "book",
      floorId: "floor_01",
      subjectId: "f01_water",
    });
  });
});

describe("PlaceLinks", () => {
  it("opens the place tapped and hides itself when empty", () => {
    const opened: string[] = [];
    const { rerender, container } = render(
      <PlaceLinks
        title="See"
        pack={pack}
        places={["floor:floor_02"]}
        onOpen={(p) => opened.push(p)}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Priorities and Planning/ }));
    expect(opened).toEqual(["floor:floor_02"]);
    rerender(<PlaceLinks title="See" pack={pack} places={[]} onOpen={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("links in the reader", () => {
  it("opens the linked place from inside a book", () => {
    const book = pack.books.find((b) => {
      const { container, unmount } = render(
        <BookView book={b} graph={graph} onBack={() => {}} onOpen={() => {}} />,
      );
      const found = container.querySelector(".wiki-link") !== null;
      unmount();
      return found;
    })!;
    const opened: string[] = [];
    const { container } = render(
      <BookView book={book} graph={graph} onBack={() => {}} onOpen={(p) => opened.push(p)} />,
    );
    fireEvent.click(container.querySelector(".wiki-link")!);
    expect(resolvePlace(pack, opened[0]!)).not.toBeNull();
  });
});
