import type { Floor, Subject } from "../content/schema";
import { Facade } from "./Facade";
import { FloorPie } from "./FloorPie";

interface Props {
  floor: Floor;
  totalFloors: number;
  subjects: Subject[];
  onBack: () => void;
  onOpenSubject: (subjectId: string) => void;
  /** Sections whose guides are all marked done. */
  done?: ReadonlySet<string>;
  /** Links to connected floors (SVTOB-80). */
  children?: React.ReactNode;
}

/**
 * Entering a floor (SVTOB-81). The floor is shown as a pie chart of its subjects, not as
 * a page of text: each slice opens its own subject, with shelves of books (SVTOB-82).
 */
export function FloorView({
  floor,
  totalFloors,
  subjects,
  onBack,
  onOpenSubject,
  children,
  done,
}: Props) {
  return (
    <article className="floor" aria-labelledby="floor-title">
      <div className="floor__banner">
        <Facade architecture={floor.architecture} />
      </div>
      <div className="floor__body">
        <button type="button" className="text-action" onClick={onBack}>
          ← Back
        </button>
        <p className="floor__kicker">
          Floor {String(floor.number).padStart(2, "0")} of {totalFloors} · {floor.era}
        </p>
        <h1 id="floor-title" className="floor__title">
          {floor.title}
        </h1>
        {subjects.length > 0 ? (
          <FloorPie subjects={subjects} onOpenSubject={onOpenSubject} done={done} />
        ) : (
          <p className="floor__note">No subjects are on this floor yet.</p>
        )}
        {children}
        <details className="floor__context-details">
          <summary>About this floor</summary>
          <p className="floor__context">{floor.context}</p>
          <p>{floor.description}</p>
        </details>
      </div>
    </article>
  );
}
