import { useCallback, useEffect, useState } from "react";
import { importFile } from "./importFile";
import { addBook, getContent, listBooks, removeBook, saveMeta } from "./store";
import type { OwnMeta } from "./types";

export interface Shelf {
  books: OwnMeta[];
  /** False until the stored books have been listed. */
  ready: boolean;
  /** Name of the file being added, if one is. */
  adding: string | null;
  problems: string[];
  /** The text of every book, by id, for search. */
  texts: ReadonlyMap<string, string>;
  /** Adds the files it can read and returns the new books' ids. */
  add: (files: File[], from?: string) => Promise<string[]>;
  remove: (id: string) => Promise<void>;
  setPosition: (id: string, position: number) => void;
  loadTexts: () => Promise<void>;
}

export function useShelf(): Shelf {
  const [books, setBooks] = useState<OwnMeta[]>([]);
  const [ready, setReady] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [texts, setTexts] = useState<ReadonlyMap<string, string>>(new Map());

  const refresh = useCallback(async () => {
    try {
      setBooks(await listBooks());
    } catch {
      setProblems(["Your bookshelf could not be opened on this device."]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    // Where there is no database the shelf stays empty and the rest of the app works.
    if (typeof indexedDB === "undefined") return;
    void listBooks()
      .then(setBooks)
      .catch(() => setProblems(["Your bookshelf could not be opened on this device."]))
      .finally(() => setReady(true));
  }, []);

  const add = useCallback(
    async (files: File[], from?: string) => {
      const failed: string[] = [];
      const added: string[] = [];
      setProblems([]);
      for (const file of files) {
        setAdding(file.name);
        try {
          const book = await importFile(file);
          if (from) book.meta.source = from;
          await addBook(book);
          added.push(book.meta.id);
        } catch (error) {
          failed.push(`${file.name}: ${reason(error)}`);
        }
      }
      setAdding(null);
      await refresh();
      setProblems(failed);
      return added;
    },
    [refresh],
  );

  const remove = useCallback(
    async (id: string) => {
      await removeBook(id);
      await refresh();
    },
    [refresh],
  );

  const setPosition = useCallback((id: string, position: number) => {
    setBooks((all) =>
      all.map((book) => {
        if (book.id !== id || book.position === position) return book;
        const next = { ...book, position };
        void saveMeta(next);
        return next;
      }),
    );
  }, []);

  const loadTexts = useCallback(async () => {
    if (typeof indexedDB === "undefined") return;
    const loaded = new Map<string, string>();
    for (const book of await listBooks()) {
      const content = await getContent(book.id);
      if (!content) continue;
      const chapters = content.chapters.flatMap((c) =>
        c.blocks.map((b) => ("text" in b ? b.text : "")),
      );
      loaded.set(book.id, [...chapters, ...content.pageText].join(" "));
    }
    setTexts(loaded);
  }, []);

  return { books, ready, adding, problems, texts, add, remove, setPosition, loadTexts };
}

function reason(error: unknown): string {
  if (error instanceof Error && error.name === "QuotaExceededError") {
    return "There is not enough free space on this device.";
  }
  return error instanceof Error ? error.message : "It could not be added.";
}
