/** Passages the explorer has marked in their own books (SVTOB-104). */
export interface Highlight {
  /** Chapter, from 0. */
  position: number;
  /** Block of the chapter. */
  block: number;
  text: string;
}

const KEY = "tob.highlights.v1";
export const LONGEST = 600;

function all(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function loadHighlights(bookId: string): Highlight[] {
  const list = all()[bookId];
  return Array.isArray(list)
    ? list.filter(
        (h): h is Highlight =>
          typeof h?.position === "number" &&
          typeof h?.block === "number" &&
          typeof h?.text === "string",
      )
    : [];
}

export function saveHighlights(bookId: string, highlights: Highlight[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all(), [bookId]: highlights }));
  } catch {
    // Kept until the app closes.
  }
}

const same = (a: Highlight, b: Highlight) =>
  a.position === b.position && a.block === b.block && a.text === b.text;

export function addHighlight(list: readonly Highlight[], mark: Highlight): Highlight[] {
  const text = mark.text.trim().slice(0, LONGEST);
  if (!text) return [...list];
  const next = { ...mark, text };
  if (list.some((h) => same(h, next))) return [...list];
  return [...list, next].sort((a, b) => a.position - b.position || a.block - b.block);
}

export const removeHighlight = (list: readonly Highlight[], mark: Highlight) =>
  list.filter((h) => !same(h, mark));

/** Cuts a paragraph into plain and marked stretches; overlapping marks are joined. */
export function marked(text: string, quotes: readonly string[]): { text: string; mark: boolean }[] {
  const spans = quotes
    .map((quote) => [text.indexOf(quote), quote.length] as const)
    .filter(([at, length]) => at >= 0 && length > 0)
    .map(([at, length]) => [at, at + length] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const parts: { text: string; mark: boolean }[] = [];
  let done = 0;
  for (const [from, to] of spans) {
    if (to <= done) continue;
    const start = Math.max(from, done);
    if (start > done) parts.push({ text: text.slice(done, start), mark: false });
    const last = parts[parts.length - 1];
    if (last?.mark) last.text += text.slice(start, to);
    else parts.push({ text: text.slice(start, to), mark: true });
    done = to;
  }
  if (done < text.length) parts.push({ text: text.slice(done), mark: false });
  return parts;
}
