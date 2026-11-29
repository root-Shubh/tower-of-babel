import type { OwnFormat, OwnMeta } from "./types";

const BADGE: Record<OwnFormat, string> = {
  epub: "EPUB",
  pdf: "PDF",
  text: "TXT",
  markdown: "MD",
  html: "HTML",
};

const SHADES = 4;
const HEIGHTS = 4;
const WIDTHS = 3;

interface Props {
  book: OwnMeta;
  onPress: () => void;
  /** Set while arranging, when pressing a spine picks it up instead of opening it. */
  selected?: boolean;
}

/**
 * A book or document seen from its spine (SVTOB-93). Colour family shows the file type;
 * shade, height and thickness come from the book's id, so each one keeps its own look.
 */
export function Spine({ book, onPress, selected }: Props) {
  const seed = hash(book.id);
  const look = [
    "spine",
    `spine--${book.format}`,
    `spine--shade${seed % SHADES}`,
    `spine--tall${(seed >>> 3) % HEIGHTS}`,
    `spine--wide${(seed >>> 6) % WIDTHS}`,
  ].join(" ");
  const read = progress(book.position, book.length);
  return (
    <button
      type="button"
      className={look}
      aria-label={`${book.title}, ${BADGE[book.format]}, ${read}`}
      aria-pressed={selected}
      onClick={onPress}
    >
      {book.position > 0 ? <span className="spine__ribbon" aria-hidden="true" /> : null}
      <span className="spine__band" aria-hidden="true" />
      <span className="spine__title">{book.title}</span>
      <span className="spine__badge" aria-hidden="true">
        {BADGE[book.format]}
      </span>
    </button>
  );
}

export function progress(position: number, length: number): string {
  if (position === 0) return "not started";
  return `${Math.round(((position + 1) / Math.max(1, length)) * 100)}% read`;
}

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  }
  return value >>> 0;
}
