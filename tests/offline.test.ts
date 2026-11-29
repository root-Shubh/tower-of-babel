// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Offline first (spec section 13): app source and the page shell must not
// reference remote resources or call network APIs. Licence and attribution URLs belong in
// content metadata, which is shown as text and never loaded as a resource.
const root = fileURLToPath(new URL("..", import.meta.url));
const scanned = ["src", "index.html"];
const remote = /\b(?:https?:)?\/\/(?!localhost\b)[a-z0-9-]+(?:\.[a-z0-9-]+)+/i;
const networkApis = /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/;

function listFiles(path: string): string[] {
  const full = join(root, path);
  if (statSync(full).isFile()) return [path];
  return readdirSync(full).flatMap((name: string) => listFiles(join(path, name)));
}

// The one exception (SVTOB-98, SVTOB-103): the online libraries, which the explorer opens on purpose.
const online = /^src[\\/]online[\\/]/;

const sources = scanned
  .flatMap(listFiles)
  .filter((file) => !/\.test\.tsx?$/.test(file) && !online.test(file));

describe("offline guarantee", () => {
  it("finds source files to scan", () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it.each(sources)("%s has no remote URLs or network APIs", (file) => {
    const text = readFileSync(join(root, file), "utf8");
    expect(text).not.toMatch(remote);
    expect(text).not.toMatch(networkApis);
  });

  it("detects a remote URL (self-check)", () => {
    expect("load https://cdn.example.com/x.js").toMatch(remote);
    expect("const x = fetch(url)").toMatch(networkApis);
  });
});

describe("network doorway", () => {
  it("lets only the online library use the device's network client", () => {
    const users = sources.filter((file) =>
      /CapacitorHttp|online\/net["']/.test(readFileSync(join(root, file), "utf8")),
    );
    expect(users).toEqual([]);
  });
});

describe("Android manifest", () => {
  it("asks for the internet and nothing more about the network", () => {
    const manifest = readFileSync(join(root, "android/app/src/main/AndroidManifest.xml"), "utf8");
    const permissions = [...manifest.matchAll(/uses-permission[^>]+android\.permission\.(\w+)/g)];
    expect(permissions.map((p) => p[1])).toEqual(["INTERNET"]);
    expect(manifest).not.toContain("usesCleartextTraffic");
  });
});
