import { useState } from "react";
import { type Note, type NoteTargetKind, notesFor } from "./notes";

interface Props {
  kind: NoteTargetKind;
  targetId: string;
  notes: Note[];
  onAdd: (body: string) => void;
  onEdit: (id: string, body: string) => void;
  onDelete: (id: string) => void;
}

/**
 * Notes on one floor, subject or book (SVTOB-84). The explorer writes, edits and deletes
 * their own notes here; the library content is never changed.
 */
export function NotesPanel({ kind, targetId, notes, onAdd, onEdit, onDelete }: Props) {
  const mine = notesFor(notes, { kind, id: targetId });
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  return (
    <section className="notes" aria-labelledby={`notes-${kind}-${targetId}`}>
      <h2 id={`notes-${kind}-${targetId}`} className="floor__heading">
        Your notes
      </h2>

      <form
        className="notes__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim() === "") return;
          onAdd(draft);
          setDraft("");
        }}
      >
        <label className="notes__label" htmlFor={`note-draft-${targetId}`}>
          Write a note
        </label>
        <textarea
          id={`note-draft-${targetId}`}
          className="notes__input"
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="primary-action" disabled={draft.trim() === ""}>
          Save note
        </button>
      </form>

      {mine.length === 0 ? <p className="floor__note">No notes here yet.</p> : null}

      <ul className="notes__list">
        {mine.map((note) => (
          <li key={note.id} className="notes__item">
            {editing === note.id ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  onEdit(note.id, editDraft);
                  setEditing(null);
                }}
              >
                <label className="notes__label" htmlFor={`note-edit-${note.id}`}>
                  Edit note
                </label>
                <textarea
                  id={`note-edit-${note.id}`}
                  className="notes__input"
                  rows={3}
                  value={editDraft}
                  onChange={(event) => setEditDraft(event.target.value)}
                />
                <div className="notes__actions">
                  <button type="submit" className="primary-action">
                    Save changes
                  </button>
                  <button type="button" className="text-action" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p className="notes__body">{note.body}</p>
                <p className="notes__meta">
                  Written {formatWhen(note.createdAt)}
                  {note.updatedAt !== note.createdAt
                    ? `, edited ${formatWhen(note.updatedAt)}`
                    : ""}
                </p>
                <div className="notes__actions">
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => {
                      setEditing(note.id);
                      setEditDraft(note.body);
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" className="text-action" onClick={() => onDelete(note.id)}>
                    Delete
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}
