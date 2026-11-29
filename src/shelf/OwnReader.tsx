import { useEffect, useMemo, useRef, useState } from "react";
import { TextSize, useTextSize } from "../reader/textSize";
import { getContent, getFile } from "./store";
import type { OwnBlock, OwnContent, OwnMeta } from "./types";
import { PdfPage } from "./PdfPage";

interface Props {
  book: OwnMeta;
  onBack: () => void;
  onPosition: (position: number) => void;
}

/** Reads one of the explorer's own books, one chapter or page at a time (SVTOB-91). */
export function OwnReader({ book, onBack, onPosition }: Props) {
  const [loaded, setLoaded] = useState<{ content: OwnContent; file?: Uint8Array } | "missing">();
  const top = useRef<HTMLElement>(null);
  const position = Math.min(book.position, Math.max(0, book.length - 1));
  const pdf = book.format === "pdf";
  const text = useTextSize();

  useEffect(() => {
    let current = true;
    void (async () => {
      const content = await getContent(book.id);
      const file = pdf ? await getFile(book.id) : undefined;
      if (current) setLoaded(content ? { content, file } : "missing");
    })().catch(() => current && setLoaded("missing"));
    return () => {
      current = false;
    };
  }, [book.id, pdf]);

  const go = (next: number) => {
    onPosition(Math.max(0, Math.min(book.length - 1, next)));
    top.current?.scrollIntoView?.();
  };

  const unit = pdf ? "Page" : "Chapter";
  const turner = (
    <nav className="turner" aria-label={`${unit} controls`}>
      <button
        type="button"
        className="turner__button"
        disabled={position === 0}
        onClick={() => go(position - 1)}
      >
        Previous
      </button>
      <label className="turner__jump">
        {unit}
        <select value={position} onChange={(event) => go(Number(event.target.value))}>
          {Array.from({ length: book.length }, (_, i) => (
            <option key={i} value={i}>
              {chapterTitle(loaded, i) ?? i + 1}
            </option>
          ))}
        </select>
        of {book.length}
      </label>
      <button
        type="button"
        className="turner__button"
        disabled={position >= book.length - 1}
        onClick={() => go(position + 1)}
      >
        Next
      </button>
    </nav>
  );

  return (
    <article className={"book own " + text.className} aria-labelledby="own-title" ref={top}>
      <button type="button" className="text-action" onClick={onBack}>
        ← Back
      </button>
      <p className="floor__kicker">Your bookshelf · {book.format.toUpperCase()}</p>
      {book.source ? <p className="online__source">From {book.source}</p> : null}
      <h1 id="own-title" className="floor__title">
        {book.title}
      </h1>
      {book.author ? <p className="floor__context">{book.author}</p> : null}

      {loaded === undefined ? <p role="status">Opening…</p> : null}
      {loaded === "missing" ? (
        <p className="floor__note">This book could not be opened. Remove it and add it again.</p>
      ) : null}
      {loaded && loaded !== "missing" ? (
        <>
          {pdf ? null : (
            <div className="book__tools">
              <TextSize size={text.size} change={text.change} />
            </div>
          )}
          {turner}
          {pdf ? (
            loaded.file ? (
              <PdfPage file={loaded.file} page={position + 1} />
            ) : null
          ) : (
            <Chapter content={loaded.content} index={position} />
          )}
          {turner}
        </>
      ) : null}
    </article>
  );
}

function chapterTitle(
  loaded: { content: OwnContent } | "missing" | undefined,
  index: number,
): string | undefined {
  if (!loaded || loaded === "missing") return undefined;
  const title = loaded.content.chapters[index]?.title;
  return title ? `${index + 1}. ${title.slice(0, 60)}` : undefined;
}

function Chapter({ content, index }: { content: OwnContent; index: number }) {
  const chapter = content.chapters[index];
  // Pictures are held as local object addresses for as long as the chapter is shown.
  const pictures = useMemo(() => {
    const map = new Map<string, string>();
    for (const block of chapter?.blocks ?? []) {
      if (block.kind !== "image" || typeof URL.createObjectURL !== "function") continue;
      const image = content.images[block.image];
      if (image) {
        const blob = new Blob([image.data.slice()], { type: image.type });
        map.set(block.image, URL.createObjectURL(blob));
      }
    }
    return map;
  }, [chapter, content]);
  useEffect(() => () => pictures.forEach((url) => URL.revokeObjectURL(url)), [pictures]);

  return (
    <div className="own__chapter">
      {group(chapter?.blocks ?? []).map((entry, i) => {
        if (Array.isArray(entry)) {
          return (
            <ul key={i} className="book__list">
              {entry.map((item, j) => (
                <li key={j}>{item}</li>
              ))}
            </ul>
          );
        }
        if (entry.kind === "heading")
          return (
            <h2 key={i} className="floor__heading">
              {entry.text}
            </h2>
          );
        if (entry.kind === "code")
          return (
            <pre key={i} className="own__code">
              {entry.text}
            </pre>
          );
        if (entry.kind === "image") {
          return (
            <img key={i} className="own__image" src={pictures.get(entry.image)} alt={entry.alt} />
          );
        }
        return (
          <p key={i} className="book__para">
            {entry.text}
          </p>
        );
      })}
    </div>
  );
}

/** Gathers neighbouring list items into one list. */
function group(blocks: OwnBlock[]): Array<Exclude<OwnBlock, { kind: "item" }> | string[]> {
  const result: Array<Exclude<OwnBlock, { kind: "item" }> | string[]> = [];
  for (const block of blocks) {
    if (block.kind !== "item") {
      result.push(block);
      continue;
    }
    const last = result[result.length - 1];
    if (Array.isArray(last)) last.push(block.text);
    else result.push([block.text]);
  }
  return result;
}
