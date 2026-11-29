/** The explorer's own ebooks and guides (SVTOB-91). User data, kept on the device. */

export type OwnFormat = "epub" | "pdf" | "text" | "markdown" | "html";

export type OwnBlock =
  | { kind: "heading"; text: string }
  | { kind: "para"; text: string }
  | { kind: "item"; text: string }
  | { kind: "code"; text: string }
  | { kind: "image"; image: string; alt: string };

export interface OwnChapter {
  title: string;
  blocks: OwnBlock[];
}

export interface OwnImage {
  type: string;
  data: Uint8Array;
}

/** Readable content of a book. A PDF keeps its pages as drawn, plus their text for search. */
export interface OwnContent {
  chapters: OwnChapter[];
  images: Record<string, OwnImage>;
  pageText: string[];
}

export interface OwnMeta {
  id: string;
  title: string;
  author: string;
  format: OwnFormat;
  fileName: string;
  size: number;
  addedAt: string;
  /** The online library it came from, for a downloaded book. */
  source?: string;
  /** Number of chapters, or pages for a PDF. */
  length: number;
  /** Chapter or page last read, from 0. */
  position: number;
}
