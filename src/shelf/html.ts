import type { OwnBlock, OwnChapter } from "./types";

/**
 * Turns a book's HTML into plain blocks. The file's own markup, styles and scripts are never
 * put into the page, so an uploaded book cannot run code or load anything.
 */
export function htmlToBlocks(
  root: Element,
  image: (src: string) => string | undefined = () => undefined,
): OwnBlock[] {
  const blocks: OwnBlock[] = [];
  let loose = "";
  const flush = () => {
    const text = tidy(loose);
    if (text) blocks.push({ kind: "para", text });
    loose = "";
  };

  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      loose += node.textContent ?? "";
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.localName.toLowerCase();
    if (SKIPPED.has(tag)) return;

    if (tag === "img" || tag === "image") {
      const src =
        element.getAttribute("src") ??
        element.getAttribute("xlink:href") ??
        element.getAttribute("href");
      const key = src ? image(src) : undefined;
      if (key) {
        flush();
        blocks.push({ kind: "image", image: key, alt: element.getAttribute("alt") ?? "" });
      }
      return;
    }
    if (tag === "br") {
      loose += " ";
      return;
    }
    if (tag === "pre") {
      flush();
      const text = element.textContent ?? "";
      if (text.trim()) blocks.push({ kind: "code", text });
      return;
    }

    const heading = /^h[1-6]$/.test(tag);
    if (heading || tag === "li") {
      flush();
      const text = tidy(element.textContent ?? "");
      if (text) blocks.push({ kind: heading ? "heading" : "item", text });
      element.querySelectorAll("img").forEach(walk);
      return;
    }
    if (INLINE.has(tag)) {
      element.childNodes.forEach(walk);
      return;
    }
    // Any other element is a block of its own.
    flush();
    element.childNodes.forEach(walk);
    flush();
  };

  root.childNodes.forEach(walk);
  flush();
  return blocks;
}

const SKIPPED = new Set(["script", "style", "head", "template", "noscript", "iframe", "object"]);
const INLINE = new Set([
  "a",
  "abbr",
  "b",
  "cite",
  "code",
  "em",
  "font",
  "i",
  "mark",
  "q",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "ruby",
  "svg",
]);

function tidy(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Splits a long run of blocks into chapters at headings, so no screen is enormous. */
export function toChapters(blocks: OwnBlock[], fallback: string, most = 150): OwnChapter[] {
  const chapters: OwnChapter[] = [];
  let current: OwnChapter | undefined;
  for (const block of blocks) {
    const startsAtHeading = block.kind === "heading" && (current?.blocks.length ?? 0) > 3;
    if (!current || startsAtHeading || current.blocks.length >= most) {
      current = {
        title: block.kind === "heading" ? block.text : `${fallback} ${chapters.length + 1}`,
        blocks: [],
      };
      chapters.push(current);
    }
    current.blocks.push(block);
  }
  return chapters;
}
