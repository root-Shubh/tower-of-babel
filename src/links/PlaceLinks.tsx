import type { ContentPack } from "../content/schema";
import { resolvePlace } from "../app/places";

interface Props {
  title: string;
  pack: ContentPack;
  places: string[];
  onOpen: (place: string) => void;
}

/** A titled row of links to floors, subjects or books. Renders nothing when empty. */
export function PlaceLinks({ title, pack, places, onOpen }: Props) {
  const resolved = [...new Set(places)].flatMap((id) => {
    const place = resolvePlace(pack, id);
    return place ? [{ id, ...place }] : [];
  });
  if (resolved.length === 0) return null;
  return (
    <section className="links" aria-label={title}>
      <h2 className="links__title">{title}</h2>
      <ul className="links__list">
        {resolved.map((place) => (
          <li key={place.id}>
            <button type="button" className="links__item" onClick={() => onOpen(place.id)}>
              <span>{place.label}</span>
              <span className="links__detail">{place.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
