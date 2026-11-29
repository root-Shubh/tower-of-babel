/** How the explorer likes to read their books (SVTOB-102). Kept on the device. */
export const THEMES = { light: "Light", sepia: "Sepia", dark: "Dark" } as const;
export const FONTS = { serif: "Book", sans: "Plain" } as const;
export const SPACINGS = { tight: "Close", normal: "Normal", loose: "Open" } as const;
export const READER_SIZES = 6;

export interface ReaderSettings {
  theme: keyof typeof THEMES;
  font: keyof typeof FONTS;
  spacing: keyof typeof SPACINGS;
  /** 0 is smallest. */
  size: number;
}

const KEY = "tob.reader.v1";

function systemTheme(): ReaderSettings["theme"] {
  return globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function defaults(): ReaderSettings {
  return { theme: systemTheme(), font: "serif", spacing: "normal", size: 2 };
}

/** Anything stored that makes no sense falls back to the default for that choice. */
export function loadSettings(): ReaderSettings {
  const base = defaults();
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<ReaderSettings>;
    return {
      theme: stored.theme && stored.theme in THEMES ? stored.theme : base.theme,
      font: stored.font && stored.font in FONTS ? stored.font : base.font,
      spacing: stored.spacing && stored.spacing in SPACINGS ? stored.spacing : base.spacing,
      size:
        Number.isInteger(stored.size) && stored.size! >= 0 && stored.size! < READER_SIZES
          ? stored.size!
          : base.size,
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Used until the app closes.
  }
}
