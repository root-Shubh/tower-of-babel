import { useState } from "react";
import { resolvePlace } from "../app/places";
import type { ContentPack } from "../content/schema";
import type { LogEntry } from "../log/adventureLog";
import type { Note } from "../notes/notes";
import { guidePath, nextGuide } from "../progress/path";
import { BookshelfCard } from "../shelf/BookshelfCard";
import type { OwnMeta } from "../shelf/types";
import { StudyScene } from "./StudyScene";
import { UrgentHelp } from "./UrgentHelp";
import { booksOpened, pathByDay, recentSearches } from "./summary";

interface Props {
  pack: ContentPack;
  explored: number;
  log: LogEntry[];
  notes: Note[];
  /** The explorer's own books, newest first. */
  books: OwnMeta[];
  /** Guides marked done on the rebuild path. */
  done?: ReadonlySet<string>;
  onEnterTower: () => void;
  onOpen: (place: string) => void;
  onSearchAgain: (query: string) => void;
  onOpenShelf: () => void;
  /** Guides saved for later, newest first. */
  saved?: readonly string[];
  onUnsave?: (bookId: string) => void;
}

const SHORT_PATH = 8;

/**
 * The explorer's study (SVTOB-85): the view of the Tower, progress, and the adventure log
 * of paths walked, searches made and notes written. Every entry opens again with a tap.
 */
export function HomeBase(props: Props) {
  const { pack, explored, log, notes, books, onEnterTower, onOpen, onSearchAgain } = props;
  const [wholePath, setWholePath] = useState(false);
  const total = pack.floors.length;
  const done = props.done ?? new Set<string>();
  const guides = guidePath(pack);
  const upNext = nextGuide(guides, done);
  const completed = guides.filter((g) => done.has(g.id)).length;
  const days = pathByDay(log, wholePath ? log.length : SHORT_PATH);
  const visitCount = log.filter((e) => e.type === "visit").length;
  const searches = recentSearches(log, 8);
  const saved = (props.saved ?? []).flatMap((id) => {
    const place = resolvePlace(pack, "book:" + id);
    return place ? [{ id, ...place }] : [];
  });
  const latestNotes = [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);

  return (
    <section className="home" aria-labelledby="home-title">
      <h1 id="home-title" className="home__title">
        Home Base
      </h1>
      <p className="home__lede">Your study. Everything you find in the Tower is traced here.</p>

      <StudyScene explored={explored} total={total} />
      <button type="button" className="primary-action home__enter" onClick={onEnterTower}>
        Enter the Tower
      </button>
      <UrgentHelp onOpen={onOpen} />

      {guides.length > 0 ? (
        <section className="card rebuild" aria-labelledby="rebuild-title">
          <h2 id="rebuild-title" className="card__title">
            Rebuild civilization
          </h2>
          <p className="card__empty">
            {completed} of {guides.length} guides done, in order from the ground up.
          </p>
          <progress className="stats__bar" max={guides.length} value={completed} />
          {upNext ? (
            <button
              type="button"
              className="rebuild__next"
              onClick={() => onOpen("book:" + upNext.id)}
            >
              <span className="trail__meta">
                {completed === 0 ? "Start here" : "Continue"} · Floor{" "}
                {pack.floors.find((f) => f.id === upNext.floorId)?.number}
              </span>
              <span className="trail__label">{upNext.title}</span>
            </button>
          ) : (
            <p>Every guide is done. Teach someone else.</p>
          )}
        </section>
      ) : null}

      <dl className="stats">
        <Stat label="Floors explored" value={`${explored} / ${total}`} />
        <Stat label="Books opened" value={booksOpened(log)} />
        <Stat label="Searches" value={log.filter((e) => e.type === "search").length} />
        <Stat label="Notes" value={notes.length} />
      </dl>
      <progress className="stats__bar" max={total} value={explored} aria-label="Tower explored" />

      <BookshelfCard books={books} onOpen={onOpen} onOpenShelf={props.onOpenShelf} />

      {saved.length > 0 ? (
        <section className="card" aria-labelledby="saved-title">
          <h2 id="saved-title" className="card__title">
            Saved for later
          </h2>
          <ul className="saved">
            {saved.map((item) => (
              <li key={item.id} className="saved__row">
                <button
                  type="button"
                  className="note-card"
                  onClick={() => onOpen("book:" + item.id)}
                >
                  <span className="note-card__body">{item.label}</span>
                  <span className="trail__meta">{item.detail}</span>
                </button>
                <button
                  type="button"
                  className="text-action"
                  aria-label={`Remove ${item.label} from saved`}
                  onClick={() => props.onUnsave?.(item.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card" aria-labelledby="path-title">
        <h2 id="path-title" className="card__title">
          Your path
        </h2>
        {days.length === 0 ? (
          <p className="card__empty">No steps yet. Enter the Tower and your path appears here.</p>
        ) : (
          days.map((day) => (
            <div key={day.day}>
              <h3 className="trail__day">{day.day}</h3>
              <ol className="trail">
                {day.visits.map((visit, i) => {
                  const place = resolvePlace(pack, visit.place, books);
                  const kind = visit.place.split(":")[0];
                  return (
                    <li key={visit.at + i} className={`trail__step trail__step--${kind}`}>
                      <button
                        type="button"
                        className="trail__button"
                        disabled={!place}
                        onClick={() => onOpen(visit.place)}
                      >
                        <span className="trail__label">{visit.label}</span>
                        <span className="trail__meta">
                          {kind} · {place?.detail ?? "no longer in the library"} · {time(visit.at)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))
        )}
        {visitCount > SHORT_PATH ? (
          <button type="button" className="text-action" onClick={() => setWholePath(!wholePath)}>
            {wholePath ? "Show recent steps only" : `Show all ${visitCount} steps`}
          </button>
        ) : null}
      </section>

      <section className="card" aria-labelledby="searches-title">
        <h2 id="searches-title" className="card__title">
          Your searches
        </h2>
        {searches.length === 0 ? (
          <p className="card__empty">Searches you make are kept here.</p>
        ) : (
          <ul className="chips">
            {searches.map((search) => (
              <li key={search.at + search.query}>
                <button type="button" className="chip" onClick={() => onSearchAgain(search.query)}>
                  {search.query} <span className="chip__count">{search.hits} found</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="home-notes-title">
        <h2 id="home-notes-title" className="card__title">
          Latest notes
        </h2>
        {latestNotes.length === 0 ? (
          <p className="card__empty">Write a note on any floor, subject or book.</p>
        ) : (
          <ul className="home__notes">
            {latestNotes.map((note) => {
              const id = `${note.targetKind}:${note.targetId}`;
              const place = resolvePlace(pack, id, books);
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    className="note-card"
                    disabled={!place}
                    onClick={() => onOpen(id)}
                  >
                    <span className="note-card__body">{note.body}</span>
                    <span className="trail__meta">
                      {place?.label ?? "Removed from the library"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stats__item">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
