/** A file a library offers for a book. */
export interface Download {
  format: "epub" | "pdf";
  url: string;
  /** Bytes, when the library says. */
  size?: number;
  /** The library's fingerprint of the file, when it publishes one. */
  sha1?: string;
}

/** Where a result comes from, shown with it (SVTOB-100). */
export interface Source {
  name: string;
  host: string;
}

export interface Listing {
  id: string;
  source: Source;
  title: string;
  author: string;
  detail: string;
  /** Files ready to fetch. Empty when they must be looked up first. */
  downloads: Download[];
  /** Looks the files up, for a library that lists them separately. */
  lookup?: (net: import("./net").Net) => Promise<Download[]>;
  /** A further page of a catalogue this entry opens. */
  open?: string;
}

/** Larger files are refused: the whole file is held in memory while it arrives. */
export const MAX_DOWNLOAD = 60 * 1024 * 1024;

export function fileName(title: string, format: Download["format"]): string {
  const safe = title
    .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${safe || "book"}.${format}`;
}
