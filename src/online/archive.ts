import { type Net, OnlineError } from "./net";
import type { Download, Listing } from "./types";

/**
 * The Internet Archive's public search (SVTOB-98). Results are limited to texts published
 * before 1930, which are out of copyright in the United States, and exclude its lending
 * and print-disabled collections.
 */
const SITE = "https://archive.org";
const LAST_YEAR = 1929;

export function searchUrl(words: string, page = 1): string {
  // Only letters and digits are kept, so words can never change the meaning of the query.
  const clean = words
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(AND|OR|NOT)\b/g, (w) => w.toLowerCase())
    .trim();
  if (!clean) throw new OnlineError("Type a few words to search for.");
  const query = [
    `(title:(${clean}) OR subject:(${clean}))`,
    "mediatype:texts",
    '(format:EPUB OR format:"Text PDF")',
    "NOT collection:inlibrary",
    "NOT collection:printdisabled",
    // Collections that anyone can upload to.
    "NOT collection:opensource",
    "NOT collection:folkscanomy",
    `date:[1400-01-01 TO ${LAST_YEAR}-12-31]`,
  ].join(" AND ");
  const params = new URLSearchParams({
    q: query,
    rows: "20",
    page: String(page),
    output: "json",
  });
  for (const field of ["identifier", "title", "creator", "date", "collection"])
    params.append("fl[]", field);
  params.append("sort[]", "downloads desc");
  return `${SITE}/advancedsearch.php?${params}`;
}

const first = (value: unknown): string =>
  Array.isArray(value) ? first(value[0]) : typeof value === "string" ? value : "";

function parse(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new OnlineError("The library sent something that could not be read. Try later.");
  }
}

/** Names the Archive collection a book belongs to, which is often the library that scanned it. */
function sourceName(collection: unknown): string {
  const names = (Array.isArray(collection) ? collection : [collection]).filter(
    // Skips visitors' own favourites lists, which say nothing about origin.
    (c): c is string => typeof c === "string" && !c.startsWith("fav-"),
  );
  return names.length ? `Internet Archive · ${names[0]}` : "Internet Archive";
}

export function readResults(text: string): Listing[] {
  const response = parse(text).response as { docs?: Record<string, unknown>[] } | undefined;
  if (!response?.docs) {
    throw new OnlineError("The library sent something that could not be read. Try later.");
  }
  return response.docs.flatMap((doc) => {
    const id = first(doc.identifier);
    if (!id) return [];
    return [
      {
        id,
        title: first(doc.title) || id,
        author: first(doc.creator),
        detail: first(doc.date).slice(0, 4),
        source: { name: sourceName(doc.collection), host: "archive.org" },
        downloads: [],
        lookup: (net: Net) => archiveFiles(net, id),
      },
    ];
  });
}

export function readFiles(id: string, text: string): Download[] {
  const files = (parse(text).result ?? []) as Record<string, unknown>[];
  const found: Download[] = [];
  for (const format of ["epub", "pdf"] as const) {
    const file = files.find((f) => {
      const name = first(f.name).toLowerCase();
      const kind = first(f.format);
      if (f.private === true || f.private === "true") return false;
      return format === "epub"
        ? name.endsWith(".epub")
        : name.endsWith(".pdf") && /pdf/i.test(kind);
    });
    if (!file) continue;
    const path = first(file.name).split("/").map(encodeURIComponent).join("/");
    const size = Number(first(file.size));
    found.push({
      format,
      url: `${SITE}/download/${encodeURIComponent(id)}/${path}`,
      ...(size > 0 ? { size } : {}),
      ...(first(file.sha1) ? { sha1: first(file.sha1) } : {}),
    });
  }
  return found;
}

export async function searchArchive(net: Net, words: string, page = 1): Promise<Listing[]> {
  return readResults(await net.text(searchUrl(words, page)));
}

export async function archiveFiles(net: Net, id: string): Promise<Download[]> {
  return readFiles(id, await net.text(`${SITE}/metadata/${encodeURIComponent(id)}/files`));
}
