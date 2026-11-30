import { useId } from "react";
import type { DiagramBlock, Shape } from "../content/schema";
import { Zoomable } from "../reader/ZoomView";

export const DIAGRAM_WIDTH = 320;

/**
 * A drawing inside a guide (SVTOB-97). It is described as data in the content pack and
 * drawn here, so it works offline, follows the colour theme and can never carry code.
 */
export function Diagram({ block }: { block: DiagramBlock }) {
  const arrow = useId();
  return (
    <figure className="diagram">
      <figcaption className="diagram__title">{block.title}</figcaption>
      <Zoomable label={block.title}>
        <svg
          className="diagram__art"
          viewBox={`0 0 ${DIAGRAM_WIDTH} ${block.height}`}
          role="img"
          aria-label={`Diagram: ${block.title}`}
        >
          <defs>
            <marker
              id={arrow}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path className="diagram__head" d="M0 0 10 5 0 10z" />
            </marker>
          </defs>
          {block.shapes.map((shape, i) => (
            <Drawn key={i} shape={shape} arrow={arrow} />
          ))}
        </svg>
      </Zoomable>
      {block.caption ? <p className="diagram__caption">{block.caption}</p> : null}
    </figure>
  );
}

function Drawn({ shape, arrow }: { shape: Shape; arrow: string }) {
  switch (shape.shape) {
    case "rect":
      return (
        <rect
          className={`tone tone--${shape.tone}`}
          x={shape.x}
          y={shape.y}
          width={shape.w}
          height={shape.h}
          rx={shape.round}
        />
      );
    case "circle":
      return (
        <circle className={`tone tone--${shape.tone}`} cx={shape.x} cy={shape.y} r={shape.r} />
      );
    case "area":
      return <polygon className={`tone tone--${shape.tone}`} points={shape.points.join(" ")} />;
    case "line":
      return (
        <polyline
          className={[
            "diagram__line",
            `diagram__line--${shape.tone}`,
            shape.dashed ? "diagram__line--dashed" : "",
          ].join(" ")}
          points={shape.points.join(" ")}
          strokeWidth={shape.width}
          markerEnd={shape.arrow ? `url(#${arrow})` : undefined}
        />
      );
    case "label":
      return (
        <text className="diagram__label" x={shape.x} y={shape.y} textAnchor={shape.anchor}>
          {shape.text}
        </text>
      );
  }
}
