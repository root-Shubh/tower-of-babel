import { useMemo, useState } from "react";
import { search, type Hit, type HitKind, type Index } from "./index";

interface Props {
  index: Index;
  /** The search to show on opening, so coming back keeps the results. */
  initialQuery?: string;
  onSearched: (query: string, hits: number) => void;
  onOpen: (hit: Hit) => void;
}

const KIND_LABEL: Record<HitKind, string> = {
  floor: "Floors",
  subject: "Subjects",
  book: "Books",
  own: "Your books",
};
const ONE: Record<HitKind, string> = {
  floor: "Floor",
  subject: "Subject",
  book: "Book",
  own: "Your book",
};

/**
 * Search across floors, subjects and books (SVTOB-79). Results can be narrowed by kind.
 * Each search that is submitted is recorded in the adventure log.
 */
export function SearchView({ index, initialQuery = "", onSearched, onOpen }: Props) {
  const [text, setText] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<HitKind | "all">("all");

  const result = useMemo(() => search(index, query), [index, query]);
  const hits = kind === "all" ? result.hits : result.hits.filter((h) => h.doc.kind === kind);

  return (
    <section className="search" aria-labelledby="search-title">
      <h1 id="search-title" className="floor__title">
        Search the Tower
      </h1>
      <form
        className="search__form"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(text.trim());
          if (text.trim() !== "") onSearched(text.trim(), total(search(index, text.trim()).facets));
        }}
      >
        <label className="notes__label" htmlFor="search-input">
          Search floors, subjects and books
        </label>
        <input
          id="search-input"
          className="search__input"
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="submit" className="primary-action">
          Search
        </button>
      </form>

      {query === "" ? (
        <p className="floor__note">Try a word such as “water”, “bronze” or “electricity”.</p>
      ) : (
        <>
          <div className="search__facets" role="group" aria-label="Narrow by kind">
            {(["all", "floor", "subject", "book", "own"] as const).map((option) => {
              const count = option === "all" ? total(result.facets) : result.facets[option];
              return (
                <button
                  key={option}
                  type="button"
                  className="search__facet"
                  aria-pressed={kind === option}
                  onClick={() => setKind(option)}
                >
                  {option === "all" ? "All" : KIND_LABEL[option]} ({count})
                </button>
              );
            })}
          </div>

          {hits.length === 0 ? (
            <p className="floor__note">
              Nothing matches “{query}”. Check the spelling or try a shorter word.
            </p>
          ) : (
            <ol className="search__results">
              {hits.map((hit) => (
                <li key={`${hit.doc.kind}-${hit.doc.id}`}>
                  <button type="button" className="search__hit" onClick={() => onOpen(hit)}>
                    <span className="search__kind">{ONE[hit.doc.kind]}</span>
                    <span className="search__title">{hit.doc.title}</span>
                    <span className="search__snippet">{hit.snippet}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}

function total(facets: Record<HitKind, number>): number {
  return Object.values(facets).reduce((sum, n) => sum + n, 0);
}
