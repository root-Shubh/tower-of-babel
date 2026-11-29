import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { App as NativeApp } from "@capacitor/app";
import { floorsInOrder, loadCorePack, subjectsOnFloor } from "../content/library";
import { HomeBase } from "../homebase/HomeBase";
import { addNote, deleteNote, editNote, loadNotes, type Note, saveNotes } from "../notes/notes";
import { NotesPanel } from "../notes/NotesPanel";
import { appendEntry, loadLog, type LogEntry, saveLog } from "../log/adventureLog";
import { buildIndex, type Hit } from "../search";
import { SearchView } from "../search/SearchView";
import { loadVisitedFloors, saveVisitedFloors } from "../progress/visitedFloors";
import { FloorView } from "../tower/FloorView";
import { BookView } from "../tower/BookView";
import { SubjectView } from "../tower/SubjectView";
import { TowerView } from "../tower/TowerView";
import { EnvironmentSwitch } from "./EnvironmentSwitch";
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
  const [, setLog] = useState<LogEntry[]>(loadLog);
  const index = useMemo(() => buildIndex(pack), [pack]);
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

  const enterFloor = useCallback(
    (floorId: string) => {
      navigate({ type: "push", location: { screen: "floor", floorId } });
      record({
        type: "visit",
        place: "floor:" + floorId,
        label: floorTitle(floors, floorId),
        at: new Date().toISOString(),
      });
      setVisited((prev) => {
        if (prev.has(floorId)) return prev;
        const next = new Set(prev).add(floorId);
        saveVisitedFloors(next);
        return next;
      });
    },
    [navigate, record, floors],
  );

  const openBook = useCallback(
    (bookId: string) => {
      const current = currentEntry(state).location;
      if (current.screen !== "subject") return;
      navigate({
        type: "push",
        location: {
          screen: "book",
          floorId: current.floorId,
          subjectId: current.subjectId,
          bookId,
        },
      });
      const book = pack.books.find((b) => b.id === bookId);
      record({
        type: "visit",
        place: "book:" + bookId,
        label: book?.title ?? bookId,
        at: new Date().toISOString(),
      });
    },
    [navigate, state, record, pack],
  );

  const openHit = useCallback(
    (hit: Hit) => {
      const doc = hit.doc;
      const at = new Date().toISOString();
      if (doc.kind === "floor") {
        enterFloor(doc.id);
      } else if (doc.kind === "subject") {
        navigate({
          type: "push",
          location: { screen: "subject", floorId: doc.floorId, subjectId: doc.id },
        });
        record({ type: "visit", place: "subject:" + doc.id, label: doc.title, at });
      } else {
        navigate({
          type: "push",
          location: {
            screen: "book",
            floorId: doc.floorId,
            subjectId: doc.subjectId ?? "",
            bookId: doc.id,
          },
        });
        record({ type: "visit", place: "book:" + doc.id, label: doc.title, at });
      }
    },
    [enterFloor, navigate, record],
  );

  const openSubject = useCallback(
    (subjectId: string) => {
      const current = currentEntry(state).location;
      if (current.screen !== "floor") return;
      navigate({
        type: "push",
        location: { screen: "subject", floorId: current.floorId, subjectId },
      });
      const subject = pack.subjects.find((s) => s.id === subjectId);
      record({
        type: "visit",
        place: "subject:" + subjectId,
        label: subject?.title ?? subjectId,
        at: new Date().toISOString(),
      });
    },
    [navigate, state, record, pack],
  );

  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = entry.scrollTop;
  }, [entry]);

  // Android hardware back button walks the history instead of closing the app.
  useEffect(() => {
    const listener = NativeApp.addListener("backButton", () => navigate({ type: "back" }));
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [navigate]);

  useEffect(() => {
    if (!state.exitRequested) return;
    dispatch({ type: "exitHandled" });
    NativeApp.exitApp().catch(() => {
      // Not available on the web build; staying on the Home Base is the right outcome.
    });
  }, [state.exitRequested]);

  const location = entry.location;
  let screen: React.ReactNode;
  if (location.screen === "home") {
    screen = <HomeBase onEnterTower={() => navigate({ type: "switch", environment: "tower" })} />;
  } else if (location.screen === "search") {
    screen = (
      <SearchView
        index={index}
        onSearched={(query, hits) =>
          record({ type: "search", query, hits, at: new Date().toISOString() })
        }
        onOpen={openHit}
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
        <BookView book={book} onBack={() => navigate({ type: "back" })} />
      ) : (
        <TowerView floors={floors} visited={visited} onEnterFloor={enterFloor} />
      );
  } else if (location.screen === "floor" || location.screen === "subject") {
    const floor = floors.find((f) => f.id === location.floorId);
    const subjects = floor ? subjectsOnFloor(pack, floor.id) : [];
    if (!floor) {
      screen = <TowerView floors={floors} visited={visited} onEnterFloor={enterFloor} />;
    } else if (location.screen === "subject") {
      const subject = subjects.find((s) => s.id === location.subjectId);
      screen = subject ? (
        <SubjectView
          floor={floor}
          subject={subject}
          books={pack.books.filter((b) => b.subjectId === subject.id)}
          onBack={() => navigate({ type: "back" })}
          onOpenBook={openBook}
        />
      ) : (
        <FloorView
          floor={floor}
          totalFloors={floors.length}
          subjects={subjects}
          onBack={() => navigate({ type: "back" })}
          onOpenSubject={openSubject}
        />
      );
    } else {
      screen = (
        <FloorView
          floor={floor}
          totalFloors={floors.length}
          subjects={subjects}
          onBack={() => navigate({ type: "back" })}
          onOpenSubject={openSubject}
        />
      );
    }
  } else {
    screen = <TowerView floors={floors} visited={visited} onEnterFloor={enterFloor} />;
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
      <button
        type="button"
        className="search-button"
        onClick={() => navigate({ type: "push", location: { screen: "search" } })}
      >
        Search
      </button>
      <main className="app__main" ref={mainRef}>
        {screen}
        {noteTarget ? (
          <NotesPanel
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

function floorTitle(floors: Array<{ id: string; title: string }>, floorId: string): string {
  return floors.find((f) => f.id === floorId)?.title ?? floorId;
}
