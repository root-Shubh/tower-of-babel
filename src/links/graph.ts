import type { Block, Book, ContentPack, Subject } from "../content/schema";
import { tokenize } from "../search";

/**
 * The web of knowledge (SVTOB-80). Like a wiki, wherever a book names another subject or
 * floor, that name becomes a link. The same links give every subject its "what links here"
 * list, and word similarity suggests related subjects on other floors, so no subject is a
 * dead end. Links are free references: they may point up or down the Tower.
 */

/** A place that can be opened: "floor:<id>", "subject:<id>" or "book:<id>". */
export type PlaceId = string;

export interface Part {
  text: string;
  target?: PlaceId;
}

export interface LinkGraph {
  /** Splits text into plain parts and links. Targets already in `used` are not linked again. */
  linkText(text: string, used: Set<PlaceId>): Part[];
  /** Places that a subject's books mention. */
  outgoing(subjectId: string): PlaceId[];
  /** Subjects whose books mention this place. */
  backlinks(place: PlaceId): string[];
  /** Subjects on other floors that use similar words, most similar first. */
  related(subjectId: string, limit?: number): string[];
}

const MIN_TITLE = 4;

export function buildLinkGraph(pack: ContentPack): LinkGraph {
  const floorNumber = new Map(pack.floors.map((f) => [f.id, f.number]));
  const subjectsById = new Map(pack.subjects.map((s) => [s.id, s]));

  // A name that appears twice points at the lowest floor that uses it. Subjects win over floors.
  const byName = new Map<string, PlaceId>();
  const ordered = [...pack.subjects].sort(
    (a, b) => floorNumber.get(a.floorId)! - floorNumber.get(b.floorId)!,
  );
  for (const s of ordered) addName(byName, s.title, "subject:" + s.id);
  for (const f of pack.floors) addName(byName, f.title, "floor:" + f.id);

  const autoNames = indexByFirstWord([...byName.keys()].filter((name) => name.includes(" ")));

  function linkText(text: string, used: Set<PlaceId>): Part[] {
    const parts: Part[] = [];
    const push = (piece: string, target?: PlaceId) => {
      const last = parts[parts.length - 1];
      if (!target && last && !last.target) last.text += piece;
      else if (piece) parts.push(target ? { text: piece, target } : { text: piece });
    };
    const link = (label: string, target: PlaceId | undefined) => {
      if (target && !used.has(target)) {
        used.add(target);
        push(label, target);
      } else push(label);
    };

    // Odd pieces are the names an author wrote as [[Name]]; even pieces are plain prose.
    text.split(/\[\[([^\]]+)\]\]/).forEach((piece, i) => {
      if (i % 2 === 1) {
        link(piece, byName.get(piece.trim().toLowerCase()));
        return;
      }
      const lower = piece.toLowerCase();
      let end = 0;
      for (const word of lower.matchAll(/[a-z0-9]+/g)) {
        if (word.index < end) continue;
        const name = autoNames
          .get(word[0])
          ?.find(
            (n) =>
              lower.startsWith(n, word.index) &&
              !/[a-z0-9]/.test(lower[word.index + n.length] ?? ""),
          );
        const target = name ? byName.get(name) : undefined;
        if (!name || !target || used.has(target)) continue;
        push(piece.slice(end, word.index));
        end = word.index + name.length;
        link(piece.slice(word.index, end), target);
      }
      push(piece.slice(end));
    });
    return parts.length ? parts : [{ text: "" }];
  }

  const booksBySubject = new Map<string, Book[]>();
  for (const book of pack.books) {
    const list = booksBySubject.get(book.subjectId) ?? [];
    list.push(book);
    booksBySubject.set(book.subjectId, list);
  }

  const out = new Map<string, PlaceId[]>();
  const back = new Map<PlaceId, string[]>();
  for (const subject of pack.subjects) {
    const used = ownPlaces(subject);
    const found: PlaceId[] = [];
    for (const book of booksBySubject.get(subject.id) ?? []) {
      for (const text of linkableTexts(book)) {
        for (const part of linkText(text, used)) if (part.target) found.push(part.target);
      }
    }
    out.set(subject.id, found);
    for (const target of found) {
      const list = back.get(target) ?? [];
      list.push(subject.id);
      back.set(target, list);
    }
  }

  let vectors: Map<string, Map<string, number>> | null = null;
  function related(subjectId: string, limit = 4): string[] {
    vectors ??= buildVectors(pack, booksBySubject);
    const mine = vectors.get(subjectId);
    const floorId = subjectsById.get(subjectId)?.floorId;
    if (!mine) return [];
    const scored: Array<[string, number]> = [];
    for (const [id, other] of vectors) {
      if (subjectsById.get(id)!.floorId === floorId) continue;
      let dot = 0;
      for (const [term, weight] of mine) dot += weight * (other.get(term) ?? 0);
      if (dot > 0) scored.push([id, dot]);
    }
    return scored
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id);
  }

  return {
    linkText,
    outgoing: (subjectId) => out.get(subjectId) ?? [],
    backlinks: (place) => back.get(place) ?? [],
    related,
  };
}

/** A subject never links to itself or to the floor it already stands on. */
export function ownPlaces(subject: Pick<Subject, "id" | "floorId">): Set<PlaceId> {
  return new Set(["subject:" + subject.id, "floor:" + subject.floorId]);
}

/** Names grouped by their first word, longest first, so matching stays fast. */
function indexByFirstWord(names: string[]): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const name of names.sort((a, b) => b.length - a.length)) {
    const first = /[a-z0-9]+/.exec(name)?.[0];
    if (!first) continue;
    const list = index.get(first) ?? [];
    list.push(name);
    index.set(first, list);
  }
  return index;
}

/** The strings in a book that can carry links, in reading order. */
export function linkableTexts(book: Book): string[] {
  return book.chapters.flatMap((c) => c.pages.flatMap((p) => p.blocks.flatMap(blockTexts)));
}

export function blockTexts(block: Block): string[] {
  switch (block.kind) {
    case "paragraph":
    case "warning":
    case "historical-note":
      return [block.text];
    case "list":
      return block.items;
    case "steps":
      return block.steps.map((s) => s.detail ?? "");
    default:
      return [];
  }
}

/** Text with the [[ ]] around authored link names removed. */
export function plainText(text: string): string {
  return text.replace(/\[\[([^\]]+)\]\]/g, "$1");
}

function addName(map: Map<string, PlaceId>, title: string, place: PlaceId) {
  const name = title.trim().toLowerCase();
  if (name.length >= MIN_TITLE && !map.has(name)) map.set(name, place);
}

/** One normalised tf-idf vector per subject, keeping only its most telling words. */
function buildVectors(pack: ContentPack, books: Map<string, Book[]>) {
  const counts = new Map<string, Map<string, number>>();
  const documents = new Map<string, number>();
  for (const subject of pack.subjects) {
    const text = [
      subject.title,
      subject.description,
      ...(books.get(subject.id) ?? []).flatMap(linkableTexts),
    ].join(" ");
    const tf = new Map<string, number>();
    for (const token of tokenize(text)) {
      if (token.length > 3) tf.set(token, (tf.get(token) ?? 0) + 1);
    }
    counts.set(subject.id, tf);
    for (const term of tf.keys()) documents.set(term, (documents.get(term) ?? 0) + 1);
  }

  const total = pack.subjects.length;
  const vectors = new Map<string, Map<string, number>>();
  for (const [id, tf] of counts) {
    const weighted = [...tf]
      .map(([term, n]) => [term, n * Math.log(total / documents.get(term)!)] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 60);
    const length = Math.hypot(...weighted.map(([, w]) => w)) || 1;
    vectors.set(id, new Map(weighted.map(([term, w]) => [term, w / length])));
  }
  return vectors;
}
