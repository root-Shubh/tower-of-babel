import { useState } from "react";
import { addressFor, ELSEWHERE } from "./elsewhere";
import { chosen, PAGE, SOURCES } from "./sources";
import { loadCatalogs, storeCatalogs } from "./catalogs";
import { deviceNet, type Net, OnlineError, secure } from "./net";
import { parseOpds } from "./opds";
import { Progress, running } from "./Progress";
import type { Listing } from "./types";
import type { Downloads } from "./useDownloads";

interface Props {
  downloads: Downloads;
  onOpen: (place: string) => void;
  onBack: () => void;
  net?: Net;
}

type Tab = "search" | "catalog" | "elsewhere";

interface Report {
  name: string;
  state: "searching" | "done" | "failed";
  note: string;
}

interface Results {
  title: string;
  entries: Listing[];
  /** How each searched library answered. */
  reports?: Report[];
  next?: () => void;
}

/** The first of each list, then the second of each, and so on. */
function interleave<T>(lists: T[][]): T[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, i) =>
    lists.flatMap((list) => list.slice(i, i + 1)),
  ).flat();
}

/**
 * Finds books in open libraries and brings them to the bookshelf (SVTOB-98). Nothing is
 * requested until the explorer presses a button.
 */
export function OnlineLibrary({ downloads, onOpen, onBack, net = deviceNet }: Props) {
  const [source, setSource] = useState<Tab>("search");
  const [choice, setChoice] = useState("books");
  const [words, setWords] = useState("");
  const [address, setAddress] = useState("");
  const [catalogs, setCatalogs] = useState(loadCatalogs);
  const [results, setResults] = useState<Results>();
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");

  // One request at a time, with its own message while it runs.
  const run = async (doing: string, work: () => Promise<void>) => {
    setBusy(doing);
    setProblem("");
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof OnlineError ? error.message : "That did not work. Try again.");
    } finally {
      setBusy("");
    }
  };

  // Every chosen library is asked at once, and each one's books appear as it answers.
  const search = (query: string, page: number) =>
    run("Searching…", async () => {
      const libraries = chosen(choice);
      const several = libraries.length > 1;
      const found: Listing[][] = libraries.map(() => []);
      const reports: Report[] = libraries.map((l) => ({
        name: l.name,
        state: "searching",
        note: "searching…",
      }));
      let more = false;
      const show = () =>
        setResults({
          title: `“${query}”, page ${page}`,
          // Libraries take turns, so one long list cannot bury the others.
          entries: interleave(found),
          reports: [...reports],
          next: more ? () => void search(query, page + 1) : undefined,
        });
      show();
      await Promise.all(
        libraries.map(async (library, i) => {
          try {
            const entries = await library.search(net, query, page);
            found[i] = several ? entries.slice(0, 6) : entries;
            more ||= !several && entries.length >= PAGE;
            reports[i] = { name: library.name, state: "done", note: `${found[i]!.length} shown` };
          } catch (error) {
            const note = error instanceof OnlineError ? error.message : "It did not answer.";
            reports[i] = { name: library.name, state: "failed", note };
          }
          show();
        }),
      );
    });

  const browse = (url: string) =>
    run("Opening the catalogue…", async () => {
      const feed = parseOpds(await net.text(url), url);
      setResults({
        title: feed.title,
        entries: feed.entries,
        next: feed.next ? () => void browse(feed.next!) : undefined,
      });
    });

  const addCatalog = () => {
    let url: string;
    try {
      url = secure(address.trim());
    } catch (error) {
      setProblem(error instanceof OnlineError ? error.message : "That is not a web address.");
      return;
    }
    const next = [url, ...catalogs.filter((c) => c !== url)];
    setCatalogs(next);
    storeCatalogs(next);
    setAddress("");
    void browse(url);
  };

  const choose = (next: Tab) => {
    setSource(next);
    setResults(undefined);
    setProblem("");
  };

  return (
    <section className="shelves online" aria-labelledby="online-title">
      <button type="button" className="text-action" onClick={onBack}>
        ← Back
      </button>
      <h1 id="online-title" className="floor__title">
        Find books online
      </h1>
      <p className="card__empty">
        This screen uses the internet. Every library you search sees your search words and your
        internet address, and the one you download from sees which file. Nothing else is sent.
        Downloaded books then work offline.
      </p>
      <details className="online__safety">
        <summary>How downloads are checked</summary>
        <ul>
          <li>Only secure (https) addresses, and only EPUB and PDF files up to 60 MB.</li>
          <li>Internet Archive files must match its published fingerprint.</li>
          <li>
            A file that is not really a book, or a PDF with scripts or attachments, is thrown away.
          </li>
          <li>Nothing in a book is ever run or handed to another app.</li>
          <li>
            Nobody checks what a book says, and this is not a virus scanner. Add only catalogues you
            trust.
          </li>
        </ul>
      </details>

      <div className="online__sources" role="group" aria-label="Source">
        <button
          type="button"
          className="shelves__mode"
          aria-pressed={source === "search"}
          onClick={() => choose("search")}
        >
          Free libraries
        </button>
        <button
          type="button"
          className="shelves__mode"
          aria-pressed={source === "catalog"}
          onClick={() => choose("catalog")}
        >
          Other catalogues
        </button>
        <button
          type="button"
          className="shelves__mode"
          aria-pressed={source === "elsewhere"}
          onClick={() => choose("elsewhere")}
        >
          In your browser
        </button>
      </div>

      {source === "elsewhere" ? (
        <>
          <input
            className="name-form__input reader__find"
            type="search"
            aria-label="Words for the browser"
            placeholder="Search words (optional)"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
          <p className="card__empty">
            These open in your browser. Save an EPUB or PDF there, then add it from your bookshelf.
            Files fetched this way are not checked by the app.
          </p>
          <ul className="online__results">
            {ELSEWHERE.map((place) => (
              <li key={place.name} className="online__book">
                <a
                  className="online__link"
                  href={addressFor(place, words)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {place.name} ↗
                </a>
                <p className="online__detail">{place.why}</p>
              </li>
            ))}
          </ul>
        </>
      ) : source === "search" ? (
        <>
          <label className="view__field online__choice">
            Search in
            <select value={choice} onChange={(event) => setChoice(event.target.value)}>
              <option value="books">All book libraries</option>
              <option value="research">All research libraries</option>
              <option value="all">Everything</option>
              {SOURCES.map((library) => (
                <option key={library.id} value={library.id}>
                  {library.name}
                </option>
              ))}
            </select>
          </label>
          {SOURCES.filter((library) => library.id === choice).map((library) => (
            <p key={library.id} className="card__empty">
              {library.about}
            </p>
          ))}
          <form
            className="name-form"
            onSubmit={(event) => {
              event.preventDefault();
              void search(words.trim(), 1);
            }}
          >
            <input
              className="name-form__input"
              type="search"
              aria-label="Search free libraries"
              placeholder="Beekeeping, well digging…"
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
            <button type="submit" className="name-form__button" disabled={!words.trim() || !!busy}>
              Find
            </button>
          </form>
          <p className="online__warning">
            Nobody has checked these books and papers for this app. Old books, preprints and pages
            anyone can edit may be wrong or dangerous, especially on health and chemicals.
          </p>
        </>
      ) : (
        <>
          <form
            className="name-form"
            onSubmit={(event) => {
              event.preventDefault();
              addCatalog();
            }}
          >
            <input
              className="name-form__input"
              type="url"
              aria-label="Catalogue address"
              placeholder="https://… (OPDS)"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
            <button
              type="submit"
              className="name-form__button"
              disabled={!address.trim() || !!busy}
            >
              Open
            </button>
          </form>
          <p className="card__empty">
            Paste the OPDS address of a library or of your own book server.
          </p>
          {catalogs.length > 0 ? (
            <ul className="online__catalogs" aria-label="Your catalogues">
              {catalogs.map((url) => (
                <li key={url} className="saved__row">
                  <button
                    type="button"
                    className="note-card"
                    disabled={!!busy}
                    onClick={() => void browse(url)}
                  >
                    {url}
                  </button>
                  <button
                    type="button"
                    className="text-action"
                    aria-label={`Forget ${url}`}
                    onClick={() => {
                      const next = catalogs.filter((c) => c !== url);
                      setCatalogs(next);
                      storeCatalogs(next);
                    }}
                  >
                    Forget
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}

      {busy ? <p role="status">{busy}</p> : null}
      {problem ? (
        <p className="shelves__problems" role="alert">
          {problem}
        </p>
      ) : null}

      {results ? (
        <section aria-label="Results">
          <h2 className="floor__heading">{results.title}</h2>
          {results.reports ? (
            <ul className="online__reports" aria-label="Libraries searched">
              {results.reports.map((report) => (
                <li key={report.name} data-state={report.state}>
                  <strong>{report.name}:</strong> {report.note}
                </li>
              ))}
            </ul>
          ) : null}
          {results.entries.length === 0 && !busy ? (
            <p className="card__empty">Nothing found.</p>
          ) : null}
          <ul className="online__results">
            {results.entries.map((entry) => {
              const job = downloads.jobs[entry.id];
              return (
                <li key={entry.id} className="online__book">
                  <p className="online__title">{entry.title}</p>
                  <p className="online__source">
                    {entry.source.name} <span className="online__host">{entry.source.host}</span>
                  </p>
                  <p className="online__detail">
                    {[entry.author, entry.detail].filter(Boolean).join(" · ")}
                  </p>
                  {entry.open ? (
                    <button
                      type="button"
                      className="name-form__button"
                      disabled={!!busy}
                      onClick={() => void browse(entry.open!)}
                    >
                      Open
                    </button>
                  ) : job && running(job) ? (
                    <Progress job={job} />
                  ) : job?.phase === "done" ? (
                    <div className="online__files">
                      <p className="online__done">✓ On your bookshelf</p>
                      <ul className="online__checks" aria-label="Safety checks passed">
                        {job.checks?.map((check) => (
                          <li key={check}>{check}</li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className="name-form__button"
                        aria-label={`Read ${entry.title}`}
                        onClick={() => onOpen("own:" + job.bookId)}
                      >
                        Read
                      </button>
                    </div>
                  ) : (
                    <>
                      {job?.message ? (
                        <p className="shelves__problems" role="alert">
                          {job.message}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        className="name-form__button"
                        aria-label={`Add ${entry.title} to your bookshelf`}
                        onClick={() => downloads.start(entry)}
                      >
                        {job ? "Try again" : "Add to bookshelf"}
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {results.next ? (
            <button type="button" className="text-action" disabled={!!busy} onClick={results.next}>
              More results
            </button>
          ) : null}
        </section>
      ) : null}
    </section>
  );
}
