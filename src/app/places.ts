import type { ContentPack } from "../content/schema";
import type { OwnMeta } from "../shelf/types";
import type { Location } from "./navigation";

export interface Place {
  location: Location;
  /** Name shown in links and in the adventure log. */
  label: string;
  /** Where it stands, e.g. "Floor 5". */
  detail: string;
}

/**
 * Turns "floor:<id>", "subject:<id>" or "book:<id>" into a screen to open. Returns null for
 * anything the library no longer holds, so an old log entry or link never opens a blank page.
 */
export function resolvePlace(
  pack: ContentPack,
  place: string,
  own: readonly OwnMeta[] = [],
): Place | null {
  const [kind, id] = place.split(":", 2);
  if (kind === "own") {
    const book = own.find((b) => b.id === id);
    return book
      ? {
          location: { screen: "own", bookId: book.id },
          label: book.title,
          detail: "Your bookshelf",
        }
      : null;
  }
  const floorDetail = (floorId: string) => {
    const floor = pack.floors.find((f) => f.id === floorId);
    return floor ? `Floor ${floor.number}` : null;
  };

  if (kind === "floor") {
    const floor = pack.floors.find((f) => f.id === id);
    return floor
      ? {
          location: { screen: "floor", floorId: floor.id },
          label: floor.title,
          detail: `Floor ${floor.number}`,
        }
      : null;
  }
  if (kind === "subject") {
    const subject = pack.subjects.find((s) => s.id === id);
    const detail = subject && floorDetail(subject.floorId);
    return subject && detail
      ? {
          location: { screen: "subject", floorId: subject.floorId, subjectId: subject.id },
          label: subject.title,
          detail,
        }
      : null;
  }
  if (kind === "book") {
    const book = pack.books.find((b) => b.id === id);
    const detail = book && floorDetail(book.floorId);
    return book && detail
      ? {
          location: {
            screen: "book",
            floorId: book.floorId,
            subjectId: book.subjectId,
            bookId: book.id,
          },
          label: book.title,
          detail,
        }
      : null;
  }
  return null;
}
