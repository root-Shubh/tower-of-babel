import { useEffect, useMemo, useState } from "react";
import { findInBook, MOST } from "../reader/find";
import type { Highlight } from "../reader/highlights";
import type { Bookmark } from "../reader/marks";
import {
  ALIGNS,
  DIMS,
  MARGINS,
  FONTS,
  READER_SIZES,
  type ReaderSettings,
  SPACINGS,
  THEMES,
} from "../reader/settings";
import { type OutlineEntry, pdfOutline } from "./pdf";
import type { OwnContent } from "./types";

export type Jump = (position: number, to?: { offset?: number; block?: number }) => void;

/** The book's chapters, or a PDF's own table of contents and a page number box. */
export function Contents(props: {
  content: OwnContent;
  file?: Uint8Array;
  length: number;
  position: number;
  onJump: Jump;
}) {
  const { content, file, length, position, onJump } = props;
  const [outline, setOutline] = useState<OutlineEntry[]>();
  const [wanted, setWanted] = useState("");

  useEffect(() => {
    if (!file) return;
    let current = true;
    pdfOutline(file).then(
      (found) => current && setOutline(found),
      () => current && setOutline([]),
    );
    return () => {
      current = false;
    };
  }, [file]);

  const entries: OutlineEntry[] = file
    ? (outline ?? [])
    : content.chapters.map((chapter, i) => ({
        title: chapter.title || `Chapter ${i + 1}`,
        position: i,
        depth: 0,
      }));

  return (
    <>
      {file ? (
        <form
          className="name-form"
          onSubmit={(event) => {
            event.preventDefault();
            const page = Number(wanted);
            if (page >= 1 && page <= length) onJump(Math.round(page) - 1);
          }}
        >
          <input
            className="name-form__input"
            inputMode="numeric"
            aria-label="Page number"
            placeholder={`Page 1 to ${length}`}
            value={wanted}
            onChange={(event) => setWanted(event.target.value)}
          />
          <button type="submit" className="name-form__button">
            Go
          </button>
        </form>
      ) : null}
      {file && outline === undefined ? <p role="status">Reading the contents…</p> : null}
      {file && outline?.length === 0 ? (
        <p className="card__empty">This PDF has no table of contents.</p>
      ) : null}
      <ol className="reader__list">
        {entries.map((entry, i) => (
          <li key={i}>
            <button
              type="button"
              className="reader__entry"
              style={{ paddingInlineStart: `${12 + entry.depth * 18}px` }}
              aria-current={!file && entry.position === position ? "true" : undefined}
              onClick={() => onJump(entry.position)}
            >
              {entry.title}
              {file ? <span className="trail__meta"> · page {entry.position + 1}</span> : null}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

export function Find(props: {
  content: OwnContent;
  pdf: boolean;
  query: string;
  onQuery: (query: string) => void;
  onJump: Jump;
}) {
  const { content, pdf, query, onQuery, onJump } = props;
  const found = useMemo(() => findInBook(content, pdf, query), [content, pdf, query]);
  return (
    <>
      <input
        className="name-form__input reader__find"
        type="search"
        aria-label="Search in this book"
        placeholder="Search in this book"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      {query.trim().length >= 2 ? (
        <p className="card__empty" role="status">
          {found.length === 0
            ? "Not found in this book."
            : found.length === MOST
              ? `First ${MOST} places`
              : `${found.length} found`}
        </p>
      ) : null}
      <ol className="reader__list">
        {found.map((hit, i) => (
          <li key={i}>
            <button
              type="button"
              className="reader__entry"
              onClick={() => onJump(hit.position, { block: hit.block })}
            >
              <span>{hit.snippet}</span>
              <span className="trail__meta">
                {" "}
                {pdf ? "page" : "chapter"} {hit.position + 1}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

export function Marks(props: {
  marks: Bookmark[];
  onJump: Jump;
  onRemove: (mark: Bookmark) => void;
}) {
  if (!props.marks.length) {
    return <p className="card__empty">Tap ☆ at the top to mark the place you are reading.</p>;
  }
  return (
    <ol className="reader__list">
      {props.marks.map((mark) => (
        <li key={`${mark.position}:${mark.offset}`} className="saved__row">
          <button
            type="button"
            className="reader__entry"
            onClick={() => props.onJump(mark.position, { offset: mark.offset })}
          >
            {mark.label}
          </button>
          <button
            type="button"
            className="text-action"
            aria-label={`Remove bookmark ${mark.label}`}
            onClick={() => props.onRemove(mark)}
          >
            Remove
          </button>
        </li>
      ))}
    </ol>
  );
}

export function Appearance(props: {
  settings: ReaderSettings;
  onChange: (change: Partial<ReaderSettings>) => void;
  /** Set for a PDF, whose pages are enlarged instead of reflowed. */
  zoom?: { value: number; onChange: (zoom: number) => void };
}) {
  const { settings, onChange, zoom } = props;
  const choices = <K extends "theme" | "font" | "spacing" | "margin" | "align" | "dim">(
    label: string,
    key: K,
    options: Record<string, string>,
  ) => (
    <fieldset className="reader__choice">
      <legend>{label}</legend>
      {Object.entries(options).map(([value, text]) => (
        <button
          key={value}
          type="button"
          className="shelves__mode"
          aria-pressed={settings[key] === value}
          onClick={() => onChange({ [key]: value })}
        >
          {text}
        </button>
      ))}
    </fieldset>
  );
  return (
    <>
      {choices("Colours", "theme", THEMES)}
      {choices("Shade the screen", "dim", DIMS)}
      {zoom ? (
        <fieldset className="reader__choice">
          <legend>Page size (or pinch with two fingers)</legend>
          {[1, 1.5, 2, 3].map((size) => (
            <button
              key={size}
              type="button"
              className="shelves__mode"
              aria-pressed={zoom.value === size}
              onClick={() => zoom.onChange(size)}
            >
              {size === 1 ? "Fit" : `${size}×`}
            </button>
          ))}
        </fieldset>
      ) : (
        <>
          <fieldset className="reader__choice">
            <legend>Text size</legend>
            <button
              type="button"
              className="shelves__mode"
              aria-label="Smaller text"
              disabled={settings.size === 0}
              onClick={() => onChange({ size: settings.size - 1 })}
            >
              A−
            </button>
            <button
              type="button"
              className="shelves__mode"
              aria-label="Larger text"
              disabled={settings.size === READER_SIZES - 1}
              onClick={() => onChange({ size: settings.size + 1 })}
            >
              A+
            </button>
          </fieldset>
          {choices("Lettering", "font", FONTS)}
          {choices("Line spacing", "spacing", SPACINGS)}
          {choices("Margins", "margin", MARGINS)}
          {choices("Edges", "align", ALIGNS)}
        </>
      )}
    </>
  );
}

export function Highlights(props: {
  highlights: Highlight[];
  onJump: Jump;
  onRemove: (highlight: Highlight) => void;
}) {
  if (!props.highlights.length) {
    return (
      <p className="card__empty">Press and hold on words to select them, then tap Highlight.</p>
    );
  }
  return (
    <ol className="reader__list">
      {props.highlights.map((h) => (
        <li key={`${h.position}:${h.block}:${h.text}`} className="saved__row">
          <button
            type="button"
            className="reader__entry"
            onClick={() => props.onJump(h.position, { block: h.block })}
          >
            <mark>{h.text}</mark>
            <span className="trail__meta"> chapter {h.position + 1}</span>
          </button>
          <button
            type="button"
            className="text-action"
            aria-label={`Remove highlight ${h.text}`}
            onClick={() => props.onRemove(h)}
          >
            Remove
          </button>
        </li>
      ))}
    </ol>
  );
}
