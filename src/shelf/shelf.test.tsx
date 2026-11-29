import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { zipSync, strToU8 } from "fflate";
import { buildIndex, search } from "../search";
import { loadCorePack } from "../content/library";
import { Bookshelf } from "./Bookshelf";
import { ImportError, parseEpub, resolvePath } from "./epub";
import { htmlToBlocks } from "./html";
import { formatOf, importFile, MAX_FILE } from "./importFile";
import { OwnReader } from "./OwnReader";
import { addBook, getContent, listBooks, removeBook, saveMeta } from "./store";
import { markdownToBlocks, textToBlocks } from "./text";
import type { Shelf } from "./useShelf";

const NS = "urn:test";

function epubBytes(extra: Record<string, string> = {}) {
  const files: Record<string, string> = {
    mimetype: "application/epub+zip",
    "META-INF/container.xml": `<container xmlns="${NS}"><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>`,
    "OPS/book.opf": `<package xmlns="${NS}"><metadata><title>My Field Guide</title><creator>A. Writer</creator></metadata>
      <manifest><item id="c1" href="text/one.xhtml" media-type="application/xhtml+xml"/>
      <item id="p" href="img/dot.png" media-type="image/png"/></manifest>
      <spine><itemref idref="c1"/></spine></package>`,
    "OPS/text/one.xhtml": `<html><body><h1>Wells</h1><p>Dig where reeds grow.</p><script>alert(1)</script>
      <ul><li>Line the shaft</li></ul><img src="../img/dot.png" alt="a well"/></body></html>`,
    "OPS/img/dot.png": "png",
    ...extra,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

function fileOf(name: string, data: Uint8Array | string) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return {
    name,
    size: bytes.length,
    arrayBuffer: () => Promise.resolve(bytes.slice().buffer as ArrayBuffer),
  };
}

describe("reading file formats", () => {
  it("reads an EPUB's title, author, text, lists and pictures", () => {
    const book = parseEpub(epubBytes());
    expect(book.title).toBe("My Field Guide");
    expect(book.author).toBe("A. Writer");
    expect(book.content.chapters[0]!.title).toBe("Wells");
    expect(book.content.chapters[0]!.blocks.map((b) => b.kind)).toEqual([
      "heading",
      "para",
      "item",
      "image",
    ]);
    expect(Object.keys(book.content.images)).toEqual(["OPS/img/dot.png"]);
  });

  it("never keeps a book's scripts", () => {
    expect(JSON.stringify(parseEpub(epubBytes()).content.chapters)).not.toContain("alert");
  });

  it("refuses copy-protected and broken EPUBs with a reason", () => {
    const locked = epubBytes({
      "META-INF/encryption.xml": `<e xmlns="${NS}"><CipherReference URI="OPS/text/one.xhtml"/></e>`,
    });
    expect(() => parseEpub(locked)).toThrow(/DRM/);
    expect(() => parseEpub(strToU8("not a zip"))).toThrow(ImportError);
  });

  it("allows encrypted fonts, which are not DRM", () => {
    const fonts = epubBytes({
      "META-INF/encryption.xml": `<e xmlns="${NS}"><CipherReference URI="OPS/font.otf"/></e>`,
    });
    expect(() => parseEpub(fonts)).not.toThrow();
  });

  it("resolves paths inside the archive", () => {
    expect(resolvePath("OPS/text/one.xhtml", "../img/a%20b.png#x")).toBe("OPS/img/a b.png");
  });

  it("reads Markdown headings, lists, code and paragraphs", () => {
    const blocks = markdownToBlocks("# Kiln\n\nUse **clay**.\n\n- one\n- two\n\n```\nx = 1\n```");
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "para", "item", "item", "code"]);
    expect(blocks[1]).toMatchObject({ text: "Use clay." });
  });

  it("splits plain text into paragraphs", () => {
    expect(textToBlocks("a\nb\r\n\r\nc")).toHaveLength(2);
  });

  it("turns HTML into text only", () => {
    const page = new DOMParser().parseFromString(
      "<div>one <b>two</b><div>three</div></div>",
      "text/html",
    );
    expect(htmlToBlocks(page.body).map((b) => ("text" in b ? b.text : ""))).toEqual([
      "one two",
      "three",
    ]);
  });

  it("knows a format by its name or, failing that, its first bytes", () => {
    expect(formatOf("a.EPUB")).toBe("epub");
    expect(formatOf("download", strToU8("%PDF-1.7"))).toBe("pdf");
    expect(formatOf("a.exe", strToU8("MZ"))).toBeUndefined();
  });

  it("explains why a file cannot be added", async () => {
    await expect(importFile(fileOf("a.docx", "x"))).rejects.toThrow(/Only EPUB/);
    await expect(importFile(fileOf("a.txt", ""))).rejects.toThrow(/empty/);
    await expect(importFile({ ...fileOf("a.txt", "x"), size: MAX_FILE + 1 })).rejects.toThrow(
      /larger/,
    );
  });

  it("names a book after its file when it has no title", async () => {
    const book = await importFile(fileOf("Well digging.txt", "Dig."));
    expect(book.meta).toMatchObject({ title: "Well digging", format: "text", length: 1 });
  });
});

describe("the stored library", () => {
  it("adds, lists, updates and removes a book", async () => {
    const book = await importFile(fileOf("guide.epub", epubBytes()));
    await addBook(book);
    expect((await listBooks()).map((b) => b.title)).toContain("My Field Guide");
    expect((await getContent(book.meta.id))?.chapters).toHaveLength(1);
    await saveMeta({ ...book.meta, position: 0, title: "Renamed" });
    expect((await listBooks()).map((b) => b.title)).toContain("Renamed");
    await removeBook(book.meta.id);
    expect(await getContent(book.meta.id)).toBeUndefined();
    expect((await listBooks()).map((b) => b.id)).not.toContain(book.meta.id);
  });

  it("shows a stored book in the reader", async () => {
    const book = await importFile(fileOf("kiln.md", "# Kiln\n\nBuild it dry."));
    await addBook(book);
    render(<OwnReader book={book.meta} onBack={() => {}} onPosition={() => {}} />);
    expect(await screen.findByText("Build it dry.")).toBeInTheDocument();
    await removeBook(book.meta.id);
  });
});

describe("searching your own books", () => {
  it("finds words inside an uploaded book", () => {
    const index = buildIndex(loadCorePack(), [
      { id: "own_1", title: "My notes", text: "zymurgyword in the shed" },
    ]);
    const result = search(index, "zymurgyword");
    expect(result.hits[0]?.doc).toMatchObject({ kind: "own", id: "own_1" });
    expect(result.facets.own).toBe(1);
  });
});

describe("Bookshelf", () => {
  const meta = {
    id: "own_1",
    title: "Seeds",
    author: "",
    format: "pdf" as const,
    fileName: "seeds.pdf",
    size: 1,
    addedAt: "2026-11-29T00:00:00.000Z",
    length: 10,
    position: 4,
  };
  const shelf = (over: Partial<Shelf> = {}): Shelf => ({
    books: [meta],
    ready: true,
    adding: null,
    problems: [],
    texts: new Map(),
    add: () => Promise.resolve(),
    remove: () => Promise.resolve(),
    setPosition: () => {},
    loadTexts: () => Promise.resolve(),
    ...over,
  });

  it("opens a book and shows how far it has been read", () => {
    const opened: string[] = [];
    render(<Bookshelf shelf={shelf()} onOpen={(p) => opened.push(p)} />);
    fireEvent.click(screen.getByRole("button", { name: /Seeds.*50% read/ }));
    expect(opened).toEqual(["own:own_1"]);
  });

  it("passes chosen files on to be added", async () => {
    const added: string[] = [];
    render(
      <Bookshelf
        shelf={shelf({
          add: (files) => {
            added.push(...files.map((f) => f.name));
            return Promise.resolve();
          },
        })}
        onOpen={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Choose books to add"), {
      target: { files: [new File(["x"], "a.txt")] },
    });
    await waitFor(() => expect(added).toEqual(["a.txt"]));
  });

  it("asks before removing a book", () => {
    const removed: string[] = [];
    render(
      <Bookshelf
        shelf={shelf({
          remove: (id) => {
            removed.push(id);
            return Promise.resolve();
          },
        })}
        onOpen={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Manage shelf" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Seeds" }));
    expect(removed).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect(removed).toEqual(["own_1"]);
  });

  it("shows why a file was refused", () => {
    render(<Bookshelf shelf={shelf({ problems: ["a.docx: no"] })} onOpen={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("a.docx: no");
  });
});
