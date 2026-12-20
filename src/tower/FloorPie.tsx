import type { Subject } from "../content/schema";

interface Props {
  /** The floor's subjects. Each one is a slice of the pie. */
  subjects: Subject[];
  onOpenSubject: (subjectId: string) => void;
  /** Sections whose guides are all marked done. */
  done?: ReadonlySet<string>;
}

/** Colour slots, each with its own texture. Six pass the colour checks (see tokens.css). */
export const SLOTS = 6;

/**
 * The colour slot of slice `index` out of `count`. Slots run in order and repeat after six, but
 * a last slice that would share a slot with the first (seven, thirteen ... slices) skips ahead
 * so neighbours never match.
 */
export function slotOf(index: number, count: number): number {
  const slot = index % SLOTS;
  return count > 1 && index === count - 1 && slot === 0 ? 3 : slot;
}

const SIZE = 320;
const CENTRE = SIZE / 2;
const RADIUS = SIZE / 2 - 4;
const LABEL_RADIUS = RADIUS * 0.62;

/**
 * The floor as a pie chart (SVTOB-81). Each slice is one subject and opens its own page.
 * Slices are equal so every subject is equally easy to reach. The same subjects are also
 * listed below as buttons, so screen readers and keyboard users get the full list.
 */
export function FloorPie({ subjects, onOpenSubject, done }: Props) {
  const count = subjects.length;
  const slice = (2 * Math.PI) / count;
  // With many slices a name no longer fits, so each shows its step number instead.
  const numbered = count > 5;

  return (
    <div className="pie">
      <svg
        className="pie__chart"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="group"
        aria-label={`Subjects on this floor: ${count}`}
      >
        <defs aria-hidden="true">
          {Array.from({ length: SLOTS }, (_, slot) => (
            <Texture key={slot} slot={slot} />
          ))}
        </defs>
        {subjects.map((subject, index) => {
          const start = -Math.PI / 2 + index * slice;
          const end = start + slice;
          const mid = start + slice / 2;
          const slot = slotOf(index, count);
          const outline = count === 1 ? circlePath() : wedgePath(start, end);
          const labelX = CENTRE + LABEL_RADIUS * Math.cos(mid);
          const labelY = CENTRE + LABEL_RADIUS * Math.sin(mid);
          return (
            <g
              key={subject.id}
              className="pie__slice"
              role="button"
              tabIndex={0}
              aria-label={`${subject.title}: ${subject.description}`}
              data-subject={subject.id}
              onClick={() => onOpenSubject(subject.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenSubject(subject.id);
                }
              }}
            >
              <path d={outline} className={`pie__wedge pie__wedge--${slot}`} />
              <path
                d={outline}
                className="pie__texture"
                fill={`url(#pie-texture-${slot})`}
                aria-hidden="true"
              />
              <text
                x={labelX}
                y={labelY}
                className={numbered ? "pie__label pie__label--number" : "pie__label"}
                textAnchor="middle"
              >
                {(numbered
                  ? [`${index + 1}${done?.has(subject.id) ? " ✓" : ""}`]
                  : splitLabel(subject.title)
                ).map((line, i) => (
                  <tspan key={i} x={labelX} dy={i === 0 ? "-0.3em" : "1.1em"}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </svg>

      <ol className="pie__legend" aria-label="Subjects, in pie order">
        {subjects.map((subject, index) => (
          <li key={subject.id}>
            <button type="button" className="pie__item" onClick={() => onOpenSubject(subject.id)}>
              <span
                className={`pie__swatch pie__wedge--${slotOf(index, count)}`}
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <span className="pie__item-title">
                {subject.title}
                {done?.has(subject.id) ? <span className="pie__done"> ✓ done</span> : null}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** One texture per slot: stripes both ways, dots, rules and a cross-hatch. */
function Texture({ slot }: { slot: number }) {
  const id = `pie-texture-${slot}`;
  if (slot === 1) {
    return (
      <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1.4" className="pie__texture-dot" />
      </pattern>
    );
  }
  const angle = [45, 0, 0, 45, -45, 90][slot] ?? 45;
  return (
    <pattern
      id={id}
      width="7"
      height="7"
      patternUnits="userSpaceOnUse"
      patternTransform={`rotate(${angle})`}
    >
      <line x1="0" y1="0" x2="7" y2="0" className="pie__texture-line" />
      {slot === 3 ? <line x1="0" y1="0" x2="0" y2="7" className="pie__texture-line" /> : null}
    </pattern>
  );
}

function wedgePath(start: number, end: number): string {
  const x1 = CENTRE + RADIUS * Math.cos(start);
  const y1 = CENTRE + RADIUS * Math.sin(start);
  const x2 = CENTRE + RADIUS * Math.cos(end);
  const y2 = CENTRE + RADIUS * Math.sin(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${CENTRE} ${CENTRE} L ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${x2} ${y2} Z`;
}

function circlePath(): string {
  return `M ${CENTRE} ${CENTRE - RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTRE} ${CENTRE + RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTRE} ${CENTRE - RADIUS} Z`;
}

/** Breaks a title over two lines at the first space nearest its middle. */
export function splitLabel(title: string): string[] {
  const words = title.split(" ");
  if (words.length < 2) return [title];
  const middle = title.length / 2;
  let best = 1;
  let bestDistance = Infinity;
  let position = 0;
  for (let i = 0; i < words.length - 1; i++) {
    position += (words[i]?.length ?? 0) + 1;
    const distance = Math.abs(position - middle);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i + 1;
    }
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}
