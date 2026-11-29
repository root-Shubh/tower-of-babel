import { OnlineError } from "./net";
import type { Download, Listing } from "./types";

/**
 * Reads an OPDS catalogue, the Atom feed many open libraries and home book servers publish
 * (SVTOB-98). Only secure links are followed, and only EPUB and PDF files are offered.
 */
export interface Feed {
  title: string;
  entries: Listing[];
  next?: string;
}

const children = (parent: Element, name: string) =>
  [...parent.children].filter((child) => child.localName === name);

const textOf = (parent: Element, name: string) =>
  children(parent, name)[0]?.textContent?.trim() ?? "";

function resolve(href: string | null, base: string): string | undefined {
  if (!href) return undefined;
  try {
    const url = new URL(href, base);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function formatOfType(type: string): Download["format"] | undefined {
  if (type.startsWith("application/epub+zip")) return "epub";
  if (type.startsWith("application/pdf")) return "pdf";
  return undefined;
}

export function parseOpds(xml: string, base: string): Feed {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  const feed = document.documentElement;
  if (feed?.localName !== "feed" || document.getElementsByTagName("parsererror").length) {
    throw new OnlineError("That address is not a book catalogue (OPDS).");
  }

  const source = { name: textOf(feed, "title") || "Catalogue", host: new URL(base).host };

  const entries = children(feed, "entry").flatMap((entry, index): Listing[] => {
    const downloads: Download[] = [];
    let open: string | undefined;
    for (const link of children(entry, "link")) {
      const rel = link.getAttribute("rel") ?? "";
      const type = link.getAttribute("type") ?? "";
      const url = resolve(link.getAttribute("href"), base);
      if (!url) continue;
      const format = formatOfType(type);
      // Buying, borrowing and sampling need accounts, so only free copies are offered.
      const free = /acquisition(\/open-access)?$/.test(rel);
      if (format && free && !downloads.some((d) => d.format === format)) {
        const size = Number(link.getAttribute("length"));
        downloads.push({ format, url, ...(size > 0 ? { size } : {}) });
      } else if (type.startsWith("application/atom+xml") && rel !== "self") {
        open ??= url;
      }
    }
    if (!downloads.length && !open) return [];
    const author = children(entry, "author")[0];
    return [
      {
        id: textOf(entry, "id") || String(index),
        // Files kept on another server are named, so nothing arrives from an unseen place.
        source: {
          name: source.name,
          host: downloads[0] ? new URL(downloads[0].url).host : source.host,
        },
        title: textOf(entry, "title") || "Untitled",
        author: author ? textOf(author, "name") : "",
        detail: (textOf(entry, "summary") || textOf(entry, "content")).slice(0, 160),
        downloads,
        ...(downloads.length ? {} : { open }),
      },
    ];
  });

  const next = children(feed, "link").find((link) => link.getAttribute("rel") === "next");
  return {
    title: textOf(feed, "title") || "Catalogue",
    entries,
    next: resolve(next?.getAttribute("href") ?? null, base),
  };
}
