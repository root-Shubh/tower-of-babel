/**
 * The adventure log (SVTOB-79, shown on the Home Base by SVTOB-85): every search the
 * explorer makes, and every place they open, in the order it happened. User data only.
 *
 * Interim store: localStorage, like notes. Storage can be unavailable, so every access is
 * guarded and the app keeps working without it. The log keeps the most recent entries.
 */

export type LogEntry =
  | { type: "search"; query: string; hits: number; at: string }
  | { type: "visit"; place: string; label: string; at: string };

export const MAX_ENTRIES = 500;
const KEY = "tob.adventure.v1";

export function loadLog(storage: Storage | undefined = safeStorage()): LogEntry[] {
  try {
    const raw = storage?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
  } catch {
    return [];
  }
}

export function saveLog(entries: LogEntry[], storage: Storage | undefined = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Not persisted this time; the in-memory log still shows the adventure.
  }
}

/** Appends an entry, dropping the oldest once the log is full. Blank searches are not logged. */
export function appendEntry(entries: LogEntry[], entry: LogEntry): LogEntry[] {
  if (entry.type === "search" && entry.query.trim() === "") return entries;
  const next = [...entries, entry];
  return next.length > MAX_ENTRIES ? next.slice(next.length - MAX_ENTRIES) : next;
}

/** Newest first, for display. */
export function newestFirst(entries: LogEntry[]): LogEntry[] {
  return [...entries].reverse();
}

function isEntry(value: unknown): value is LogEntry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  if (typeof e.at !== "string") return false;
  if (e.type === "search") return typeof e.query === "string" && typeof e.hits === "number";
  if (e.type === "visit") return typeof e.place === "string" && typeof e.label === "string";
  return false;
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
