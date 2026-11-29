import { fireEvent, render, screen, within } from "@testing-library/react";
import { addressFor, ELSEWHERE } from "./elsewhere";
import { type Net, OnlineError } from "./net";
import { OnlineLibrary } from "./OnlineLibrary";
import { chosen, SOURCES } from "./sources";
import { useDownloads } from "./useDownloads";

/** Answers shaped like each library's own, as seen on 30 November 2026. */
const ANSWERS: Record<string, unknown> = {
  "archive.org/advancedsearch": { response: { docs: [{ identifier: "a1", title: "Old Bees" }] } },
  "openlibrary.org": {
    docs: [
      { key: "/works/1", title: "Hives", ia: ["h1"], ebook_access: "public" },
      { key: "/works/2", title: "Lent", ia: ["h2"], ebook_access: "borrowable" },
    ],
  },
  "wikisource.org": { query: { search: [{ title: "The Bee Book" }] } },
  "wikibooks.org": { query: { search: [{ title: "Beekeeping/Hives" }] } },
  "wikipedia.org": { query: { search: [{ title: "Honey bee" }] } },
  "standardebooks.org": `<feed xmlns="urn:atom"><entry>
    <id>https://standardebooks.org/ebooks/a-writer/bees</id><title>Bees</title>
    <author><name>A Writer</name></author><summary>About bees.</summary></entry></feed>`,
  "ebi.ac.uk": {
    resultList: {
      result: [
        {
          id: "9",
          title: "Mites",
          fullTextUrlList: {
            fullTextUrl: [
              { documentStyle: "pdf", availabilityCode: "OA", url: "https://europepmc.org/p.pdf" },
            ],
          },
        },
      ],
    },
  },
  "api.plos.org": { response: { docs: [{ id: "10.1/x", title: "Varroa", author: ["V"] }] } },
  "arxiv.org": `<feed xmlns="urn:atom"><entry><id>http://arxiv.org/abs/1</id><title>Hive IoT</title>
    <link href="http://arxiv.org/pdf/1" type="application/pdf"/></entry></feed>`,
  "archives-ouvertes.fr": {
    response: {
      docs: [{ halId_s: "h", title_s: ["Ruches"], fileMain_s: "https://hal.science/h/document" }],
    },
  },
  "zenodo.org": {
    hits: {
      hits: [
        {
          id: 5,
          metadata: { title: "Colonies" },
          files: [
            { key: "a.pdf", size: 10, links: { self: "https://zenodo.org/a.pdf" } },
            { key: "data.csv", links: { self: "https://zenodo.org/data.csv" } },
          ],
        },
      ],
    },
  },
  "openalex.org": {
    results: [
      { id: "W1", display_name: "Pollen", best_oa_location: { pdf_url: "https://p.test/a.pdf" } },
      { id: "W2", display_name: "No file", best_oa_location: null },
    ],
  },
  "doaj.org": {
    results: [
      { id: "d1", bibjson: { title: "Wax", link: [{ url: "https://j.test/w.pdf" }] } },
      { id: "d2", bibjson: { title: "Web only", link: [{ url: "https://j.test/w" }] } },
    ],
  },
};

function net(asked: string[] = [], broken = ""): Net {
  return {
    text: (url) => {
      asked.push(url);
      if (broken && url.includes(broken)) return Promise.reject(new OnlineError("It is down."));
      const key = Object.keys(ANSWERS).find((k) => url.includes(k));
      const answer = ANSWERS[key!];
      return Promise.resolve(typeof answer === "string" ? answer : JSON.stringify(answer));
    },
    bytes: () => Promise.resolve(new TextEncoder().encode("%PDF-1.7")),
  };
}

describe("every open library", () => {
  it.each(SOURCES)("$name gives results with secure files and its own name", async (library) => {
    const found = await library.search(net(), "bees", 1);
    expect(found).toHaveLength(1);
    expect(found[0]!.source.name).toContain(library.name);
    expect(found[0]!.id).not.toBe("");
    for (const file of found[0]!.downloads) expect(file.url.startsWith("https://")).toBe(true);
    // A result either carries its files or knows how to look them up.
    expect(found[0]!.downloads.length > 0 || !!found[0]!.lookup).toBe(true);
  });

  it.each(SOURCES.filter((s) => s.id !== "archive"))(
    "$name explains an answer it cannot read",
    async (library) => {
      const garbled: Net = { ...net(), text: () => Promise.resolve("<html>busy</html>") };
      await expect(library.search(garbled, "bees", 1)).rejects.toThrow(/could not be read/);
    },
  );

  it("sends only the search words, and never an email address", async () => {
    const asked: string[] = [];
    for (const library of SOURCES) await library.search(net(asked), "bees", 1);
    expect(asked.join(" ")).not.toMatch(/@|%40|mailto|email/i);
    expect(asked.every((url) => url.startsWith("https://"))).toBe(true);
  });

  it("can search everything, one kind or one library", () => {
    expect(chosen("all")).toHaveLength(SOURCES.length);
    expect(chosen("research").every((s) => s.kind === "research")).toBe(true);
    expect(chosen("plos").map((s) => s.name)).toEqual(["PLOS"]);
  });
});

describe("searching several libraries", () => {
  function Screen({ using }: { using: Net }) {
    const downloads = useDownloads(
      async () => ["own_1"],
      using,
      async () => ({ scripts: false, attachments: false }),
    );
    return <OnlineLibrary net={using} downloads={downloads} onOpen={() => {}} onBack={() => {}} />;
  }

  it("shows what answered, keeps going when one fails, and downloads a result", async () => {
    render(<Screen using={net([], "plos")} />);
    fireEvent.change(screen.getByLabelText("Search in"), { target: { value: "research" } });
    fireEvent.change(screen.getByLabelText("Search free libraries"), {
      target: { value: "bees" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    const add = await screen.findByRole("button", { name: "Add Hive IoT to your bookshelf" });
    const reports = screen.getByRole("list", { name: "Libraries searched" });
    expect(await within(reports).findByText(/It is down/)).toBeInTheDocument();
    expect(within(reports).getAllByRole("listitem")).toHaveLength(chosen("research").length);
    fireEvent.click(add);
    expect(await screen.findByText(/On your bookshelf/)).toBeInTheDocument();
  });

  it("links to the other libraries with the search words and says why", () => {
    render(<Screen using={net()} />);
    fireEvent.click(screen.getByRole("button", { name: "In your browser" }));
    fireEvent.change(screen.getByLabelText("Words for the browser"), {
      target: { value: "well digging" },
    });
    const link = screen.getByRole("link", { name: /Library of Congress/ });
    expect(link).toHaveAttribute("href", "https://www.loc.gov/books/?q=well%20digging");
    expect(screen.getAllByRole("link")).toHaveLength(ELSEWHERE.length);
    expect(addressFor(ELSEWHERE[0]!, "a&b")).toContain("a%26b");
  });
});
