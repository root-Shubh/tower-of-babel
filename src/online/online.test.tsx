import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../app/App";
import { archiveFiles, readFiles, readResults, searchUrl } from "./archive";
import { type Net, OnlineError, secure } from "./net";
import { OnlineLibrary } from "./OnlineLibrary";
import { parseOpds } from "./opds";
import { fileName, MAX_DOWNLOAD } from "./types";

const results = JSON.stringify({
  response: {
    docs: [{ identifier: "bees1900", title: "Bees", creator: ["A. Keeper"], date: "1900-01-01" }],
  },
});
const fileList = JSON.stringify({
  result: [
    { name: "bees 1900.epub", format: "EPUB", size: "2048" },
    { name: "bees.pdf", format: "Text PDF", size: String(MAX_DOWNLOAD + 1) },
    { name: "secret.pdf", format: "Text PDF", private: "true" },
  ],
});
const feed = `<feed xmlns="urn:atom"><title>Shed Library</title>
  <link rel="next" href="/page2" type="application/atom+xml"/>
  <entry><id>1</id><title>Rope</title><author><name>R. Maker</name></author>
    <link rel="x/acquisition" href="/rope.epub" type="application/epub+zip"/>
    <link rel="x/acquisition/buy" href="/rope.pdf" type="application/pdf"/></entry>
  <entry><id>2</id><title>Crafts</title>
    <link rel="subsection" href="crafts" type="application/atom+xml;profile=opds-catalog"/></entry>
  <entry><id>3</id><title>Insecure</title>
    <link rel="x/acquisition" href="http://example.test/a.epub" type="application/epub+zip"/></entry>
</feed>`;

function fakeNet(asked: string[] = []): Net {
  return {
    text: (url) => {
      asked.push(url);
      return Promise.resolve(
        url.includes("advancedsearch") ? results : url.includes("/metadata/") ? fileList : feed,
      );
    },
    bytes: (url) => {
      asked.push(url);
      return Promise.resolve(new Uint8Array([1, 2, 3]));
    },
  };
}

beforeEach(() => localStorage.clear());

describe("Internet Archive", () => {
  it("asks only for old, freely available texts", () => {
    const query = new URL(searchUrl("bee keeping")).searchParams.get("q")!;
    expect(query).toContain("title:(bee keeping)");
    expect(query).toContain("1929-12-31");
    expect(query).toContain("NOT collection:inlibrary");
  });

  it("does not let search words rewrite the query", () => {
    const query = new URL(searchUrl('x) OR collection:inlibrary NOT ("')).searchParams.get("q")!;
    expect(query).toContain("title:(x or collection inlibrary not)");
    expect(() => searchUrl(" ():* ")).toThrow(OnlineError);
  });

  it("reads results and offers only public files", async () => {
    expect(readResults(results)[0]).toMatchObject({ id: "bees1900", detail: "1900" });
    const files = await archiveFiles(fakeNet(), "bees1900");
    expect(files.map((f) => f.format)).toEqual(["epub", "pdf"]);
    expect(files[0]!.url.endsWith("/download/bees1900/bees%201900.epub")).toBe(true);
    expect(readFiles("x", fileList).some((f) => f.url.includes("secret"))).toBe(false);
  });

  it("explains an unreadable answer", () => {
    expect(() => readResults("<html>")).toThrow(/could not be read/);
  });
});

describe("OPDS catalogues", () => {
  const parsed = parseOpds(feed, "https://books.example.test/opds");

  it("reads free books and sections, resolving their links", () => {
    expect(parsed.title).toBe("Shed Library");
    expect(parsed.entries.map((e) => e.title)).toEqual(["Rope", "Crafts"]);
    expect(parsed.entries[0]!.downloads).toEqual([
      { format: "epub", url: "https://books.example.test/rope.epub" },
    ]);
    expect(parsed.entries[1]!.open).toBe("https://books.example.test/crafts");
    expect(parsed.next).toBe("https://books.example.test/page2");
  });

  it("refuses pages that are not catalogues, and addresses that are not secure", () => {
    expect(() => parseOpds("<html/>", "https://a.test")).toThrow(/not a book catalogue/);
    expect(() => secure("http://a.test")).toThrow(/https/);
  });

  it("makes safe file names", () => {
    expect(fileName("Bees: a/b?", "pdf")).toBe("Bees a b.pdf");
    expect(fileName("///", "epub")).toBe("book.epub");
  });
});

describe("the online library screen", () => {
  const search = () => {
    fireEvent.change(screen.getByLabelText("Search old books"), { target: { value: "bees" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
  };

  it("sends nothing until asked", () => {
    const asked: string[] = [];
    render(<OnlineLibrary net={fakeNet(asked)} onAdd={async () => []} onBack={() => {}} />);
    expect(asked).toEqual([]);
  });

  it("searches, fetches a book and puts it on the shelf", async () => {
    const added: string[] = [];
    render(
      <OnlineLibrary
        net={fakeNet()}
        onAdd={async (files) => {
          added.push(...files.map((f) => f.name));
          return ["own_1"];
        }}
        onBack={() => {}}
      />,
    );
    search();
    fireEvent.click(await screen.findByRole("button", { name: "Show files for Bees" }));
    fireEvent.click(await screen.findByRole("button", { name: "Get Bees as EPUB" }));
    expect(await screen.findByText(/On your shelf/)).toBeInTheDocument();
    expect(added).toEqual(["Bees.epub"]);
  });

  it("refuses a file that is too large before fetching it", async () => {
    const asked: string[] = [];
    render(<OnlineLibrary net={fakeNet(asked)} onAdd={async () => ["x"]} onBack={() => {}} />);
    search();
    fireEvent.click(await screen.findByRole("button", { name: "Show files for Bees" }));
    fireEvent.click(await screen.findByRole("button", { name: "Get Bees as PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("larger than 60 MB");
    expect(asked.some((url) => url.includes("/download/"))).toBe(false);
  });

  it("remembers a catalogue and opens it", async () => {
    render(<OnlineLibrary net={fakeNet()} onAdd={async () => []} onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Other catalogues" }));
    fireEvent.change(screen.getByLabelText("Catalogue address"), {
      target: { value: "https://books.example.test/opds" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.getByText("Shed Library")).toBeInTheDocument());
    expect(localStorage.getItem("tob.catalogs.v1")).toContain("books.example.test");
  });

  it("is reached from the bookshelf", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open your bookshelf" }));
    fireEvent.click(screen.getByRole("button", { name: "Find books online" }));
    expect(screen.getByRole("heading", { level: 1, name: "Find books online" })).toBeVisible();
  });
});
