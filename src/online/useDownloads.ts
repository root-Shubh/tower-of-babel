import { useCallback, useRef, useState } from "react";
import { archiveFiles } from "./archive";
import { deviceNet, type Net, OnlineError } from "./net";
import { checkFile, inspectPdf, type PdfInspector } from "./safety";
import { type Download, fileName, type Listing, MAX_DOWNLOAD } from "./types";

export interface Job {
  id: string;
  title: string;
  phase: "waiting" | "fetching" | "checking" | "adding" | "done" | "failed";
  received: number;
  total?: number;
  /** Why it failed. */
  message?: string;
  /** The new book on the shelf. */
  bookId?: string;
  /** Safety checks the file passed. */
  checks?: string[];
}

export interface Downloads {
  jobs: Readonly<Record<string, Job>>;
  start: (entry: Listing) => void;
}

/** Files worth trying, smallest first: it arrives soonest and is least likely to fail. */
export function candidates(files: readonly Download[]): Download[] {
  return files
    .filter((file) => (file.size ?? 0) <= MAX_DOWNLOAD)
    .sort((a, b) => (a.size ?? MAX_DOWNLOAD) - (b.size ?? MAX_DOWNLOAD));
}

/**
 * Books on their way to the shelf (SVTOB-99). Held by the app itself, so a download goes
 * on when the explorer leaves the screen. One runs at a time, to spare the memory.
 */
export function useDownloads(
  onAdd: (files: File[], from?: string) => Promise<string[]>,
  net: Net = deviceNet,
  inspect: PdfInspector = inspectPdf,
): Downloads {
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const queue = useRef(Promise.resolve());
  const active = useRef(new Set<string>());

  const start = useCallback(
    (entry: Listing) => {
      if (active.current.has(entry.id)) return;
      active.current.add(entry.id);
      const set = (change: Partial<Job>) =>
        setJobs((all) => ({
          ...all,
          [entry.id]: {
            ...{ id: entry.id, title: entry.title, phase: "waiting", received: 0 },
            ...all[entry.id],
            ...change,
          },
        }));
      set({ phase: "waiting", received: 0, total: undefined, message: undefined });

      const fetchBook = async () => {
        set({ phase: "fetching" });
        const offered = entry.downloads.length
          ? entry.downloads
          : await archiveFiles(net, entry.id);
        if (!offered.length) throw new OnlineError("This book has no file that can be downloaded.");
        const files = candidates(offered);
        if (!files.length) throw new OnlineError("Every file of this book is larger than 60 MB.");
        let failure: unknown = new OnlineError("The file arrived but could not be read.");
        // If one format cannot be fetched or read, the other is tried.
        for (const file of files) {
          try {
            set({ phase: "fetching", received: 0, total: file.size });
            const data = await net.bytes(file.url, (received, total) =>
              set({ received, total: total ?? file.size }),
            );
            set({ phase: "checking" });
            const checks = await checkFile(data, file, inspect);
            set({ phase: "adding" });
            const name = fileName(entry.title, file.format);
            const from = `${entry.source.name} (${entry.source.host})`;
            const [bookId] = await onAdd([new File([data.slice()], name)], from);
            if (bookId) return set({ phase: "done", bookId, checks });
            failure = new OnlineError("The file arrived but could not be read.");
          } catch (error) {
            failure = error;
          }
        }
        throw failure;
      };

      queue.current = queue.current.then(() =>
        fetchBook()
          .catch((error: unknown) =>
            set({
              phase: "failed",
              message:
                error instanceof OnlineError ? error.message : "That did not work. Try again.",
            }),
          )
          .finally(() => active.current.delete(entry.id)),
      );
    },
    [net, onAdd, inspect],
  );

  return { jobs, start };
}
