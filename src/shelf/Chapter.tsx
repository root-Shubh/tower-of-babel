import { useEffect, useMemo } from "react";
import { type Highlight, marked } from "../reader/highlights";
import { Zoomable } from "../reader/ZoomView";
import type { OwnBlock, OwnContent } from "./types";

/** One chapter of a book that reflows to the screen: text, lists, code and pictures. */
export function Chapter({
  content,
  index,
  highlights = [],
}: {
  content: OwnContent;
  index: number;
  highlights?: readonly Highlight[];
}) {
  // The words of a block, with the explorer's highlights marked.
  const lit = (text: string, block: number) => {
    const quotes = highlights.filter((h) => h.position === index && h.block === block);
    if (!quotes.length) return text;
    return marked(
      text,
      quotes.map((h) => h.text),
    ).map((part, i) => (part.mark ? <mark key={i}>{part.text}</mark> : part.text));
  };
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
      {group(chapter?.blocks ?? []).map(({ at, entry }) => {
        // Each block carries its number, so a search result can be scrolled to.
        if (Array.isArray(entry)) {
          return (
            <ul key={at} className="book__list">
              {entry.map((item) => (
                <li key={item.at} data-block={item.at}>
                  {lit(item.text, item.at)}
                </li>
              ))}
            </ul>
          );
        }
        if (entry.kind === "heading")
          return (
            <h2 key={at} className="floor__heading" data-block={at}>
              {lit(entry.text, at)}
            </h2>
          );
        if (entry.kind === "code")
          return (
            <pre key={at} className="own__code" data-block={at}>
              {entry.text}
            </pre>
          );
        if (entry.kind === "image") {
          return (
            <div key={at} data-block={at}>
              <Zoomable label={entry.alt || "picture"}>
                <img className="own__image" src={pictures.get(entry.image)} alt={entry.alt} />
              </Zoomable>
            </div>
          );
        }
        return (
          <p key={at} className="book__para" data-block={at}>
            {lit(entry.text, at)}
          </p>
        );
      })}
    </div>
  );
}

type Single = Exclude<OwnBlock, { kind: "item" }>;
type Grouped = { at: number; entry: Single | { at: number; text: string }[] };

/** Gathers neighbouring list items into one list. */
function group(blocks: OwnBlock[]): Grouped[] {
  const result: Grouped[] = [];
  blocks.forEach((block, at) => {
    if (block.kind !== "item") {
      result.push({ at, entry: block });
      return;
    }
    const last = result[result.length - 1];
    if (last && Array.isArray(last.entry)) last.entry.push({ at, text: block.text });
    else result.push({ at, entry: [{ at, text: block.text }] });
  });
  return result;
}
