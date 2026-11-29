interface Props {
  onSearch: () => void;
  /** A control belonging to the screen, shown beside search. */
  children?: React.ReactNode;
}

/**
 * The bar above every screen (SVTOB-96). It takes its own space, so nothing floats over
 * what is being read, and a screen's own control sits in it beside search.
 */
export function TopBar({ onSearch, children }: Props) {
  return (
    <nav className="topbar" aria-label="Top bar">
      <button type="button" className="topbar__control topbar__search" onClick={onSearch}>
        <svg className="topbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 21 21" />
        </svg>
        {children ? "Search" : "Search the library"}
      </button>
      {children}
    </nav>
  );
}
