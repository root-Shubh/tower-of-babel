import corePack from "../../content/core/pack.json";
import { migrateContentPack } from "./migrate";
import type { Book, ContentPack, Floor, Subject } from "./schema";

/** Each subject's books live in one file, so authors can work on subjects separately. */
const bookFiles = import.meta.glob<Book[]>("../../content/core/books/*.json", {
  eager: true,
  import: "default",
});
/** Floors and subjects are written in ranges, one file per range (SVTOB-83). */
const floorFiles = import.meta.glob<Floor[]>("../../content/core/floors/*.json", {
  eager: true,
  import: "default",
});
const subjectFiles = import.meta.glob<Subject[]>("../../content/core/subjects/*.json", {
  eager: true,
  import: "default",
});

/**
 * The core library, bundled with the app so it works offline from first launch.
 * Optional packs are imported at runtime later (SVTOB-46, SVTOB-47).
 *
 * The pack's parts live in separate files under content/core/ so editors can work on
 * them independently; they are assembled and validated here.
 */
export function loadCorePack(): ContentPack {
  return migrateContentPack({
    ...corePack,
    floors: Object.values(floorFiles).flat(),
    subjects: Object.values(subjectFiles).flat(),
    books: Object.values(bookFiles).flat(),
  });
}

/** Floors in Tower order, lowest first. */
export function floorsInOrder(pack: ContentPack): Floor[] {
  return [...pack.floors].sort((a, b) => a.number - b.number);
}

/** The subjects of one floor, in the order they are written in the content. */
export function subjectsOnFloor(pack: ContentPack, floorId: string): Subject[] {
  return pack.subjects.filter((s) => s.floorId === floorId);
}
