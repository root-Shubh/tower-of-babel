/**
 * Personal notes (SVTOB-84). A note belongs to the explorer, not to the library: it is
 * attached to a floor, subject or book by id, and it never changes content.
 *
 * Interim store: the WebView's localStorage, like visited floors. It moves to the user
 * database with SVTOB-15; this interface stays the same. Storage can be unavailable, so
 * every access is guarded and the app keeps working without it.
 */

export type NoteTargetKind = "floor" | "subject" | "book";

export interface Note {
  id: string;
  targetKind: NoteTargetKind;
  targetId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

const KEY = "tob.notes.v1";

export function loadNotes(storage: Storage | undefined = safeStorage()): Note[] {
  try {
    const raw = storage?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isNote) : [];
  } catch {
    return [];
  }
}

export function saveNotes(notes: Note[], storage: Storage | undefined = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(notes));
  } catch {
    // Not persisted this time; the in-memory list still drives the screen.
  }
}

/** Adds a note. Blank notes are refused, so an empty note never appears in a list. */
export function addNote(
  notes: Note[],
  target: { kind: NoteTargetKind; id: string },
  body: string,
  now: Date = new Date(),
  newId: () => string = defaultId,
): Note[] {
  const text = body.trim();
  if (text === "") return notes;
  const stamp = now.toISOString();
  return [
    ...notes,
    {
      id: newId(),
      targetKind: target.kind,
      targetId: target.id,
      body: text,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];
}

/** Changes a note's text. A blank edit deletes the note, so no empty note is kept. */
export function editNote(notes: Note[], id: string, body: string, now: Date = new Date()): Note[] {
  const text = body.trim();
  if (text === "") return deleteNote(notes, id);
  return notes.map((n) =>
    n.id === id && n.body !== text ? { ...n, body: text, updatedAt: now.toISOString() } : n,
  );
}

export function deleteNote(notes: Note[], id: string): Note[] {
  return notes.filter((n) => n.id !== id);
}

/** Notes on one floor, subject or book, newest first. */
export function notesFor(notes: Note[], target: { kind: NoteTargetKind; id: string }): Note[] {
  return notes
    .filter((n) => n.targetKind === target.kind && n.targetId === target.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function isNote(value: unknown): value is Note {
  if (typeof value !== "object" || value === null) return false;
  const n = value as Record<string, unknown>;
  return (
    typeof n.id === "string" &&
    (n.targetKind === "floor" || n.targetKind === "subject" || n.targetKind === "book") &&
    typeof n.targetId === "string" &&
    typeof n.body === "string" &&
    typeof n.createdAt === "string" &&
    typeof n.updatedAt === "string"
  );
}

function defaultId(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
