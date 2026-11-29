import type { Block, Book } from "../content/schema";

interface Props {
  book: Book;
  onBack: () => void;
}

/**
 * The book reader (SVTOB-82). Shows the book's chapters in order, each page's blocks as
 * readable text, and the licence and authorship on the last section.
 */
export function BookView({ book, onBack }: Props) {
  return (
    <article className="book" aria-labelledby="book-title">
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

      {book.chapters.map((chapter, index) => (
        <section key={chapter.id} className="book__chapter" aria-labelledby={chapter.id}>
          <h2 id={chapter.id} className="floor__heading">
            {index + 1}. {chapter.title}
          </h2>
          {chapter.pages.map((page) => (
            <div key={page.id} className="book__page">
              {page.blocks.map((block, i) => (
                <BlockView key={i} block={block} />
              ))}
            </div>
          ))}
        </section>
      ))}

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

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "heading":
      return <h3 className="book__heading">{block.text}</h3>;
    case "paragraph":
      return <p className="book__para">{block.text}</p>;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className="book__list">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </Tag>
      );
    }
    case "warning":
      return (
        <p className={`book__warning book__warning--${block.level}`} role="note">
          {block.level === "danger" ? "Danger: " : "Caution: "}
          {block.text}
        </p>
      );
    case "historical-note":
      return (
        <p className="book__historical" role="note">
          Historical method, not modern safe practice. {block.text}
        </p>
      );
    case "steps":
      return (
        <ol className="book__list">
          {block.steps.map((step, i) => (
            <li key={i}>
              <strong>{step.title}</strong>
              {step.detail ? ` ${step.detail}` : ""}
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
