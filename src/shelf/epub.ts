import { unzipSync } from "fflate";
import { htmlToBlocks, toChapters } from "./html";
import { decodeText } from "./text";
import type { OwnChapter, OwnContent, OwnImage } from "./types";

export class ImportError extends Error {}

/** Largest total size an ebook may unpack to, to stop a crafted file filling memory. */
export const MAX_UNPACKED = 300 * 1024 * 1024;

export interface Epub {
  title: string;
  author: string;
  content: OwnContent;
}

export function parseEpub(bytes: Uint8Array): Epub {
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (file) => {
        total += file.originalSize;
        if (total > MAX_UNPACKED) throw new ImportError("This book is too large to unpack.");
        return true;
      },
    });
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("This file is not a readable EPUB.");
  }

  const xml = (path: string) => {
    const file = files[path];
    if (!file) throw new ImportError("This EPUB is missing parts of the book.");
    return new DOMParser().parseFromString(decodeText(file), "application/xml");
  };
  const all = (node: Document | Element, name: string) => [
    ...node.getElementsByTagNameNS("*", name),
  ];

  const packagePath = all(xml("META-INF/container.xml"), "rootfile")[0]?.getAttribute("full-path");
  if (!packagePath) throw new ImportError("This EPUB does not say where its book is.");
  const opf = xml(packagePath);

  const manifest = new Map(
    all(opf, "item").map((item) => [
      item.getAttribute("id") ?? "",
      {
        path: resolvePath(packagePath, item.getAttribute("href") ?? ""),
        type: item.getAttribute("media-type") ?? "",
      },
    ]),
  );
  const typeOf = new Map([...manifest.values()].map((m) => [m.path, m.type]));

  if (isLocked(files, all)) {
    throw new ImportError("This ebook is copy-protected (DRM), so it cannot be opened.");
  }

  const images: Record<string, OwnImage> = {};
  const chapters: OwnChapter[] = [];
  for (const ref of all(opf, "itemref")) {
    const item = manifest.get(ref.getAttribute("idref") ?? "");
    const file = item && files[item.path];
    if (!item || !file) continue;
    const page = new DOMParser().parseFromString(decodeText(file), "text/html");
    const blocks = htmlToBlocks(page.body, (src) => {
      const path = resolvePath(item.path, src);
      const data = files[path];
      const type = typeOf.get(path);
      if (!data || !type?.startsWith("image/")) return undefined;
      images[path] = { type, data };
      return path;
    });
    if (blocks.length === 0) continue;
    const heading = blocks.find((b) => b.kind === "heading");
    const title = heading?.kind === "heading" ? heading.text : `Part ${chapters.length + 1}`;
    const parts = blocks.length > 200 ? toChapters(blocks, title) : [{ title, blocks }];
    chapters.push(...parts);
  }
  if (chapters.length === 0) throw new ImportError("No readable text was found in this EPUB.");

  return {
    title: all(opf, "title")[0]?.textContent?.trim() ?? "",
    author: all(opf, "creator")
      .map((c) => c.textContent?.trim())
      .filter(Boolean)
      .join(", "),
    content: { chapters, images, pageText: [] },
  };
}

/** Encrypted fonts are common and harmless; encrypted text means DRM. */
function isLocked(
  files: Record<string, Uint8Array>,
  all: (node: Document, name: string) => Element[],
): boolean {
  const file = files["META-INF/encryption.xml"];
  if (!file) return false;
  const doc = new DOMParser().parseFromString(decodeText(file), "application/xml");
  return all(doc, "CipherReference").some((ref) =>
    /\.x?html?$/i.test(ref.getAttribute("URI") ?? ""),
  );
}

/** Resolves a link inside the archive, relative to the file that holds it. */
export function resolvePath(from: string, href: string): string {
  const parts = from.split("/").slice(0, -1);
  for (const piece of safeDecode(href.split("#")[0]!).split("/")) {
    if (piece === "..") parts.pop();
    else if (piece && piece !== ".") parts.push(piece);
  }
  return parts.join("/");
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
