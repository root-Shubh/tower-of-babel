/** Guides put aside to read later (SVTOB-94), newest first. */
const KEY = "tob.saved.v1";

export function loadSaved(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function toggleSaved(saved: readonly string[], bookId: string): string[] {
  return saved.includes(bookId) ? saved.filter((id) => id !== bookId) : [bookId, ...saved];
}

export function storeSaved(saved: readonly string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Kept until the app closes.
  }
}
