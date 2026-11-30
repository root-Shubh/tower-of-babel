import type { IllustrationBlock } from "../content/schema";
import { Zoomable } from "../reader/ZoomView";

/**
 * A freely licensed picture shipped inside the app (SVTOB-105), with the credit its licence
 * asks for. The source address is shown as text and never loaded.
 */
export function Illustration({ block }: { block: IllustrationBlock }) {
  return (
    <figure className="illustration">
      <Zoomable label={block.alt}>
        <img className="illustration__art" src={block.file} alt={block.alt} loading="lazy" />
      </Zoomable>
      <figcaption>
        {block.caption ? <span className="illustration__caption">{block.caption}</span> : null}
        <span className="illustration__credit">
          {block.author} · {block.licence} · Wikimedia Commons: {block.source}
        </span>
      </figcaption>
    </figure>
  );
}
