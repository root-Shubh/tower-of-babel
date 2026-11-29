import { addNote, deleteNote, editNote, loadNotes, notesFor, saveNotes, type Note } from "./notes";

const now = new Date("2026-11-29T10:00:00.000Z");
const later = new Date("2026-11-29T11:00:00.000Z");
let counter = 0;
const newId = () => `note-${++counter}`;

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  } as Storage;
}

describe("notes", () => {
  it("adds a note to a floor, subject or book and trims it", () => {
    const notes = addNote(
      [],
      { kind: "book", id: "f01_water_foundations" },
      "  Boil for a minute.  ",
      now,
      newId,
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      targetKind: "book",
      targetId: "f01_water_foundations",
      body: "Boil for a minute.",
    });
  });

  it("refuses a blank note", () => {
    expect(addNote([], { kind: "floor", id: "floor_01" }, "   ", now, newId)).toEqual([]);
  });

  it("edits text and records the time of the edit", () => {
    const [note] = addNote([], { kind: "floor", id: "floor_01" }, "first", now, newId);
    const edited = editNote([note!], note!.id, "second", later);
    expect(edited[0]).toMatchObject({
      body: "second",
      createdAt: now.toISOString(),
      updatedAt: later.toISOString(),
    });
  });

  it("deletes a note when it is edited to blank", () => {
    const [note] = addNote([], { kind: "floor", id: "floor_01" }, "text", now, newId);
    expect(editNote([note!], note!.id, "  ", later)).toEqual([]);
  });

  it("deletes a note by id", () => {
    const notes = addNote([], { kind: "floor", id: "floor_01" }, "a", now, newId);
    expect(deleteNote(notes, notes[0]!.id)).toEqual([]);
  });

  it("lists only the notes for the item on screen, newest first", () => {
    let notes: Note[] = [];
    notes = addNote(notes, { kind: "subject", id: "f01_water" }, "old", now, newId);
    notes = addNote(notes, { kind: "subject", id: "f01_water" }, "new", later, newId);
    notes = addNote(notes, { kind: "subject", id: "f01_shelter" }, "other", later, newId);
    const mine = notesFor(notes, { kind: "subject", id: "f01_water" });
    expect(mine.map((n) => n.body)).toEqual(["new", "old"]);
  });

  it("keeps a note apart when a floor and a subject share an id", () => {
    const notes = addNote([], { kind: "floor", id: "x" }, "floor note", now, newId);
    expect(notesFor(notes, { kind: "subject", id: "x" })).toEqual([]);
  });

  it("round-trips through storage and drops malformed entries", () => {
    const storage = memoryStorage();
    const notes = addNote([], { kind: "book", id: "b" }, "kept", now, newId);
    saveNotes(notes, storage);
    storage.setItem("tob.notes.v1", JSON.stringify([...notes, { id: 3, body: 7 }]));
    expect(loadNotes(storage).map((n) => n.body)).toEqual(["kept"]);
  });

  it("survives unavailable storage", () => {
    expect(loadNotes(undefined)).toEqual([]);
    expect(() => saveNotes([], undefined)).not.toThrow();
  });
});
