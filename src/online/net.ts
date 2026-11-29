import { CapacitorHttp } from "@capacitor/core";

/**
 * The app's only doorway to the internet (SVTOB-98). Everything else works offline; the
 * offline test allows network code in this folder and nowhere else. Requests are made by
 * the device itself, only when the explorer asks, over HTTPS.
 */
export interface Net {
  text: (url: string) => Promise<string>;
  bytes: (url: string) => Promise<Uint8Array>;
}

export class OnlineError extends Error {}

export function secure(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new OnlineError("Only secure (https) addresses work.");
  return parsed.href;
}

async function get(url: string, responseType: "text" | "arraybuffer"): Promise<unknown> {
  const address = secure(url);
  const response = await CapacitorHttp.get({
    url: address,
    responseType,
    // A generic name: nothing about the explorer or the device is added.
    headers: { "User-Agent": "TowerOfBabel" },
    connectTimeout: 30_000,
    readTimeout: 60_000,
  }).catch(() => {
    throw new OnlineError("The library could not be reached. Check your internet connection.");
  });
  if (response.status < 200 || response.status >= 300) {
    throw new OnlineError(`The library answered with an error (${response.status}). Try later.`);
  }
  return response.data;
}

export const deviceNet: Net = {
  async text(url) {
    const data = await get(url, "text");
    // The native layer parses JSON by itself, so it is turned back into text.
    return typeof data === "string" ? data : JSON.stringify(data);
  },
  async bytes(url) {
    const data = await get(url, "arraybuffer");
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    // On a device, files arrive as base64.
    const raw = atob(String(data).replace(/\s+/g, ""));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  },
};
