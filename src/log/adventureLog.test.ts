import {
  appendEntry,
  loadLog,
  MAX_ENTRIES,
  newestFirst,
  saveLog,
  type LogEntry,
} from "./adventureLog";

const at = "2026-11-29T10:00:00.000Z";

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

describe("adventure log", () => {
  it("records searches and visits in order", () => {
    let log: LogEntry[] = [];
    log = appendEntry(log, { type: "search", query: "bronze", hits: 3, at });
    log = appendEntry(log, { type: "visit", place: "floor:floor_05", label: "Metallurgy", at });
    expect(log.map((e) => e.type)).toEqual(["search", "visit"]);
  });

  it("does not record a blank search", () => {
    expect(appendEntry([], { type: "search", query: "  ", hits: 0, at })).toEqual([]);
  });

  it("keeps only the most recent entries", () => {
    let log: LogEntry[] = [];
    for (let i = 0; i < MAX_ENTRIES + 5; i++) {
      log = appendEntry(log, { type: "search", query: "q" + i, hits: 1, at });
    }
    expect(log).toHaveLength(MAX_ENTRIES);
    expect(log[0]).toMatchObject({ query: "q5" });
  });

  it("shows the newest first", () => {
    const log: LogEntry[] = [
      { type: "search", query: "a", hits: 1, at },
      { type: "search", query: "b", hits: 1, at },
    ];
    expect(newestFirst(log).map((e) => (e.type === "search" ? e.query : ""))).toEqual(["b", "a"]);
  });

  it("round-trips through storage and drops malformed entries", () => {
    const storage = memoryStorage();
    saveLog([{ type: "search", query: "kept", hits: 2, at }], storage);
    storage.setItem(
      "tob.adventure.v1",
      JSON.stringify([{ type: "search", query: "kept", hits: 2, at }, { type: "x" }]),
    );
    expect(loadLog(storage)).toHaveLength(1);
  });

  it("survives unavailable storage", () => {
    expect(loadLog(undefined)).toEqual([]);
    expect(() => saveLog([], undefined)).not.toThrow();
  });
});
