import workerPath from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

/** The PDF engine is large, so it is loaded only when a PDF is added or opened. */
export async function openPdf(data: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = workerPath;
  // Fonts and character maps ship inside the app (see vite.config.ts); nothing is downloaded.
  const assets = new URL("./pdfjs/", document.baseURI).href;
  const task = pdfjs.getDocument({
    // The engine takes ownership of the buffer, so it gets a copy.
    data: data.slice(),
    // Never builds code out of a file's contents.
    isEvalSupported: false,
    cMapUrl: assets + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: assets + "standard_fonts/",
  });
  return { document: await task.promise, close: () => task.destroy() };
}

/** Pages whose text is indexed for search. Later pages can still be read. */
const TEXT_PAGES = 800;

export async function readPdf(data: Uint8Array) {
  const pdf = await openPdf(data);
  try {
    const info = await pdf.document.getMetadata().catch(() => null);
    const fields = (info?.info ?? {}) as { Title?: string; Author?: string };
    const pageText: string[] = [];
    for (let n = 1; n <= Math.min(pdf.document.numPages, TEXT_PAGES); n++) {
      const page = await pdf.document.getPage(n);
      const content = await page.getTextContent();
      pageText.push(content.items.map((i) => ("str" in i ? i.str : "")).join(" "));
      page.cleanup();
    }
    return {
      title: fields.Title?.trim() ?? "",
      author: fields.Author?.trim() ?? "",
      pages: pdf.document.numPages,
      pageText,
    };
  } finally {
    await pdf.close();
  }
}

export interface OutlineEntry {
  title: string;
  /** Page, from 0. */
  position: number;
  depth: number;
}

/** A PDF's own table of contents, two levels deep (SVTOB-102). */
export async function pdfOutline(data: Uint8Array): Promise<OutlineEntry[]> {
  const pdf = await openPdf(data);
  try {
    const found: OutlineEntry[] = [];
    type Node = NonNullable<Awaited<ReturnType<typeof pdf.document.getOutline>>>[number];
    const walk = async (nodes: Node[], depth: number) => {
      for (const node of nodes) {
        if (found.length >= 500) return;
        try {
          const dest =
            typeof node.dest === "string"
              ? await pdf.document.getDestination(node.dest)
              : node.dest;
          if (dest?.[0]) {
            const position = await pdf.document.getPageIndex(dest[0]);
            found.push({ title: node.title.trim() || "Untitled", position, depth });
          }
        } catch {
          // An entry pointing nowhere is left out.
        }
        if (depth < 1) await walk(node.items as Node[], depth + 1);
      }
    };
    await walk((await pdf.document.getOutline()) ?? [], 0);
    return found;
  } finally {
    await pdf.close();
  }
}
