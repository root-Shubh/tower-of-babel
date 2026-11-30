import { useMemo } from "react";
import type { Block, Book } from "../content/schema";
import { Diagram } from "./Diagram";
import { Illustration } from "./Illustration";
import { blockTexts, type LinkGraph, ownPlaces, type Part } from "../links/graph";
import { TextSize, useTextSize } from "../reader/textSize";

interface Props {
  book: Book;
  graph: LinkGraph;
  onBack: () => void;
  onOpen: (place: string) => void;
  /** Whether the book is saved for later, and how to change that (SVTOB-94). */
  saved?: { is: boolean; onToggle: () => void };
  /** Place on the rebuild path (SVTOB-89). */
  progress?: {
    done: boolean;
    onToggle: () => void;
    previous?: Book;
    next?: Book;
  };
}

/** Linked text for each paragraph and list item, keyed by its position in the book. */
type Linked = Map<string, Part[]>;

/**
 * The book reader (SVTOB-82). Shows the book's chapters in order, each page's blocks as
 * readable text, and the licence and authorship on the last section.
 */
export function BookView({ book, graph, onBack, onOpen, progress, saved }: Props) {
  const text = useTextSize();
  // Only the first mention of each place in a book becomes a link, as in a wiki.
  const linked = useMemo(() => {
    const result: Linked = new Map();
    const used = ownPlaces({ id: book.subjectId, floorId: book.floorId });
    for (const chapter of book.chapters) {
      for (const page of chapter.pages) {
        page.blocks.forEach((block, i) => {
          blockTexts(block).forEach((text, j) => {
            result.set(`${page.id}:${i}:${j}`, graph.linkText(text, used));
          });
        });
      }
    }
    return result;
  }, [book, graph]);

  return (
    <article className={"book " + text.className} aria-labelledby="book-title">
      <button type="button" className="text-action" onClick={onBack}>
        ← Back
      </button>
      <p className="floor__kicker">
        {book.shelf} · {book.readingMinutes} min · {book.difficulty}
      </p>
      <h1 id="book-title" className="floor__title">
        {book.title}
      </h1>
      <p className="floor__context">{book.description}</p>
      <div className="book__tools">
        <TextSize size={text.size} change={text.change} />
        {saved ? (
          <button
            type="button"
            className="shelves__mode"
            aria-pressed={saved.is}
            onClick={saved.onToggle}
          >
            {saved.is ? "★ Saved" : "☆ Save for later"}
          </button>
        ) : null}
      </div>

      {book.chapters.map((chapter, index) => (
        <section key={chapter.id} className="book__chapter" aria-labelledby={chapter.id}>
          <h2 id={chapter.id} className="floor__heading">
            {index + 1}. {chapter.title}
          </h2>
          {chapter.pages.map((page) => (
            <div key={page.id} className="book__page">
              {page.blocks.map((block, i) => (
                <BlockView
                  key={i}
                  block={block}
                  text={(j) => (
                    <LinkedText parts={linked.get(`${page.id}:${i}:${j}`) ?? []} onOpen={onOpen} />
                  )}
                />
              ))}
            </div>
          ))}
        </section>
      ))}

      {progress ? (
        <nav className="path-nav" aria-label="Rebuild path">
          <button
            type="button"
            className="primary-action"
            aria-pressed={progress.done}
            onClick={progress.onToggle}
          >
            {progress.done ? "✓ Done (tap to undo)" : "Mark as done"}
          </button>
          {progress.next ? (
            <button
              type="button"
              className="path-nav__step"
              onClick={() => onOpen("book:" + progress.next!.id)}
            >
              Next: {progress.next.title}
            </button>
          ) : null}
          {progress.previous ? (
            <button
              type="button"
              className="path-nav__step"
              onClick={() => onOpen("book:" + progress.previous!.id)}
            >
              Previous: {progress.previous.title}
            </button>
          ) : null}
        </nav>
      ) : null}

      <footer className="book__colophon">
        <p>
          Written by {book.editorial.authors.join(", ")}
          {book.editorial.revised ? `, revised ${book.editorial.revised}` : ""}.
        </p>
        <p>Licence: {book.license.name}.</p>
      </footer>
    </article>
  );
}

function LinkedText({ parts, onOpen }: { parts: Part[]; onOpen: (place: string) => void }) {
  return (
    <>
      {parts.map((part, i) =>
        part.target ? (
          <button key={i} type="button" className="wiki-link" onClick={() => onOpen(part.target!)}>
            {part.text}
          </button>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

function BlockView({ block, text }: { block: Block; text: (item: number) => React.ReactNode }) {
  switch (block.kind) {
    case "diagram":
      return <Diagram block={block} />;
    case "illustration":
      return <Illustration block={block} />;
    case "heading":
      return <h3 className="book__heading">{block.text}</h3>;
    case "paragraph":
      return <p className="book__para">{text(0)}</p>;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className="book__list">
          {block.items.map((_, i) => (
            <li key={i}>{text(i)}</li>
          ))}
        </Tag>
      );
    }
    case "warning":
      return (
        <p className={`book__warning book__warning--${block.level}`} role="note">
          {block.level === "danger" ? "Danger: " : "Caution: "}
          {text(0)}
        </p>
      );
    case "historical-note":
      return (
        <p className="book__historical" role="note">
          Historical method, not modern safe practice. {text(0)}
        </p>
      );
    case "steps":
      return (
        <ol className="book__list">
          {block.steps.map((step, i) => (
            <li key={i}>
              <strong>{step.title}</strong>
              {step.detail ? " " : ""}
              {step.detail ? text(i) : null}
            </li>
          ))}
        </ol>
      );
    case "timeline":
      return (
        <dl className="book__timeline">
          {block.events.map((event, i) => (
            <div key={i}>
              <dt>{event.date}</dt>
              <dd>{event.label}</dd>
            </div>
          ))}
        </dl>
      );
    case "table":
      return (
        <div className="book__table-wrap">
          <table>
            {block.caption ? <caption>{block.caption}</caption> : null}
            <thead>
              <tr>
                {block.columns.map((c, i) => (
                  <th key={i}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "media":
    case "reference":
      return null;
  }
}
