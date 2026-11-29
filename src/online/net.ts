import { CapacitorHttp, type HttpResponse } from "@capacitor/core";
import { MAX_DOWNLOAD } from "./types";

/**
 * The app's only doorway to the internet (SVTOB-98). Everything else works offline; the
 * offline test allows network code in this folder and nowhere else. Requests are made by
 * the device itself, only when the explorer asks, over HTTPS.
 */
export interface Net {
  text: (url: string) => Promise<string>;
  /** Fetches a file, reporting how many bytes have arrived. */
  bytes: (
    url: string,
    onProgress?: (received: number, total?: number) => void,
  ) => Promise<Uint8Array>;
}

export class OnlineError extends Error {}

/**
 * How much of a file is asked for at once (SVTOB-99). Each piece crosses from the device
 * to the app as text, several times its size in memory: a whole 40 MB book ran the phone
 * out of memory.
 */
export const CHUNK = 2 * 1024 * 1024;
const PATIENCE = 120_000;
const TRIES = 3;
const TOO_BIG = "That file is larger than 60 MB.";

export function secure(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new OnlineError("Only secure (https) addresses work.");
  return parsed.href;
}

const archive = (host: string) => host === "archive.org" || host.endsWith(".archive.org");

/** A redirect may not drop encryption, nor lead the Internet Archive's files elsewhere. */
function checkArrival(asked: string, arrived?: string): void {
  if (!arrived) return;
  const to = new URL(arrived, asked);
  if (to.protocol !== "https:" || (archive(new URL(asked).host) && !archive(to.host))) {
    throw new OnlineError("The library redirected somewhere unexpected, so nothing was kept.");
  }
}

async function get(
  url: string,
  responseType: "text" | "arraybuffer",
  headers: Record<string, string> = {},
): Promise<HttpResponse> {
  const address = secure(url);
  const unreachable = new OnlineError(
    "The library could not be reached. Check your internet connection.",
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A failure inside the device's network layer may never answer, so the wait has an end.
  const silence = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(unreachable), PATIENCE);
  });
  const request = CapacitorHttp.get({
    url: address,
    responseType,
    // A generic name: nothing about the explorer or the device is added.
    headers: { "User-Agent": "TowerOfBabel", ...headers },
    connectTimeout: 30_000,
    readTimeout: 60_000,
  }).catch(() => {
    throw unreachable;
  });
  const response = await Promise.race([request, silence]).finally(() => clearTimeout(timer));
  checkArrival(address, response.url);
  if (response.status < 200 || response.status >= 300) {
    throw new OnlineError(`The library answered with an error (${response.status}). Try later.`);
  }
  return response;
}

function toBytes(data: unknown): Uint8Array {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  // On a device, files arrive as base64.
  const raw = atob(String(data).replace(/\s+/g, ""));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** The whole file's size, from a "bytes 0-99/1234" header. */
function totalOf(response: HttpResponse): number | undefined {
  const header = Object.entries(response.headers ?? {}).find(
    ([name]) => name.toLowerCase() === "content-range",
  )?.[1];
  const total = Number(header?.split("/")[1]);
  return total > 0 ? total : undefined;
}

async function piece(url: string, from: number): Promise<HttpResponse> {
  const headers = {
    Range: `bytes=${from}-${from + CHUNK - 1}`,
    // Compressed pieces could not be joined together.
    "Accept-Encoding": "identity",
  };
  for (let attempt = 1; ; attempt++) {
    try {
      return await get(url, "arraybuffer", headers);
    } catch (error) {
      if (attempt >= TRIES) throw error;
    }
  }
}

export const deviceNet: Net = {
  async text(url) {
    const { data } = await get(url, "text");
    // The native layer parses JSON by itself, so it is turned back into text.
    return typeof data === "string" ? data : JSON.stringify(data);
  },
  async bytes(url, onProgress) {
    const parts: Uint8Array[] = [];
    let received = 0;
    let address = secure(url);
    for (;;) {
      const response = await piece(address, received);
      const part = toBytes(response.data);
      const total = totalOf(response);
      if ((total ?? 0) > MAX_DOWNLOAD || received + part.length > MAX_DOWNLOAD) {
        throw new OnlineError(TOO_BIG);
      }
      // A server that ignores the request for a piece sends the whole file at once.
      if (response.status !== 206) {
        if (received > 0) throw new OnlineError("The download was interrupted. Try again.");
        onProgress?.(part.length, part.length);
        return part;
      }
      parts.push(part);
      received += part.length;
      onProgress?.(received, total);
      // Later pieces go straight to wherever the first one was redirected.
      if (response.url?.startsWith("https://")) address = response.url;
      if (total ? received >= total : part.length < CHUNK) break;
      if (part.length === 0) throw new OnlineError("The download was interrupted. Try again.");
    }
    const file = new Uint8Array(received);
    let at = 0;
    for (const part of parts) {
      file.set(part, at);
      at += part.length;
    }
    return file;
  },
};
