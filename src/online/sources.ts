import { archiveFiles, searchArchive } from "./archive";
import { type Net, OnlineError } from "./net";
import type { Download, Listing } from "./types";

/**
 * The open libraries the app searches itself (SVTOB-103). Each needs no account, key or
 * personal detail, and offers files that can go straight onto the bookshelf. Results keep
 * the name and server they came from.
 */
export type Kind = "books" | "research";

export interface LibrarySource {
  id: string;
  name: string;
  host: string;
  kind: Kind;
  /** What to bear in mind about this library's contents. */
  about: string;
  search: (net: Net, words: string, page: number) => Promise<Listing[]>;
}

export const PAGE = 20;

type Json = Record<string, unknown>;

const unreadable = () =>
  new OnlineError("The library sent something that could not be read. Try later.");

function json(text: string): Json {
  try {
    return JSON.parse(text) as Json;
  } catch {
    throw unreadable();
  }
}

/** Follows a path into an answer, insisting on a list at the end. */
function listAt(value: unknown, ...path: string[]): Json[] {
  let at: unknown = value;
  for (const key of path) at = (at as Json | undefined)?.[key];
  if (!Array.isArray(at)) throw unreadable();
  return at as Json[];
}

const text = (value: unknown): string =>
  Array.isArray(value)
    ? text(value[0])
    : typeof value === "string"
      ? value.replace(/\s+/g, " ").trim()
      : typeof value === "number"
        ? String(value)
        : "";

const people = (names: unknown[]): string => {
  const known = names.map(text).filter(Boolean);
  return known.length > 3 ? `${known.slice(0, 3).join(", ")} and others` : known.join(", ");
};

/** Only secure links are ever offered. */
function link(url: unknown, format: Download["format"], size?: unknown): Download[] {
  const address = text(url);
  if (!address.startsWith("https://")) return [];
  const bytes = Number(size);
  return [{ format, url: address, ...(bytes > 0 ? { size: bytes } : {}) }];
}

function clean(words: string): string {
  const kept = words
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(AND|OR|NOT)\b/g, (w) => w.toLowerCase())
    .trim();
  if (!kept) throw new OnlineError("Type a few words to search for.");
  return kept;
}

const query = (base: string, params: Record<string, string | number>) =>
  `${base}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`;

function source(
  base: Omit<LibrarySource, "search">,
  search: (net: Net, words: string, page: number) => Promise<Omit<Listing, "source">[]>,
): LibrarySource {
  return {
    ...base,
    async search(net, words, page) {
      const found = await search(net, clean(words), page);
      return found.map((entry) => ({
        ...entry,
        id: `${base.id}:${entry.id}`,
        source: { name: base.name, host: base.host },
      }));
    },
  };
}

const archive: LibrarySource = {
  id: "archive",
  name: "Internet Archive",
  host: "archive.org",
  kind: "books",
  about: "Scanned books from before 1930. Old advice may be dangerous.",
  search: searchArchive,
};

const openLibrary = source(
  {
    id: "openlibrary",
    name: "Open Library",
    host: "openlibrary.org",
    kind: "books",
    about: "Public books, fetched from the Internet Archive. Can be slow.",
  },
  async (net, words, page) => {
    const url = query("https://openlibrary.org/search.json", {
      q: `${words} ebook_access:public`,
      fields: "key,title,author_name,first_publish_year,ia,ebook_access",
      limit: PAGE,
      page,
    });
    return listAt(json(await net.text(url)), "docs").flatMap((doc) => {
      const file = text(doc.ia);
      if (!file || doc.ebook_access !== "public") return [];
      return [
        {
          id: text(doc.key),
          title: text(doc.title) || file,
          author: people([doc.author_name].flat()),
          detail: text(doc.first_publish_year),
          downloads: [],
          lookup: (n: Net) => archiveFiles(n, file),
        },
      ];
    });
  },
);

async function wikiSearch(net: Net, site: string, words: string, page: number): Promise<string[]> {
  const url = query(`https://${site}/w/api.php`, {
    action: "query",
    list: "search",
    srsearch: words,
    srnamespace: 0,
    srlimit: PAGE,
    sroffset: (page - 1) * PAGE,
    format: "json",
  });
  return listAt(json(await net.text(url)), "query", "search")
    .map((hit) => text(hit.title))
    .filter(Boolean);
}

const wikisource = source(
  {
    id: "wikisource",
    name: "Wikisource",
    host: "wikisource.org",
    kind: "books",
    about: "Source texts transcribed by volunteers.",
  },
  async (net, words, page) =>
    (await wikiSearch(net, "en.wikisource.org", words, page)).map((title) => ({
      id: title,
      title,
      author: "",
      detail: "Transcribed text",
      downloads: link(
        query("https://ws-export.wmcloud.org/", { format: "epub", lang: "en", page: title }),
        "epub",
      ),
    })),
);

function wikiPages(id: string, name: string, site: string, about: string): LibrarySource {
  return source({ id, name, host: site, kind: "books", about }, async (net, words, page) =>
    (await wikiSearch(net, `en.${site}`, words, page)).map((title) => ({
      id: title,
      title,
      author: "",
      detail: "One page, as a PDF",
      downloads: link(
        `https://en.${site}/api/rest_v1/page/pdf/${encodeURIComponent(title.replace(/ /g, "_"))}`,
        "pdf",
      ),
    })),
  );
}

const standard = source(
  {
    id: "standard",
    name: "Standard Ebooks",
    host: "standardebooks.org",
    kind: "books",
    about: "Carefully made classics. Only its newest releases can be searched here.",
  },
  async (net, words, page) => {
    if (page > 1) return [];
    const xml = await net.text("https://standardebooks.org/feeds/atom/new-releases");
    const feed = new DOMParser().parseFromString(xml, "application/xml");
    if (feed.documentElement?.localName !== "feed") throw unreadable();
    const wanted = words.toLowerCase().split(" ");
    return [...feed.documentElement.children]
      .filter((child) => child.localName === "entry")
      .flatMap((entry) => {
        const get = (name: string) =>
          [...entry.children].find((c) => c.localName === name)?.textContent?.trim() ?? "";
        const title = get("title");
        const author = [...entry.getElementsByTagNameNS("*", "name")][0]?.textContent ?? "";
        const about = `${title} ${author} ${get("summary")}`.toLowerCase();
        const page = /^(https:\/\/standardebooks\.org\/ebooks\/[a-z0-9\-_/.]+)$/.exec(get("id"));
        if (!page || !wanted.every((word) => about.includes(word))) return [];
        const slug = page[1]!.split("/ebooks/")[1]!.split("/").join("_");
        return [
          {
            id: slug,
            title,
            author,
            detail: "Public domain classic",
            downloads: link(`${page[1]}/downloads/${slug}.epub?source=feed`, "epub"),
          },
        ];
      });
  },
);

const arxiv = source(
  {
    id: "arxiv",
    name: "arXiv",
    host: "arxiv.org",
    kind: "research",
    about: "Preprints: not peer reviewed.",
  },
  async (net, words, page) => {
    const url = query("https://export.arxiv.org/api/query", {
      search_query: words
        .split(" ")
        .map((w) => `all:${w}`)
        .join(" AND "),
      start: (page - 1) * PAGE,
      max_results: PAGE,
    });
    const feed = new DOMParser().parseFromString(await net.text(url), "application/xml");
    if (feed.documentElement?.localName !== "feed") throw unreadable();
    return [...feed.getElementsByTagNameNS("*", "entry")].flatMap((entry) => {
      const all = (name: string) => [...entry.getElementsByTagNameNS("*", name)];
      const pdf = all("link").find((l) => l.getAttribute("type") === "application/pdf");
      const downloads = link(pdf?.getAttribute("href")?.replace(/^http:/, "https:"), "pdf");
      if (!downloads.length) return [];
      return [
        {
          id: text(all("id")[0]?.textContent),
          title: text(all("title")[0]?.textContent) || "Untitled",
          author: people(all("name").map((n) => n.textContent)),
          detail: text(all("published")[0]?.textContent).slice(0, 4),
          downloads,
        },
      ];
    });
  },
);

const europePmc = source(
  {
    id: "europepmc",
    name: "Europe PMC",
    host: "europepmc.org",
    kind: "research",
    about: "Open-access medicine and life science papers.",
  },
  async (net, words, page) => {
    const url = query("https://www.ebi.ac.uk/europepmc/webservices/rest/search", {
      query: `${words} AND OPEN_ACCESS:y AND HAS_PDF:y`,
      format: "json",
      resultType: "core",
      pageSize: PAGE,
      page,
    });
    return listAt(json(await net.text(url)), "resultList", "result").flatMap((item) => {
      const urls = ((item.fullTextUrlList as Json | undefined)?.fullTextUrl ?? []) as Json[];
      const pdf = urls.find((u) => u.documentStyle === "pdf" && u.availabilityCode === "OA");
      const downloads = link(pdf?.url, "pdf");
      if (!downloads.length) return [];
      return [
        {
          id: text(item.id),
          title: text(item.title),
          author: text(item.authorString),
          detail: text(item.pubYear),
          downloads,
        },
      ];
    });
  },
);

const plos = source(
  {
    id: "plos",
    name: "PLOS",
    host: "journals.plos.org",
    kind: "research",
    about: "Peer-reviewed open-access journals.",
  },
  async (net, words, page) => {
    const url = query("https://api.plos.org/search", {
      q: `everything:(${words}) AND doc_type:full`,
      fl: "id,title,author,publication_date",
      rows: PAGE,
      start: (page - 1) * PAGE,
      wt: "json",
    });
    return listAt(json(await net.text(url)), "response", "docs").map((doc) => ({
      id: text(doc.id),
      title: text(doc.title) || text(doc.id),
      author: people([doc.author].flat()),
      detail: text(doc.publication_date).slice(0, 4),
      downloads: link(
        query("https://journals.plos.org/plosone/article/file", {
          id: text(doc.id),
          type: "printable",
        }),
        "pdf",
      ),
    }));
  },
);

const zenodo = source(
  {
    id: "zenodo",
    name: "Zenodo",
    host: "zenodo.org",
    kind: "research",
    about: "Anyone can deposit here; not all of it is reviewed.",
  },
  async (net, words, page) => {
    const url = query("https://zenodo.org/api/records", {
      q: words,
      type: "publication",
      access_status: "open",
      size: PAGE,
      page,
    });
    return listAt(json(await net.text(url)), "hits", "hits").flatMap((hit) => {
      const meta = (hit.metadata ?? {}) as Json;
      const downloads = ((hit.files ?? []) as Json[]).flatMap((file) => {
        const name = text(file.key).toLowerCase();
        const format = name.endsWith(".pdf") ? "pdf" : name.endsWith(".epub") ? "epub" : null;
        const href = (file.links as Json | undefined)?.self;
        return format ? link(href, format, file.size) : [];
      });
      if (!downloads.length) return [];
      return [
        {
          id: text(hit.id),
          title: text(meta.title),
          author: people(((meta.creators ?? []) as Json[]).map((c) => c.name)),
          detail: text(meta.publication_date).slice(0, 4),
          downloads: downloads.slice(0, 2),
        },
      ];
    });
  },
);

const hal = source(
  {
    id: "hal",
    name: "HAL",
    host: "hal.science",
    kind: "research",
    about: "French open research archive.",
  },
  async (net, words, page) => {
    const url = query("https://api.archives-ouvertes.fr/search/", {
      q: words,
      fq: "submitType_s:file",
      fl: "halId_s,title_s,authFullName_s,producedDateY_i,fileMain_s",
      rows: PAGE,
      start: (page - 1) * PAGE,
      wt: "json",
    });
    return listAt(json(await net.text(url)), "response", "docs").flatMap((doc) => {
      const downloads = link(doc.fileMain_s, "pdf");
      if (!downloads.length) return [];
      return [
        {
          id: text(doc.halId_s) || downloads[0]!.url,
          title: text(doc.title_s),
          author: people([doc.authFullName_s].flat()),
          detail: text(doc.producedDateY_i),
          downloads,
        },
      ];
    });
  },
);

const openAlex = source(
  {
    id: "openalex",
    name: "OpenAlex",
    host: "openalex.org",
    kind: "research",
    about: "Index of open papers. A small daily allowance without a key.",
  },
  async (net, words, page) => {
    const url = query("https://api.openalex.org/works", {
      search: words,
      filter: "open_access.is_oa:true",
      "per-page": PAGE,
      page,
    });
    return listAt(json(await net.text(url)), "results").flatMap((work) => {
      const best = (work.best_oa_location ?? {}) as Json;
      const downloads = link(best.pdf_url, "pdf");
      if (!downloads.length) return [];
      const authors = ((work.authorships ?? []) as Json[]).map(
        (a) => (a.author as Json | undefined)?.display_name,
      );
      return [
        {
          id: text(work.id),
          title: text(work.display_name),
          author: people(authors),
          // The file is kept by the publisher, so its server is named.
          detail: `${text(work.publication_year)} · file at ${new URL(downloads[0]!.url).host}`,
          downloads,
        },
      ];
    });
  },
);

const doaj = source(
  {
    id: "doaj",
    name: "DOAJ",
    host: "doaj.org",
    kind: "research",
    about: "Open journals. Only articles with a direct PDF are listed.",
  },
  async (net, words, page) => {
    const url = query(`https://doaj.org/api/search/articles/${encodeURIComponent(words)}`, {
      pageSize: PAGE * 3,
      page,
    });
    return listAt(json(await net.text(url)), "results").flatMap((item) => {
      const bib = (item.bibjson ?? {}) as Json;
      const pdf = ((bib.link ?? []) as Json[]).find(
        (l) => /pdf/i.test(text(l.content_type)) || /\.pdf($|\?)/i.test(text(l.url)),
      );
      const downloads = link(pdf?.url, "pdf");
      if (!downloads.length) return [];
      return [
        {
          id: text(item.id),
          title: text(bib.title),
          author: people(((bib.author ?? []) as Json[]).map((a) => a.name)),
          detail: `${text(bib.year)} · file at ${new URL(downloads[0]!.url).host}`,
          downloads,
        },
      ];
    });
  },
);

export const SOURCES: readonly LibrarySource[] = [
  archive,
  openLibrary,
  wikisource,
  standard,
  wikiPages("wikibooks", "Wikibooks", "wikibooks.org", "Open textbooks anyone can edit."),
  wikiPages("wikipedia", "Wikipedia", "wikipedia.org", "Encyclopedia articles anyone can edit."),
  europePmc,
  plos,
  arxiv,
  hal,
  zenodo,
  openAlex,
  doaj,
];

/** What can be searched at once: everything, one kind, or one library. */
export function chosen(choice: string): LibrarySource[] {
  return SOURCES.filter((s) => choice === "all" || s.kind === choice || s.id === choice);
}
