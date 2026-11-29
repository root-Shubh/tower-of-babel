import type { OwnContent } from "../shelf/types";

export interface Found {
  /** Chapter or page, from 0. */
  position: number;
  /** Which block of the chapter; absent for a PDF page. */
  block?: number;
  snippet: string;
}

export const MOST = 100;

function around(text: string, at: number, length: number): string {
  const from = Math.max(0, at - 40);
  const to = Math.min(text.length, at + length + 60);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
}

/** Finds words inside one book, in reading order (SVTOB-102). */
export function findInBook(content: OwnContent, pdf: boolean, query: string): Found[] {
  const wanted = query.trim().toLowerCase();
  if (wanted.length < 2) return [];
  const found: Found[] = [];
  const look = (text: string, position: number, block?: number) => {
    const at = text.toLowerCase().indexOf(wanted);
    if (at >= 0 && found.length < MOST) {
      found.push({ position, block, snippet: around(text, at, wanted.length) });
    }
  };
  if (pdf) content.pageText.forEach((text, page) => look(text, page));
  else {
    content.chapters.forEach((chapter, position) => {
      chapter.blocks.forEach((block, i) => {
        if ("text" in block) look(block.text, position, i);
      });
    });
  }
  return found;
}
