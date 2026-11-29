import { loadCorePack } from "../content/library";
import { buildIndex, editDistance, search, snippetFor, tokenize } from "./index";

const index = buildIndex(loadCorePack());

describe("tokenize", () => {
  it("lowercases, strips accents and splits on punctuation", () => {
    expect(tokenize("Café-Bronze, 3rd age!")).toEqual(["cafe", "bronze", "3rd", "age"]);
  });
});

describe("editDistance", () => {
  it("counts single-letter edits", () => {
    expect(editDistance("bronze", "bronze")).toBe(0);
    expect(editDistance("bronze", "bronz")).toBe(1);
    expect(editDistance("bronze", "brnoze")).toBe(2);
  });
});

describe("search", () => {
  it("finds a word that appears in a subject", () => {
    const result = search(index, "bronze");
    expect(
      result.hits.some((h) => h.doc.kind === "subject" && h.doc.title.includes("Copper")),
    ).toBe(true);
  });

  it("ranks a title match first", () => {
    const result = search(index, "Electricity");
    expect(result.hits[0]?.doc.title.toLowerCase()).toContain("electric");
  });

  it("matches a partial word as the user types", () => {
    expect(search(index, "electr").hits.length).toBeGreaterThan(0);
  });

  it("tolerates one typo in a longer word", () => {
    expect(search(index, "electricty").hits.length).toBeGreaterThan(0);
  });

  it("returns nothing for an empty query or an unknown word", () => {
    expect(search(index, "   ").hits).toEqual([]);
    expect(search(index, "zzqxwvunknownword").hits).toEqual([]);
  });

  it("counts hits by kind for the facets", () => {
    const result = search(index, "water");
    const total = result.facets.floor + result.facets.subject + result.facets.book;
    expect(total).toBeGreaterThanOrEqual(result.hits.length);
    expect(total).toBeGreaterThan(0);
  });

  it("gives every hit a snippet", () => {
    for (const hit of search(index, "water").hits.slice(0, 5)) {
      expect(hit.snippet.length).toBeGreaterThan(0);
    }
  });
});

describe("snippetFor", () => {
  it("centres on the first matching word and marks the cut", () => {
    const text = "x".repeat(200) + " the target word here " + "y".repeat(200);
    const snippet = snippetFor(text, ["target"]);
    expect(snippet).toContain("target");
    expect(snippet.startsWith("…")).toBe(true);
  });
});
