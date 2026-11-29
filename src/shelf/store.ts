import type { Imported } from "./importFile";
import type { OwnContent, OwnMeta } from "./types";

/**
 * Where the explorer's own books live: IndexedDB, which holds large files on the device.
 * Each book is three records (details, readable content, original file) written together,
 * so a half-added book can never appear on the shelf.
 */
const NAME = "tob.library";
const STORES = ["meta", "content", "file"] as const;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      for (const store of STORES) request.result.createObjectStore(store);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  stores: readonly string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction([...stores], mode);
      const request = work(transaction);
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function listBooks(): Promise<OwnMeta[]> {
  const books = await run<OwnMeta[]>(["meta"], "readonly", (t) => t.objectStore("meta").getAll());
  return (books ?? []).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function addBook({ meta, content, file }: Imported): Promise<void> {
  // Asks the system not to clear the library when space runs low.
  await navigator.storage?.persist?.().catch(() => false);
  await run(STORES, "readwrite", (t) => {
    t.objectStore("meta").put(meta, meta.id);
    t.objectStore("content").put(content, meta.id);
    t.objectStore("file").put(file, meta.id);
  });
}

export function getContent(id: string): Promise<OwnContent | undefined> {
  return run<OwnContent>(["content"], "readonly", (t) => t.objectStore("content").get(id));
}

export function getFile(id: string): Promise<Uint8Array | undefined> {
  return run<Uint8Array>(["file"], "readonly", (t) => t.objectStore("file").get(id));
}

export async function saveMeta(meta: OwnMeta): Promise<void> {
  await run(["meta"], "readwrite", (t) => void t.objectStore("meta").put(meta, meta.id));
}

export async function removeBook(id: string): Promise<void> {
  await run(STORES, "readwrite", (t) => {
    for (const store of STORES) t.objectStore(store).delete(id);
  });
}
