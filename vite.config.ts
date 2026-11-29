import { cpSync, createReadStream, existsSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/** Ships the PDF engine's fonts and character maps inside the app, so PDFs open offline. */
function pdfAssets(): Plugin {
  const source = resolve("node_modules/pdfjs-dist");
  const folders = ["cmaps", "standard_fonts", "wasm", "iccs"];
  return {
    name: "pdf-assets",
    configureServer(server) {
      server.middlewares.use("/pdfjs/", (request, response, next) => {
        const path = resolve(source, "." + (request.url ?? "").split("?")[0]);
        if (!path.startsWith(source) || !existsSync(path)) return next();
        createReadStream(path).pipe(response);
      });
    },
    writeBundle(options) {
      for (const folder of folders) {
        cpSync(resolve(source, folder), resolve(options.dir ?? "dist", "pdfjs", folder), {
          recursive: true,
        });
      }
    },
  };
}

// Relative base so the bundle loads from the Capacitor file scheme on Android and iOS.
export default defineConfig({
  base: "./",
  plugins: [react(), pdfAssets()],
  build: {
    outDir: "dist",
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
  },
});
