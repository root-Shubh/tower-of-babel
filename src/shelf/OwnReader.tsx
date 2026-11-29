import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type Bookmark,
  loadBookmarks,
  loadStop,
  sameSpot,
  saveBookmarks,
  saveStop,
  toggleBookmark,
} from "../reader/marks";
import { loadSettings, type ReaderSettings, saveSettings } from "../reader/settings";
import { Chapter } from "./Chapter";
import { PdfPage } from "./PdfPage";
import { Appearance, Contents, Find, type Jump, Marks } from "./ReaderPanels";
import { getContent, getFile } from "./store";
import type { OwnContent, OwnMeta } from "./types";

interface Props {
  book: OwnMeta;
  onBack: () => void;
  onPosition: (position: number) => void;
  /** The explorer's notes on this book. */
  notes?: React.ReactNode;
}

const PANELS = {
  contents: "Contents",
  find: "Search",
  marks: "Bookmarks",
  look: "Appearance",
  notes: "Notes",
} as const;
type Panel = keyof typeof PANELS;

/** A finger must travel this far sideways to turn the page. */
const SWIPE = 60;

/**
 * Reads one of the explorer's own books, full screen (SVTOB-102): tap the sides or swipe to
 * turn the page, tap the middle to hide the controls, with contents, search, bookmarks,
 * a slider to move through the book, and settings for comfort.
 */
export function OwnReader({ book, onBack, onPosition, notes }: Props) {
  const [loaded, setLoaded] = useState<{ content: OwnContent; file?: Uint8Array } | "missing">();
  const [settings, setSettings] = useState(loadSettings);
  const [marks, setMarks] = useState(() => loadBookmarks(book.id));
  const [panel, setPanel] = useState<Panel>();
  const [bars, setBars] = useState(true);
  const [offset, setOffset] = useState(() => loadStop(book.id));
  const [drag, setDrag] = useState<number>();
  const [zoom, setZoom] = useState(1);
  const [query, setQuery] = useState("");
  const [jumps, setJumps] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  /** Where to scroll once the chapter or page is on screen. */
  const target = useRef<{ offset?: number; block?: number }>({ offset: loadStop(book.id) });
  const touch = useRef<{ x: number; y: number } | null>(null);
  const position = Math.min(book.position, Math.max(0, book.length - 1));
  const pdf = book.format === "pdf";
  const unit = pdf ? "Page" : "Chapter";

  useEffect(() => {
    let current = true;
    void (async () => {
      const content = await getContent(book.id);
      const file = pdf ? await getFile(book.id) : undefined;
      if (current) setLoaded(content ? { content, file } : "missing");
    })().catch(() => current && setLoaded("missing"));
    return () => {
      current = false;
    };
  }, [book.id, pdf]);

  // The screen stays on while a book is open, where the device allows it.
  useEffect(() => {
    const lock = navigator.wakeLock?.request("screen").catch(() => undefined);
    return () => {
      void lock?.then((held) => held?.release()).catch(() => {});
    };
  }, []);

  useLayoutEffect(() => {
    const view = page.current;
    if (!view || !loaded || loaded === "missing") return;
    const { block, offset: down } = target.current;
    const found = block === undefined ? null : view.querySelector(`[data-block="${block}"]`);
    if (found) found.scrollIntoView?.({ block: "center" });
    else view.scrollTop = (down ?? 0) * Math.max(0, view.scrollHeight - view.clientHeight);
  }, [position, loaded, jumps]);

  const jump = useCallback<Jump>(
    (next, to = {}) => {
      target.current = to;
      setOffset(to.offset ?? 0);
      saveStop(book.id, to.offset ?? 0);
      setJumps((n) => n + 1);
      setPanel(undefined);
      onPosition(Math.max(0, Math.min(book.length - 1, next)));
    },
    [book.id, book.length, onPosition],
  );

  /** Moves one screenful, going on to the next chapter or page at the end. */
  const turn = (way: 1 | -1) => {
    const view = page.current;
    if (!view) return;
    const room = view.scrollHeight - view.clientHeight;
    const atEdge = way === 1 ? view.scrollTop >= room - 4 : view.scrollTop <= 4;
    if (!atEdge) {
      view.scrollBy?.({ top: way * view.clientHeight * 0.9, behavior: "smooth" });
      return;
    }
    const next = position + way;
    if (next >= 0 && next < book.length) jump(next, { offset: way === 1 ? 0 : 1 });
  };

  const change = (next: Partial<ReaderSettings>) => {
    const updated = { ...settings, ...next };
    setSettings(updated);
    saveSettings(updated);
  };

  const content = loaded && loaded !== "missing" ? loaded.content : undefined;
  const chapterName = content?.chapters[position]?.title;
  const here: Bookmark = {
    position,
    offset,
    label: pdf
      ? `Page ${position + 1}`
      : `${chapterName || `Chapter ${position + 1}`} · ${Math.round(offset * 100)}%`,
  };
  const marked = marks.some((mark) => sameSpot(mark, here));
  const keep = (next: Bookmark[]) => {
    setMarks(next);
    saveBookmarks(book.id, next);
  };

  // The slider covers pages of a PDF, and the whole length of other books.
  const steps = pdf ? book.length - 1 : 1000;
  const at = pdf ? position : Math.round(((position + offset) / book.length) * 1000);
  const shown = drag ?? at;
  const place = pdf ? shown : Math.min(book.length - 1, Math.floor((shown / 1000) * book.length));
  const percent = pdf ? Math.round(((place + 1) / book.length) * 100) : Math.round(shown / 10);
  const release = () => {
    if (drag === undefined) return;
    setDrag(undefined);
    if (pdf) jump(drag);
    else jump(place, { offset: Math.max(0, Math.min(1, (drag / 1000) * book.length - place)) });
  };

  return (
    <article
      className={[
        "reader",
        `reader--${settings.theme}`,
        `reader--${settings.font}`,
        `reader--${settings.spacing}`,
        `reader--size${settings.size}`,
      ].join(" ")}
      aria-labelledby="own-title"
    >
      <header className="reader__top" hidden={!bars}>
        <button type="button" className="text-action" onClick={onBack}>
          ← Back
        </button>
        <h1 id="own-title" className="reader__title">
          {book.title}
        </h1>
        <p className="reader__from">
          {[book.author, book.format.toUpperCase(), book.source && `from ${book.source}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <nav className="reader__tools" aria-label="Reading tools">
          {(Object.keys(PANELS) as Panel[])
            .filter((name) => name !== "notes" || notes)
            .map((name) => (
              <button
                key={name}
                type="button"
                className="reader__tool"
                aria-pressed={panel === name}
                disabled={!content}
                onClick={() => setPanel(panel === name ? undefined : name)}
              >
                {PANELS[name]}
              </button>
            ))}
          <button
            type="button"
            className="reader__tool reader__tool--star"
            aria-label={marked ? "Remove this bookmark" : "Bookmark this place"}
            aria-pressed={marked}
            disabled={!content}
            onClick={() => keep(toggleBookmark(marks, here))}
          >
            {marked ? "★" : "☆"}
          </button>
        </nav>
      </header>

      <div
        className="reader__page"
        ref={page}
        data-testid="page"
        onScroll={(event) => {
          const view = event.currentTarget;
          const room = view.scrollHeight - view.clientHeight;
          const down = room > 0 ? Math.min(1, view.scrollTop / room) : 0;
          setOffset(down);
          saveStop(book.id, down);
        }}
        onClick={(event) => {
          if ((event.target as Element).closest("button, a, input, select")) return;
          if (window.getSelection()?.toString()) return;
          const box = event.currentTarget.getBoundingClientRect();
          const across = box.width ? (event.clientX - box.left) / box.width : 0.5;
          if (across < 0.25) turn(-1);
          else if (across > 0.75) turn(1);
          else setBars(!bars);
        }}
        onTouchStart={(event) => {
          const finger = event.touches[0]!;
          // Two fingers enlarge, and an enlarged page is dragged about: neither turns.
          touch.current =
            event.touches.length === 1 && zoom === 1
              ? { x: finger.clientX, y: finger.clientY }
              : null;
        }}
        onTouchEnd={(event) => {
          const from = touch.current;
          touch.current = null;
          if (!from) return;
          const finger = event.changedTouches[0]!;
          const across = finger.clientX - from.x;
          const down = finger.clientY - from.y;
          if (Math.abs(across) < SWIPE || Math.abs(across) < Math.abs(down) * 1.5) return;
          const next = position + (across < 0 ? 1 : -1);
          if (next >= 0 && next < book.length) jump(next);
        }}
      >
        {loaded === undefined ? <p role="status">Opening…</p> : null}
        {loaded === "missing" ? (
          <p className="floor__note">This book could not be opened. Remove it and add it again.</p>
        ) : null}
        {content ? (
          pdf ? (
            loaded && loaded !== "missing" && loaded.file ? (
              <PdfPage file={loaded.file} page={position + 1} zoom={zoom} onZoom={setZoom} />
            ) : null
          ) : (
            <Chapter content={content} index={position} />
          )
        ) : null}
      </div>

      {panel && content ? (
        <section className="reader__panel" aria-label={PANELS[panel]}>
          <div className="reader__panel-head">
            <h2 className="reader__panel-title">{PANELS[panel]}</h2>
            <button type="button" className="text-action" onClick={() => setPanel(undefined)}>
              Close
            </button>
          </div>
          {panel === "contents" ? (
            <Contents
              content={content}
              file={loaded && loaded !== "missing" ? loaded.file : undefined}
              length={book.length}
              position={position}
              onJump={jump}
            />
          ) : null}
          {panel === "find" ? (
            <Find content={content} pdf={pdf} query={query} onQuery={setQuery} onJump={jump} />
          ) : null}
          {panel === "marks" ? (
            <Marks
              marks={marks}
              onJump={jump}
              onRemove={(mark) => keep(toggleBookmark(marks, mark))}
            />
          ) : null}
          {panel === "look" ? (
            <Appearance
              settings={settings}
              onChange={change}
              zoom={pdf ? { value: zoom, onChange: setZoom } : undefined}
            />
          ) : null}
          {panel === "notes" ? notes : null}
        </section>
      ) : null}

      <footer className="reader__bottom" hidden={!bars}>
        <input
          className="reader__slider"
          type="range"
          aria-label="Move through the book"
          min={0}
          max={Math.max(1, steps)}
          value={shown}
          disabled={!content}
          onChange={(event) => setDrag(Number(event.target.value))}
          onPointerUp={release}
          onTouchEnd={release}
          onKeyUp={release}
        />
        <nav className="reader__turner" aria-label={`${unit} controls`}>
          <button
            type="button"
            className="turner__button"
            disabled={position === 0}
            onClick={() => jump(position - 1)}
          >
            Previous
          </button>
          <p className="reader__where" aria-live="polite">
            {unit} {place + 1} of {book.length} · {percent}%
          </p>
          <button
            type="button"
            className="turner__button"
            disabled={position >= book.length - 1}
            onClick={() => jump(position + 1)}
          >
            Next
          </button>
        </nav>
      </footer>
    </article>
  );
}
