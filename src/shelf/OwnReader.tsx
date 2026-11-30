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
import {
  addHighlight,
  type Highlight,
  loadHighlights,
  removeHighlight,
  saveHighlights,
} from "../reader/highlights";
import { loadSettings, READER_SIZES, type ReaderSettings, saveSettings } from "../reader/settings";
import { ZOOMS } from "../reader/ZoomView";
import { Chapter } from "./Chapter";
import { PdfPage } from "./PdfPage";
import { Appearance, Contents, Find, Highlights, type Jump, Marks } from "./ReaderPanels";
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
  lights: "Highlights",
  look: "Appearance",
  notes: "Notes",
} as const;
type Panel = keyof typeof PANELS;

/** A finger must travel this far sideways to turn the page. */
const SWIPE = 60;
/** Pixels moved at each step of automatic scrolling, slow to fast. */
const SPEEDS = [0.6, 1.2, 2.4];
const SPEED_NAMES = ["Slow", "Medium", "Fast"];
const WORDS_A_MINUTE = 200;

const spread = (touches: React.TouchList) =>
  Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);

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
  const [highlights, setHighlights] = useState(() => loadHighlights(book.id));
  /** Words selected on the page, ready to be highlighted. */
  const [selection, setSelection] = useState<Highlight>();
  /** Speed of automatic scrolling, or nothing when it is off. */
  const [auto, setAuto] = useState<number>();
  const pinch = useRef<number | null>(null);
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

  // Follows what is selected, so it can be highlighted.
  useEffect(() => {
    if (pdf) return;
    const follow = () => {
      const chosen = window.getSelection();
      const text = chosen?.toString().trim() ?? "";
      const node = chosen?.anchorNode;
      const element = node instanceof Element ? node : node?.parentElement;
      const block = element?.closest("[data-block]");
      if (!text || !block || !page.current?.contains(block)) return setSelection(undefined);
      // A selection running over several paragraphs keeps its first.
      const first = text.split(String.fromCharCode(10))[0]!.trim();
      setSelection({ position, block: Number(block.getAttribute("data-block")), text: first });
    };
    document.addEventListener("selectionchange", follow);
    return () => document.removeEventListener("selectionchange", follow);
  }, [pdf, position]);

  useEffect(() => {
    if (auto === undefined) return;
    // Fractions of a pixel are saved up, since a page scrolls by whole ones.
    let owed = 0;
    const timer = setInterval(() => {
      const view = page.current;
      if (!view) return;
      owed += SPEEDS[auto]!;
      const whole = Math.floor(owed);
      owed -= whole;
      view.scrollTop += whole;
      if (view.scrollTop >= view.scrollHeight - view.clientHeight - 1) setAuto(undefined);
    }, 40);
    return () => clearInterval(timer);
  }, [auto, position]);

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
  const words = (content?.chapters[position]?.blocks ?? []).reduce(
    (sum, block) => sum + ("text" in block ? block.text.split(/\s+/).length : 0),
    0,
  );
  const minutes = Math.ceil((words * (1 - offset)) / WORDS_A_MINUTE);
  const light = (next: Highlight[]) => {
    setHighlights(next);
    saveHighlights(book.id, next);
  };
  // Enlarges a PDF page, or the lettering of other books.
  const canShrink = pdf ? zoom > 1 : settings.size > 0;
  const canGrow = pdf ? zoom < 4 : settings.size < READER_SIZES - 1;
  const enlarge = (way: 1 | -1) => {
    if (pdf) {
      const next =
        way === 1 ? ZOOMS.find((z) => z > zoom) : [...ZOOMS].reverse().find((z) => z < zoom);
      if (next) setZoom(next);
    } else if (way === 1 ? canGrow : canShrink) change({ size: settings.size + way });
  };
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
        `reader--margin-${settings.margin}`,
        `reader--${settings.align}`,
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
            .filter((name) => (name !== "notes" || notes) && (name !== "lights" || !pdf))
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
          if (auto !== undefined) return setAuto(undefined);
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
          pinch.current = !pdf && event.touches.length === 2 ? spread(event.touches) : null;
          // Two fingers enlarge, and an enlarged page is dragged about: neither turns.
          touch.current =
            event.touches.length === 1 && zoom === 1
              ? { x: finger.clientX, y: finger.clientY }
              : null;
        }}
        onTouchMove={(event) => {
          // Two fingers moving apart or together change the size of the words.
          if (pinch.current === null || event.touches.length !== 2) return;
          const ratio = spread(event.touches) / pinch.current;
          if (ratio > 1.2 || ratio < 0.83) {
            enlarge(ratio > 1 ? 1 : -1);
            pinch.current = spread(event.touches);
          }
        }}
        onTouchEnd={(event) => {
          pinch.current = null;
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
            <Chapter content={content} index={position} highlights={highlights} />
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
          {panel === "lights" ? (
            <Highlights
              highlights={highlights}
              onJump={jump}
              onRemove={(h) => light(removeHighlight(highlights, h))}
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

      {settings.dim !== "0" ? (
        <div className={`reader__shade reader__shade--${settings.dim}`} aria-hidden="true" />
      ) : null}

      {selection && !panel ? (
        <button
          type="button"
          className="reader__highlight"
          // Pressing must not clear the selection first.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            light(addHighlight(highlights, selection));
            window.getSelection()?.removeAllRanges();
            setSelection(undefined);
          }}
        >
          Highlight
        </button>
      ) : null}

      <footer className="reader__bottom" hidden={!bars}>
        <div className="reader__quick">
          <button
            type="button"
            className="reader__tool"
            aria-label="Zoom out"
            disabled={!content || !canShrink}
            onClick={() => enlarge(-1)}
          >
            {pdf ? "− Zoom" : "A−"}
          </button>
          <button
            type="button"
            className="reader__tool"
            aria-label="Zoom in"
            disabled={!content || !canGrow}
            onClick={() => enlarge(1)}
          >
            {pdf ? "+ Zoom" : "A+"}
          </button>
          <button
            type="button"
            className="reader__tool"
            aria-pressed={auto !== undefined}
            disabled={!content}
            onClick={() => setAuto(auto === undefined ? 0 : auto < 2 ? auto + 1 : undefined)}
          >
            {auto === undefined ? "▶ Auto scroll" : `❚❚ ${SPEED_NAMES[auto]}`}
          </button>
          <span className="reader__left">
            {pdf
              ? `${Math.round(zoom * 100)}%`
              : content && words > 0
                ? `${Math.max(1, minutes)} min left in chapter`
                : ""}
          </span>
        </div>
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
