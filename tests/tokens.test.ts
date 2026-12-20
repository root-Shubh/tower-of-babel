import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/**
 * Guard for the design tokens (SVTOB-107). Raw colours and off-scale sizes live in tokens.css
 * and nowhere else; every colour has a dark value; the text and control colours keep their
 * contrast in both modes. jsdom does no layout, so this reads the stylesheets as text.
 */
const src = resolve(process.cwd(), "src");
const stylesRoot = join(src, "styles");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const cssFiles = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => f.endsWith(".css"))
  .map((f) => join(src, f));
const tokensPath = join(stylesRoot, "tokens.css");
const components = cssFiles.filter((f) => f !== tokensPath);
const tokens = stripComments(readFileSync(tokensPath, "utf8"));

/** The body of the first block that opens with `opener`, with nested braces balanced. */
function blockAfter(css: string, opener: string): string {
  const start = css.indexOf(opener);
  if (start < 0) throw new Error(`no block ${opener}`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(css.indexOf("{", start) + 1, i);
  }
  throw new Error(`unclosed block ${opener}`);
}

function variables(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const [, name, value] of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    map.set(name!, value!.trim());
  }
  return map;
}

const light = variables(blockAfter(tokens, ":root"));
const darkBlock = blockAfter(tokens, "@media (prefers-color-scheme: dark)");
const dark = new Map([...light, ...variables(darkBlock)]);

function resolveValue(value: string, vars: Map<string, string>): string {
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  return ref ? resolveValue(vars.get(ref[1]!) ?? "", vars) : value;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("token guard: no raw values outside tokens.css", () => {
  it("finds the component stylesheets", () => {
    expect(components.length).toBeGreaterThan(10);
  });

  it("uses no hex colour in any other stylesheet", () => {
    const offenders = components.flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(
        (m) => `${relative(src, file)}: ${m[0]}`,
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("sets every font size from the type scale or the reading ladder", () => {
    const offenders = components.flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(/font-size:\s*([^;]+);/g)]
        .map((m) => m[1]!.trim())
        .filter((value) => !/^var\(--(text|read)-[\w-]+\)$/.test(value) && value !== "inherit")
        .map((value) => `${relative(src, file)}: ${value}`),
    );
    expect(offenders).toEqual([]);
  });

  it("sets control heights from the two tap sizes", () => {
    const allowed = /^(0|100%|var\(--tap(-compact)?\)|calc\(.*var\(--tap\).*\))$/;
    const offenders = components.flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(/min-height:\s*([^;]+);/g)]
        .map((m) => m[1]!.trim())
        .filter((value) => !allowed.test(value))
        .map((value) => `${relative(src, file)}: ${value}`),
    );
    expect(offenders).toEqual([]);
  });

  it("takes radii from the three radius tokens", () => {
    const offenders = components.flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(/border-radius:\s*([^;]+);/g)]
        .map((m) => m[1]!.trim())
        .filter((value) => /\b\d+px\b/.test(value.replace(/var\([^)]*\)/g, "")))
        .map((value) => `${relative(src, file)}: ${value}`),
    );
    expect(offenders).toEqual([]);
  });
});

describe("token scales", () => {
  it("keeps the type scale to seven steps", () => {
    const steps = [...light.keys()].filter((name) => name.startsWith("--text-"));
    expect(steps).toHaveLength(7);
  });

  it("uses three radii and a 48px tap size with one smaller step", () => {
    expect([...light.keys()].filter((n) => n.startsWith("--radius-"))).toHaveLength(3);
    expect(light.get("--tap")).toBe("48px");
    expect(light.get("--tap-compact")).toBe("40px");
  });

  it("spaces on a 4px and 8px scale", () => {
    for (const [name, value] of light) {
      if (!/^--space-\d$/.test(name)) continue;
      expect(parseInt(value, 10) % 4).toBe(0);
    }
  });

  it("gives every colour token a dark value, except the fixed ones", () => {
    const darkOverrides = variables(darkBlock);
    const missing = [...light.keys()].filter(
      (name) => name.startsWith("--color-") && !darkOverrides.has(name),
    );
    expect(missing).toEqual([]);
    expect([...darkOverrides.keys()].filter((n) => !light.has(n))).toEqual([]);
  });
});

describe("contrast in both modes", () => {
  const modes = [
    ["light", light],
    ["dark", dark],
  ] as const;

  for (const [mode, vars] of modes) {
    const hex = (name: string) => {
      const value = resolveValue(vars.get(name) ?? "", vars);
      if (!/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error(`${name} is not a plain hex: ${value}`);
      return value;
    };

    // Text needs 4.5:1; borders and other UI shapes need 3:1.
    const text: [string, string][] = [
      ["--color-ink", "--color-bg"],
      ["--color-ink", "--color-surface"],
      ["--color-ink", "--color-surface-2"],
      ["--color-ink-muted", "--color-bg"],
      ["--color-ink-muted", "--color-surface"],
      ["--color-ink-muted", "--color-surface-2"],
      ["--color-accent", "--color-bg"],
      ["--color-accent", "--color-surface"],
      ["--color-accent-ink", "--color-accent"],
      ["--color-ink", "--color-danger-surface"],
      ["--color-danger", "--color-bg"],
      ["--color-plaque-ink", "--color-ground-bottom"],
      ["--color-sky-ink", "--color-sky-top"],
      ["--color-chip-gold-ink", "--color-chip-gold"],
      ["--color-chip-done-ink", "--color-chip-done"],
    ];
    const ui: [string, string][] = [
      ["--color-line-strong", "--color-bg"],
      ["--color-focus", "--color-bg"],
      ["--color-focus", "--color-surface"],
      ["--color-cat-0", "--color-bg"],
      ["--color-cat-1", "--color-bg"],
      ["--color-cat-2", "--color-bg"],
      ["--color-cat-3", "--color-bg"],
      ["--color-cat-4", "--color-bg"],
      ["--color-cat-5", "--color-bg"],
    ];

    for (const [fg, bg] of text) {
      it(`${mode}: ${fg} on ${bg} is at least 4.5:1`, () => {
        expect(contrast(hex(fg), hex(bg))).toBeGreaterThanOrEqual(4.5);
      });
    }
    for (const [fg, bg] of ui) {
      it(`${mode}: ${fg} against ${bg} is at least 3:1`, () => {
        expect(contrast(hex(fg), hex(bg))).toBeGreaterThanOrEqual(3);
      });
    }
  }

  it("keeps the six slice colours distinct", () => {
    for (const vars of [light, dark]) {
      const slots = [0, 1, 2, 3, 4, 5].map((i) => vars.get(`--color-cat-${i}`));
      expect(new Set(slots).size).toBe(6);
    }
  });
});
