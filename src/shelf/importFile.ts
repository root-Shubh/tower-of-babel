import { ImportError, parseEpub } from "./epub";
import { htmlToBlocks, toChapters } from "./html";
import { decodeText, markdownToBlocks, textToBlocks } from "./text";
import type { OwnContent, OwnFormat, OwnMeta } from "./types";

export const MAX_FILE = 150 * 1024 * 1024;

const FORMATS: Record<string, OwnFormat> = {
  epub: "epub",
  pdf: "pdf",
  txt: "text",
  md: "markdown",
  markdown: "markdown",
  html: "html",
  htm: "html",
  xhtml: "html",
};

/** What the file picker offers. MIME types are listed too, for Android's picker. */
export const ACCEPT = [
  ...Object.keys(FORMATS).map((e) => "." + e),
  "application/epub+zip",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/html",
].join(",");

export interface Imported {
  meta: OwnMeta;
  content: OwnContent;
  file: Uint8Array;
}

export function formatOf(name: string, bytes?: Uint8Array): OwnFormat | undefined {
  const known = FORMATS[name.split(".").pop()?.toLowerCase() ?? ""];
  if (known) return known;
  // Some Android pickers hand over files with no extension, so look at the first bytes.
  const head = bytes ? String.fromCharCode(...bytes.slice(0, 60)) : "";
  if (head.startsWith("%PDF-")) return "pdf";
  if (head.startsWith("PK") && head.includes("application/epub+zip")) return "epub";
  return undefined;
}

export async function importFile(
  file: { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> },
  now: Date = new Date(),
): Promise<Imported> {
  if (file.size > MAX_FILE) throw new ImportError("This file is larger than 150 MB.");
  if (file.size === 0) throw new ImportError("This file is empty.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = formatOf(file.name, bytes);
  if (!format) {
    throw new ImportError("Only EPUB, PDF, text, Markdown and HTML files can be added.");
  }

  let title = "";
  let author = "";
  let content: OwnContent = { chapters: [], images: {}, pageText: [] };
  let length = 0;

  if (format === "epub") {
    ({ title, author, content } = parseEpub(bytes));
  } else if (format === "pdf") {
    const { readPdf } = await import("./pdf");
    const pdf = await readPdf(bytes).catch((error: unknown) => {
      const locked = error instanceof Error && error.name === "PasswordException";
      throw new ImportError(
        locked ? "This PDF needs a password, so it cannot be added." : "This PDF cannot be read.",
      );
    });
    ({ title, author } = pdf);
    content.pageText = pdf.pageText;
    length = pdf.pages;
  } else {
    const source = decodeText(bytes);
    if (format === "html") {
      const page = new DOMParser().parseFromString(source, "text/html");
      title = page.title.trim();
      content.chapters = toChapters(htmlToBlocks(page.body), "Part");
    } else {
      const blocks = format === "markdown" ? markdownToBlocks(source) : textToBlocks(source);
      content.chapters = toChapters(blocks, "Part");
    }
    if (content.chapters.length === 0) throw new ImportError("This file has no readable text.");
  }

  return {
    meta: {
      id: `own_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      title: title || file.name.replace(/\.[^.]+$/, "") || "Untitled",
      author,
      format,
      fileName: file.name,
      size: file.size,
      addedAt: now.toISOString(),
      length: format === "pdf" ? length : content.chapters.length,
      position: 0,
    },
    content,
    file: bytes,
  };
}
