/**
 * Libraries the app does not search itself (SVTOB-103), with the reason. Each opens in the
 * phone's browser; a file saved there can be added from the bookshelf.
 */
export interface Elsewhere {
  name: string;
  /** Address to open, with {q} where the search words go. */
  url: string;
  why: string;
}

const KEY = "Its programs need a personal key.";
const NO_API = "It offers no search for apps.";
const REFUSED = "It refused automated requests when tested.";
const SILENT = "It did not answer when tested.";
const NO_FILE = "It describes works but does not hand over their files.";

export const ELSEWHERE: readonly Elsewhere[] = [
  {
    name: "Project Gutenberg",
    url: "https://www.gutenberg.org/ebooks/search/?query={q}",
    why: "It asks apps to give a contact address.",
  },
  { name: "Gutendex", url: "https://gutendex.com/books?search={q}", why: SILENT },
  { name: "Google Books", url: "https://www.google.com/search?tbm=bks&q={q}", why: KEY },
  {
    name: "HathiTrust",
    url: "https://babel.hathitrust.org/cgi/ls?q1={q}&anyall1=all&lmt=ft",
    why: NO_API,
  },
  { name: "Library of Congress", url: "https://www.loc.gov/books/?q={q}", why: REFUSED },
  {
    name: "World Digital Library",
    url: "https://www.loc.gov/collections/world-digital-library/?q={q}",
    why: REFUSED,
  },
  { name: "Europeana", url: "https://www.europeana.eu/en/search?query={q}", why: KEY },
  { name: "DOAB", url: "https://directory.doabooks.org/discover?query={q}", why: REFUSED },
  { name: "OAPEN", url: "https://library.oapen.org/discover?query={q}", why: REFUSED },
  { name: "MIT OpenCourseWare", url: "https://ocw.mit.edu/search/?q={q}", why: NO_FILE },
  { name: "Semantic Scholar", url: "https://www.semanticscholar.org/search?q={q}", why: KEY },
  { name: "CORE", url: "https://core.ac.uk/search?q={q}", why: KEY },
  { name: "NCBI Bookshelf", url: "https://www.ncbi.nlm.nih.gov/books/?term={q}", why: NO_FILE },
  { name: "Crossref", url: "https://search.crossref.org/?q={q}", why: NO_FILE },
  { name: "Unpaywall", url: "https://unpaywall.org/", why: "It requires an email address." },
  {
    name: "SSRN",
    url: "https://papers.ssrn.com/sol3/results.cfm?txtKey_Words={q}",
    why: NO_API,
  },
  { name: "bioRxiv", url: "https://www.biorxiv.org/search/{q}", why: "Apps cannot search it." },
  { name: "NASA ADS", url: "https://ui.adsabs.harvard.edu/search/q={q}", why: KEY },
  { name: "OpenAIRE", url: "https://explore.openaire.eu/search/find?fv0={q}", why: NO_FILE },
  { name: "Wikidata", url: "https://www.wikidata.org/w/index.php?search={q}", why: NO_FILE },
  { name: "DBpedia", url: "https://www.dbpedia.org/", why: SILENT },
  { name: "Digital Public Library of America", url: "https://dp.la/search?q={q}", why: KEY },
  { name: "Smithsonian Open Access", url: "https://collections.si.edu/search?q={q}", why: KEY },
  { name: "British Library", url: "https://www.bl.uk/", why: NO_API },
  {
    name: "Internet History Sourcebooks",
    url: "https://sourcebooks.fordham.edu/",
    why: NO_API,
  },
  {
    name: "Biodiversity Heritage Library",
    url: "https://www.biodiversitylibrary.org/search?searchTerm={q}",
    why: KEY,
  },
  { name: "US National Archives", url: "https://catalog.archives.gov/search?q={q}", why: KEY },
];

export const addressFor = (place: Elsewhere, words: string) =>
  place.url.replace("{q}", encodeURIComponent(words.trim()));
