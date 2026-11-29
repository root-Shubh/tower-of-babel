import type { ContentPack } from "../content/schema";
import type { LinkGraph } from "./graph";

/**
 * Floors connected to one floor, strongest first: floors its subjects mention, floors that
 * mention it, and floors holding related subjects.
 */
export function connectedFloors(
  pack: ContentPack,
  graph: LinkGraph,
  floorId: string,
  limit = 8,
): string[] {
  const floorOf = new Map(pack.subjects.map((s) => [s.id, s.floorId]));
  const score = new Map<string, number>();
  const count = (id: string | undefined, weight: number) => {
    if (id && id !== floorId) score.set(id, (score.get(id) ?? 0) + weight);
  };
  const floorOfPlace = (place: string) => {
    const [kind, id] = place.split(":", 2);
    return kind === "floor" ? id : floorOf.get(id!);
  };

  for (const subject of pack.subjects.filter((s) => s.floorId === floorId)) {
    for (const place of graph.outgoing(subject.id)) count(floorOfPlace(place), 2);
    for (const source of graph.backlinks("subject:" + subject.id)) count(floorOf.get(source), 2);
    for (const other of graph.related(subject.id)) count(floorOf.get(other), 1);
  }
  for (const source of graph.backlinks("floor:" + floorId)) count(floorOf.get(source), 2);

  return [...score]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}
