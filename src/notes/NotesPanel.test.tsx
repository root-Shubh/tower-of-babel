import { fireEvent, render, screen } from "@testing-library/react";
import { addNote, type Note } from "./notes";
import { NotesPanel } from "./NotesPanel";

describe("NotesPanel", () => {
  it("saves a typed note through onAdd and clears the box", () => {
    const added: string[] = [];
    render(
      <NotesPanel
        kind="book"
        targetId="b1"
        notes={[]}
        onAdd={(b) => added.push(b)}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Write a note"), { target: { value: "remember this" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(added).toEqual(["remember this"]);
    expect(screen.getByLabelText("Write a note")).toHaveValue("");
  });

  it("shows only this item's notes and deletes one", () => {
    const notes: Note[] = addNote(
      [],
      { kind: "book", id: "b1" },
      "on this book",
      new Date(),
      () => "n1",
    );
    const deleted: string[] = [];
    render(
      <NotesPanel
        kind="book"
        targetId="b1"
        notes={notes}
        onAdd={() => {}}
        onEdit={() => {}}
        onDelete={(id) => deleted.push(id)}
      />,
    );
    expect(screen.getByText("on this book")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleted).toEqual(["n1"]);
  });

  it("edits a note in place", () => {
    const notes = addNote([], { kind: "book", id: "b1" }, "old text", new Date(), () => "n1");
    const edits: Array<[string, string]> = [];
    render(
      <NotesPanel
        kind="book"
        targetId="b1"
        notes={notes}
        onAdd={() => {}}
        onEdit={(id, b) => edits.push([id, b])}
        onDelete={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Edit note"), { target: { value: "new text" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(edits).toEqual([["n1", "new text"]]);
  });
});
