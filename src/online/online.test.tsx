import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../app/App";
import { archiveFiles, readFiles, readResults, searchUrl } from "./archive";
import { type Net, OnlineError, secure } from "./net";
import { OnlineLibrary } from "./OnlineLibrary";
import { candidates, useDownloads } from "./useDownloads";
import { parseOpds } from "./opds";
import { fileName, MAX_DOWNLOAD } from "./types";

const clean = async () => ({ scripts: false, attachments: false });

function Screen(props: { net: Net; onAdd: (files: File[], from?: string) => Promise<string[]> }) {
  const downloads = useDownloads(props.onAdd, props.net, clean);
  return (
    <OnlineLibrary net={props.net} downloads={downloads} onOpen={() => {}} onBack={() => {}} />
  );
}

const results = JSON.stringify({
  response: {
    docs: [
      {
        identifier: "bees1900",
        title: "Bees",
        creator: ["A. Keeper"],
        date: "1900-01-01",
        collection: ["fav-x", "cornell"],
      },
    ],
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
      // The first bytes of a real file of the kind asked for.
      const head = url.endsWith(".pdf") ? "%PDF-1.7" : "PK\u0003\u0004";
      return Promise.resolve(new TextEncoder().encode(head));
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
    expect(query).toContain("NOT collection:opensource");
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

  it("names the catalogue and server of each entry", () => {
    expect(parsed.entries[0]!.source).toEqual({
      name: "Shed Library",
      host: "books.example.test",
    });
  });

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
  const search = (choice = "archive") => {
    fireEvent.change(screen.getByLabelText("Search in"), { target: { value: choice } });
    fireEvent.change(screen.getByLabelText("Search free libraries"), { target: { value: "bees" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
  };

  const add = async () =>
    fireEvent.click(await screen.findByRole("button", { name: "Add Bees to your bookshelf" }));

  it("sends nothing until asked", () => {
    const asked: string[] = [];
    render(<Screen net={fakeNet(asked)} onAdd={async () => []} />);
    expect(asked).toEqual([]);
  });

  it("puts a book on the shelf with one tap", async () => {
    const added: string[] = [];
    render(
      <Screen
        net={fakeNet()}
        onAdd={async (files) => {
          added.push(...files.map((f) => f.name));
          return ["own_1"];
        }}
      />,
    );
    search();
    await add();
    expect(await screen.findByText(/On your bookshelf/)).toBeInTheDocument();
    expect(added).toEqual(["Bees.epub"]);
    expect(screen.getByRole("button", { name: "Read Bees" })).toBeInTheDocument();
  });

  it("shows each result's source, and keeps it with the book", async () => {
    const from: (string | undefined)[] = [];
    render(
      <Screen
        net={fakeNet()}
        onAdd={async (_files, source) => {
          from.push(source);
          return ["own_1"];
        }}
      />,
    );
    search();
    expect(await screen.findByText("archive.org")).toBeInTheDocument();
    expect(screen.getByText(/Internet Archive · cornell/)).toBeInTheDocument();
    await add();
    expect(await screen.findByRole("list", { name: "Safety checks passed" })).toHaveTextContent(
      "A real EPUB",
    );
    expect(from).toEqual(["Internet Archive · cornell (archive.org)"]);
  });

  it("never fetches a file that is too large", async () => {
    const asked: string[] = [];
    render(<Screen net={fakeNet(asked)} onAdd={async () => ["x"]} />);
    search();
    await add();
    await screen.findByText(/On your bookshelf/);
    expect(asked.filter((url) => url.endsWith(".pdf"))).toEqual([]);
  });

  it("tries the other format when one cannot be read, and says when none can", async () => {
    const files = [
      { format: "epub" as const, url: "https://a.test/a.epub", size: 9 },
      { format: "pdf" as const, url: "https://a.test/a.pdf", size: 5 },
    ];
    expect(candidates(files).map((f) => f.format)).toEqual(["pdf", "epub"]);
    render(<Screen net={fakeNet()} onAdd={async () => []} />);
    search();
    await add();
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be read");
    expect(screen.getByRole("button", { name: "Add Bees to your bookshelf" })).toHaveTextContent(
      "Try again",
    );
  });

  it("remembers a catalogue and opens it", async () => {
    render(<Screen net={fakeNet()} onAdd={async () => []} />);
    fireEvent.click(screen.getByRole("button", { name: "Other catalogues" }));
    fireEvent.change(screen.getByLabelText("Catalogue address"), {
      target: { value: "https://books.example.test/opds" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Shed Library" })).toBeInTheDocument(),
    );
    expect(localStorage.getItem("tob.catalogs.v1")).toContain("books.example.test");
  });

  it("is reached from the bookshelf", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open your bookshelf" }));
    fireEvent.click(screen.getByRole("button", { name: "Find books online" }));
    expect(screen.getByRole("heading", { level: 1, name: "Find books online" })).toBeVisible();
  });
});
