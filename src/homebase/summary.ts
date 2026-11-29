import { type LogEntry, newestFirst } from "../log/adventureLog";

export type Visit = Extract<LogEntry, { type: "visit" }>;
export type Search = Extract<LogEntry, { type: "search" }>;

export interface Day {
  day: string;
  visits: Visit[];
}

/** The path walked, newest first, grouped by calendar day in the device's time zone. */
export function pathByDay(log: LogEntry[], limit: number): Day[] {
  const days: Day[] = [];
  const visits = newestFirst(log).filter((e): e is Visit => e.type === "visit");
  for (const visit of visits.slice(0, limit)) {
    const day = new Date(visit.at).toDateString();
    const last = days[days.length - 1];
    if (last?.day === day) last.visits.push(visit);
    else days.push({ day, visits: [visit] });
  }
  return days;
}

/** The latest searches, newest first, each query once. */
export function recentSearches(log: LogEntry[], limit: number): Search[] {
  const seen = new Set<string>();
  const result: Search[] = [];
  for (const entry of newestFirst(log)) {
    if (entry.type !== "search") continue;
    const key = entry.query.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entry);
    if (result.length === limit) break;
  }
  return result;
}

export function booksOpened(log: LogEntry[]): number {
  return new Set(
    log.flatMap((e) => (e.type === "visit" && e.place.startsWith("book:") ? [e.place] : [])),
  ).size;
}
