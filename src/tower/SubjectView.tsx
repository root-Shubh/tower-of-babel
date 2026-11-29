import type { Floor, Subject } from "../content/schema";

interface Props {
  floor: Floor;
  subject: Subject;
  onBack: () => void;
}

/**
 * One subject of a floor (SVTOB-81). The shelves of books arrive with SVTOB-82; until then
 * the page says plainly that the shelves are empty rather than inventing content.
 */
export function SubjectView({ floor, subject, onBack }: Props) {
  return (
    <article className="subject" aria-labelledby="subject-title">
      <button type="button" className="text-action" onClick={onBack}>
        ← {floor.title}
      </button>
      <p className="floor__kicker">
        Floor {String(floor.number).padStart(2, "0")} · {floor.era}
      </p>
      <h1 id="subject-title" className="floor__title">
        {subject.title}
      </h1>
      <p className="floor__context">{subject.description}</p>
      <h2 className="floor__heading">Shelves</h2>
      <p className="floor__note">No books are on these shelves yet.</p>
    </article>
  );
}
