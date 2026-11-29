import type { ContentPack } from "../content/schema";

/**
 * Offline search for the library (SVTOB-79).
 *
 * Elasticsearch needs a server, which a phone cannot run offline, so this is an embedded
 * inverted index with the same main ideas: BM25 ranking, title boosting, prefix matching,
 * typo tolerance (one edit for words of five letters or more), facet counts by kind, and
 * a snippet for each hit. It is built once from the content pack and kept in memory.
 */

export type HitKind = "floor" | "subject" | "book" | "own";

/** One of the explorer's own books, offered to search alongside the library. */
export interface OwnText {
  id: string;
  title: string;
  text: string;
}

export interface Doc {
  kind: HitKind;
  id: string;
  title: string;
  floorId: string;
  subjectId?: string;
  bookId?: string;
  /** Searchable body text, kept for snippets. */
  text: string;
  /** Title tokens; they count for more than body text. */
  titleTokens: string[];
  length: number;
}

export interface Index {
  docs: Doc[];
  postings: Map<string, Map<number, number>>;
  averageLength: number;
}

export interface Hit {
  doc: Doc;
  score: number;
  snippet: string;
}

export interface SearchResult {
  hits: Hit[];
  facets: Record<HitKind, number>;
}

const K1 = 1.2;
const B = 0.75;
const TITLE_BOOST = 3;
const PREFIX_WEIGHT = 0.6;
const FUZZY_WEIGHT = 0.5;

export function tokenize(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1);
}

export function buildIndex(pack: ContentPack, own: readonly OwnText[] = []): Index {
  const docs: Doc[] = own.map((b) => makeDoc("own", b.id, b.title, "", b.text));

  for (const floor of pack.floors) {
    const text = [floor.era, floor.context, floor.description].join(" ");
    docs.push(makeDoc("floor", floor.id, floor.title, floor.id, text));
  }
  for (const subject of pack.subjects) {
    docs.push(
      makeDoc("subject", subject.id, subject.title, subject.floorId, subject.description, {
        subjectId: subject.id,
      }),
    );
  }
  for (const book of pack.books) {
    const parts: string[] = [book.description];
    for (const chapter of book.chapters) {
      parts.push(chapter.title);
      for (const page of chapter.pages) {
        for (const block of page.blocks) {
          if ("text" in block && block.text) parts.push(block.text);
          if ("items" in block && block.items) parts.push(block.items.join(" "));
          if (block.kind === "steps") {
            parts.push(...block.steps.map((s) => `${s.title} ${s.detail ?? ""}`));
          }
        }
      }
    }
    docs.push(
      makeDoc("book", book.id, book.title, book.floorId, parts.join(" "), {
        subjectId: book.subjectId,
        bookId: book.id,
      }),
    );
  }

  const postings = new Map<string, Map<number, number>>();
  docs.forEach((doc, index) => {
    const counts = new Map<string, number>();
    for (const token of doc.titleTokens) counts.set(token, (counts.get(token) ?? 0) + TITLE_BOOST);
    for (const token of tokenize(doc.text)) counts.set(token, (counts.get(token) ?? 0) + 1);
    for (const [term, weight] of counts) {
      let list = postings.get(term);
      if (!list) {
        list = new Map();
        postings.set(term, list);
      }
      list.set(index, weight);
    }
  });

  const total = docs.reduce((sum, d) => sum + d.length, 0);
  return { docs, postings, averageLength: docs.length ? total / docs.length : 1 };
}

function makeDoc(
  kind: HitKind,
  id: string,
  title: string,
  floorId: string,
  text: string,
  extra: { subjectId?: string; bookId?: string } = {},
): Doc {
  text = text.replace(/\[\[|\]\]/g, "");
  const titleTokens = tokenize(title);
  return {
    kind,
    id,
    title,
    floorId,
    ...extra,
    text,
    titleTokens,
    length: tokenize(text).length + titleTokens.length,
  };
}

/** Plain edit distance, used only for short lists of candidate terms. */
export function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diagonal + cost);
      diagonal = above;
    }
  }
  return prev[b.length]!;
}

/** Terms that a query token matches, with a weight: exact 1, prefix, then one-typo fuzzy. */
function matchingTerms(index: Index, token: string): Array<[string, number]> {
  const matches: Array<[string, number]> = [];
  for (const term of index.postings.keys()) {
    if (term === token) matches.push([term, 1]);
    else if (token.length >= 2 && term.startsWith(token)) matches.push([term, PREFIX_WEIGHT]);
    else if (
      token.length >= 5 &&
      Math.abs(term.length - token.length) <= 1 &&
      editDistance(term, token) <= 1
    ) {
      matches.push([term, FUZZY_WEIGHT]);
    }
  }
  return matches;
}

function bm25(index: Index, term: string, docIndex: number, weight: number): number {
  const list = index.postings.get(term);
  const tf = list?.get(docIndex) ?? 0;
  if (tf === 0) return 0;
  const n = index.docs.length;
  const df = list?.size ?? 0;
  const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
  const length = index.docs[docIndex]!.length;
  const norm = tf + K1 * (1 - B + (B * length) / index.averageLength);
  return weight * idf * ((tf * (K1 + 1)) / norm);
}

export function search(index: Index, query: string, limit = 50): SearchResult {
  const tokens = [...new Set(tokenize(query))];
  const scores = new Map<number, number>();

  for (const token of tokens) {
    // For each query word, keep the best score per document, so one word is not counted twice.
    const best = new Map<number, number>();
    for (const [term, weight] of matchingTerms(index, token)) {
      const list = index.postings.get(term);
      if (!list) continue;
      for (const docIndex of list.keys()) {
        const score = bm25(index, term, docIndex, weight);
        if (score > (best.get(docIndex) ?? 0)) best.set(docIndex, score);
      }
    }
    for (const [docIndex, score] of best) scores.set(docIndex, (scores.get(docIndex) ?? 0) + score);
  }

  const ranked = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([docIndex, score]) => {
      const doc = index.docs[docIndex]!;
      return { doc, score, snippet: snippetFor(doc.text, tokens) };
    });

  const facets: Record<HitKind, number> = { floor: 0, subject: 0, book: 0, own: 0 };
  for (const hit of ranked) facets[hit.doc.kind] += 1;
  return { hits: ranked.slice(0, limit), facets };
}

/** A short piece of body text around the first word that matches. */
export function snippetFor(text: string, tokens: string[], width = 160): string {
  const lower = text.toLowerCase();
  let at = -1;
  for (const token of tokens) {
    const found = lower.indexOf(token);
    if (found !== -1 && (at === -1 || found < at)) at = found;
  }
  if (at === -1) return text.slice(0, width).trim();
  const start = Math.max(0, at - 40);
  const piece = text.slice(start, start + width).trim();
  return (start > 0 ? "…" : "") + piece + (start + width < text.length ? "…" : "");
}
