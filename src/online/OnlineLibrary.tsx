import { useState } from "react";
import { searchArchive } from "./archive";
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

type Source = "archive" | "catalog";

interface Results {
  title: string;
  entries: Listing[];
  next?: () => void;
}

/**
 * Finds books in open libraries and brings them to the bookshelf (SVTOB-98). Nothing is
 * requested until the explorer presses a button.
 */
export function OnlineLibrary({ downloads, onOpen, onBack, net = deviceNet }: Props) {
  const [source, setSource] = useState<Source>("archive");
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

  const search = (query: string, page: number) =>
    run("Searching…", async () => {
      const entries = await searchArchive(net, query, page);
      setResults({
        title: `Internet Archive: “${query}”, page ${page}`,
        entries,
        next: entries.length === 20 ? () => void search(query, page + 1) : undefined,
      });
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

  const choose = (next: Source) => {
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
        This screen uses the internet. The library you search sees your search words, the books you
        fetch and your internet address. Nothing else is sent. Downloaded books then work offline.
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
          aria-pressed={source === "archive"}
          onClick={() => choose("archive")}
        >
          Internet Archive
        </button>
        <button
          type="button"
          className="shelves__mode"
          aria-pressed={source === "catalog"}
          onClick={() => choose("catalog")}
        >
          Other catalogues
        </button>
      </div>

      {source === "archive" ? (
        <>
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
              aria-label="Search old books"
              placeholder="Beekeeping, well digging…"
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
            <button type="submit" className="name-form__button" disabled={!words.trim() || !!busy}>
              Find
            </button>
          </form>
          <p className="online__warning">
            Only books published before 1930. Their advice on health, chemicals and safety may be
            wrong or dangerous.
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
          {results.entries.length === 0 ? <p className="card__empty">Nothing found.</p> : null}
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
