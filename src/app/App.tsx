import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { floorsInOrder, loadCorePack, subjectsOnFloor } from "../content/library";
import { HomeBase } from "../homebase/HomeBase";
import { addNote, deleteNote, editNote, loadNotes, type Note, saveNotes } from "../notes/notes";
import { NotesPanel } from "../notes/NotesPanel";
import { appendEntry, loadLog, type LogEntry, saveLog } from "../log/adventureLog";
import { buildIndex, type Hit } from "../search";
import { connectedFloors } from "../links/connections";
import { buildLinkGraph, type LinkGraph } from "../links/graph";
import { PlaceLinks } from "../links/PlaceLinks";
import type { ContentPack } from "../content/schema";
import { resolvePlace } from "./places";
import { BookshelfScreen } from "../shelf/BookshelfScreen";
import { loadLayout, saveLayout, type ShelfLayout } from "../shelf/layout";
import { OwnReader } from "../shelf/OwnReader";
import { doneSections, guidePath, loadDone, neighbours, saveDone } from "../progress/path";
import { useShelf } from "../shelf/useShelf";
import { useShelfView } from "../shelf/view";
import { loadSaved, storeSaved, toggleSaved } from "../progress/saved";
import { platform } from "../platform";
import { OnlineLibrary } from "../online/OnlineLibrary";
import { useDownloads } from "../online/useDownloads";
import { SearchView } from "../search/SearchView";
import { loadVisitedFloors, saveVisitedFloors } from "../progress/visitedFloors";
import { FloorView } from "../tower/FloorView";
import { BookView } from "../tower/BookView";
import { SubjectView } from "../tower/SubjectView";
import { TowerView, type FloorProgress } from "../tower/TowerView";
import { EraJump } from "../tower/EraJump";
import { EnvironmentSwitch } from "./EnvironmentSwitch";
import { TopBar } from "./TopBar";
import {
  currentEntry,
  initialNavigation,
  navigationReducer,
  type NavigationAction,
} from "./navigation";

/** Application shell. Home Base is the landing environment (spec section 10). */
export function App() {
  const pack = useMemo(() => loadCorePack(), []);
  const floors = useMemo(() => floorsInOrder(pack), [pack]);
  const [state, dispatch] = useReducer(navigationReducer, undefined, initialNavigation);
  const [visited, setVisited] = useState(loadVisitedFloors);
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [log, setLog] = useState<LogEntry[]>(loadLog);
  const [lastQuery, setLastQuery] = useState("");
  const [done, setDone] = useState(loadDone);
  const guides = useMemo(() => guidePath(pack), [pack]);
  const finished = useMemo(() => doneSections(guides, done), [guides, done]);
  const floorProgress = useMemo(() => {
    const byFloor = new Map<string, FloorProgress>();
    for (const guide of guides) {
      const entry = byFloor.get(guide.floorId) ?? { done: 0, total: 0 };
      entry.total += 1;
      if (done.has(guide.id)) entry.done += 1;
      byFloor.set(guide.floorId, entry);
    }
    return byFloor;
  }, [guides, done]);
  const toggleDone = useCallback((id: string) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      saveDone(next);
      return next;
    });
  }, []);
  const [saved, setSaved] = useState(loadSaved);
  const toggleSave = useCallback((id: string) => {
    setSaved((prev) => {
      const next = toggleSaved(prev, id);
      storeSaved(next);
      return next;
    });
  }, []);
  const shelf = useShelf();
  const downloads = useDownloads(shelf.add);
  const shelfView = useShelfView();
  const { books: ownBooks, texts: ownTexts, loadTexts } = shelf;
  const [layout, setLayout] = useState(loadLayout);
  const changeLayout = useCallback((change: (layout: ShelfLayout) => ShelfLayout) => {
    setLayout((prev) => {
      const next = change(prev);
      if (next !== prev) saveLayout(next);
      return next;
    });
  }, []);
  // Both are built on first use, so they do not slow the app's launch.
  const index = useMemo(
    () =>
      once(() =>
        buildIndex(
          pack,
          ownBooks.map((b) => ({
            id: b.id,
            title: b.title,
            text: `${b.author} ${ownTexts.get(b.id) ?? ""}`,
          })),
        ),
      ),
    [pack, ownBooks, ownTexts],
  );
  const graph = useMemo(() => once(() => buildLinkGraph(pack)), [pack]);
  const record = useCallback((entry: LogEntry) => {
    setLog((prev) => {
      const next = appendEntry(prev, entry);
      saveLog(next);
      return next;
    });
  }, []);
  const updateNotes = useCallback((next: Note[]) => {
    setNotes(next);
    saveNotes(next);
  }, []);
  const mainRef = useRef<HTMLElement>(null);
  const entry = currentEntry(state);

  // Record where the user was before leaving a screen, so back restores it exactly.
  const navigate = useCallback((action: NavigationAction) => {
    dispatch({ type: "saveScroll", scrollTop: mainRef.current?.scrollTop ?? 0 });
    dispatch(action);
  }, []);

  // Every way of opening a place goes through here, so each one is logged.
  const open = useCallback(
    (placeId: string) => {
      const place = resolvePlace(pack, placeId, ownBooks);
      if (!place) return;
      navigate({ type: "push", location: place.location });
      record({ type: "visit", place: placeId, label: place.label, at: new Date().toISOString() });
      if (place.location.screen !== "floor") return;
      const floorId = place.location.floorId;
      setVisited((prev) => {
        if (prev.has(floorId)) return prev;
        const next = new Set(prev).add(floorId);
        saveVisitedFloors(next);
        return next;
      });
    },
    [navigate, record, pack, ownBooks],
  );
  const enterFloor = useCallback((floorId: string) => open("floor:" + floorId), [open]);
  const openSubject = useCallback((subjectId: string) => open("subject:" + subjectId), [open]);
  const openBook = useCallback((bookId: string) => open("book:" + bookId), [open]);

  // The words of your own books are read only when you come to search them.
  const searching = currentEntry(state).location.screen === "search";
  const ownIds = ownBooks.map((b) => b.id).join();
  useEffect(() => {
    if (searching) void loadTexts();
  }, [searching, ownIds, loadTexts]);

  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = entry.scrollTop;
  }, [entry]);

  // Android hardware back button walks the history instead of closing the app.
  useEffect(() => {
    return platform.onBack(() => navigate({ type: "back" }));
  }, [navigate]);

  useEffect(() => {
    if (!state.exitRequested) return;
    dispatch({ type: "exitHandled" });
    // Where the platform cannot close the app, staying on the Home Base is the right outcome.
    void platform.exit();
  }, [state.exitRequested]);

  const location = entry.location;
  let screen: React.ReactNode;
  if (location.screen === "home") {
    screen = (
      <HomeBase
        pack={pack}
        explored={visited.size}
        log={log}
        notes={notes}
        books={shelf.books}
        done={done}
        saved={saved}
        onUnsave={toggleSave}
        onOpenShelf={() => navigate({ type: "push", location: { screen: "bookshelf" } })}
        onEnterTower={() => navigate({ type: "switch", environment: "tower" })}
        onOpen={open}
        onSearchAgain={(query) => {
          setLastQuery(query);
          navigate({ type: "push", location: { screen: "search" } });
        }}
      />
    );
  } else if (location.screen === "bookshelf") {
    screen = (
      <BookshelfScreen
        shelf={shelf}
        layout={layout}
        onLayout={changeLayout}
        onOpen={open}
        onBack={() => navigate({ type: "back" })}
        downloads={downloads.jobs}
        shelfView={shelfView}
        onFindOnline={() => navigate({ type: "push", location: { screen: "online" } })}
      />
    );
  } else if (location.screen === "online") {
    screen = (
      <OnlineLibrary
        downloads={downloads}
        onOpen={open}
        onBack={() => navigate({ type: "back" })}
      />
    );
  } else if (location.screen === "own") {
    const book = ownBooks.find((b) => b.id === location.bookId);
    screen = book ? (
      <OwnReader
        key={book.id}
        book={book}
        onBack={() => navigate({ type: "back" })}
        onPosition={(position) => shelf.setPosition(book.id, position)}
        notes={
          <NotesPanel
            key={book.id}
            kind="own"
            targetId={book.id}
            notes={notes}
            onAdd={(body) => updateNotes(addNote(notes, { kind: "own", id: book.id }, body))}
            onEdit={(id, body) => updateNotes(editNote(notes, id, body))}
            onDelete={(id) => updateNotes(deleteNote(notes, id))}
          />
        }
      />
    ) : (
      <p className="floor__note">
        {shelf.ready ? "This book is no longer on your shelf." : "Opening your bookshelf…"}
      </p>
    );
  } else if (location.screen === "search") {
    screen = (
      <SearchView
        index={index()}
        initialQuery={lastQuery}
        onSearched={(query, hits) => {
          setLastQuery(query);
          record({ type: "search", query, hits, at: new Date().toISOString() });
        }}
        onOpen={(hit: Hit) => open(hit.doc.kind + ":" + hit.doc.id)}
      />
    );
  } else if (location.screen === "book") {
    const floor = floors.find((f) => f.id === location.floorId);
    const subject = floor
      ? subjectsOnFloor(pack, floor.id).find((s) => s.id === location.subjectId)
      : undefined;
    const book = pack.books.find((b) => b.id === location.bookId);
    screen =
      floor && subject && book ? (
        <BookView
          key={book.id}
          book={book}
          graph={graph()}
          onBack={() => navigate({ type: "back" })}
          onOpen={open}
          saved={{ is: saved.includes(book.id), onToggle: () => toggleSave(book.id) }}
          progress={
            guides.some((g) => g.id === book.id)
              ? {
                  done: done.has(book.id),
                  onToggle: () => toggleDone(book.id),
                  ...neighbours(guides, book.id),
                }
              : undefined
          }
        />
      ) : (
        <TowerView
          floors={floors}
          visited={visited}
          progress={floorProgress}
          onEnterFloor={enterFloor}
        />
      );
  } else if (location.screen === "floor" || location.screen === "subject") {
    const floor = floors.find((f) => f.id === location.floorId);
    const subjects = floor ? subjectsOnFloor(pack, floor.id) : [];
    const subject =
      location.screen === "subject" ? subjects.find((s) => s.id === location.subjectId) : undefined;
    if (!floor) {
      screen = (
        <TowerView
          floors={floors}
          visited={visited}
          progress={floorProgress}
          onEnterFloor={enterFloor}
        />
      );
    } else if (subject) {
      screen = (
        <SubjectView
          floor={floor}
          subject={subject}
          books={pack.books.filter((b) => b.subjectId === subject.id)}
          onBack={() => navigate({ type: "back" })}
          onOpenBook={openBook}
          done={done}
        >
          <SubjectLinks pack={pack} graph={graph()} subjectId={subject.id} onOpen={open} />
        </SubjectView>
      );
    } else {
      screen = (
        <FloorView
          floor={floor}
          totalFloors={floors.length}
          subjects={subjects}
          onBack={() => navigate({ type: "back" })}
          onOpenSubject={openSubject}
          done={finished}
        >
          <PlaceLinks
            title="Connected floors"
            pack={pack}
            places={connectedFloors(pack, graph(), floor.id).map((id) => "floor:" + id)}
            onOpen={open}
          />
        </FloorView>
      );
    }
  } else {
    screen = (
      <TowerView
        floors={floors}
        visited={visited}
        progress={floorProgress}
        onEnterFloor={enterFloor}
      />
    );
  }

  // Notes attach to the floor, subject or book on screen (SVTOB-84).
  const noteTarget =
    location.screen === "floor"
      ? { kind: "floor" as const, id: location.floorId }
      : location.screen === "subject"
        ? { kind: "subject" as const, id: location.subjectId }
        : location.screen === "book"
          ? { kind: "book" as const, id: location.bookId }
          : null;

  return (
    <div className="app" data-environment={state.active}>
      {location.screen === "search" ? null : (
        <TopBar onSearch={() => navigate({ type: "push", location: { screen: "search" } })}>
          {location.screen === "tower" ? <EraJump floors={floors} /> : null}
        </TopBar>
      )}
      <main className="app__main" ref={mainRef}>
        {screen}
        {noteTarget ? (
          <NotesPanel
            key={noteTarget.kind + noteTarget.id}
            kind={noteTarget.kind}
            targetId={noteTarget.id}
            notes={notes}
            onAdd={(body) => updateNotes(addNote(notes, noteTarget, body))}
            onEdit={(id, body) => updateNotes(editNote(notes, id, body))}
            onDelete={(id) => updateNotes(deleteNote(notes, id))}
          />
        ) : null}
      </main>
      <EnvironmentSwitch
        current={state.active}
        onChange={(environment) => navigate({ type: "switch", environment })}
      />
    </div>
  );
}

function SubjectLinks(props: {
  pack: ContentPack;
  graph: LinkGraph;
  subjectId: string;
  onOpen: (place: string) => void;
}) {
  const { pack, graph, subjectId, onOpen } = props;
  const asPlace = (id: string) => "subject:" + id;
  return (
    <>
      <PlaceLinks
        title="Mentioned here"
        pack={pack}
        places={graph.outgoing(subjectId)}
        onOpen={onOpen}
      />
      <PlaceLinks
        title="What links here"
        pack={pack}
        places={graph.backlinks(asPlace(subjectId)).map(asPlace)}
        onOpen={onOpen}
      />
      <PlaceLinks
        title="Related on other floors"
        pack={pack}
        places={graph.related(subjectId).map(asPlace)}
        onOpen={onOpen}
      />
    </>
  );
}

/** Builds a value the first time it is asked for, then reuses it. */
function once<T>(build: () => T): () => T {
  let value: { built: T } | undefined;
  return () => (value ??= { built: build() }).built;
}
