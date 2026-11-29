/** Addresses of catalogues the explorer has added (SVTOB-98). */
const KEY = "tob.catalogs.v1";
const KEEP = 20;

export function loadCatalogs(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function storeCatalogs(catalogs: readonly string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(catalogs.slice(0, KEEP)));
  } catch {
    // Kept until the app closes.
  }
}
