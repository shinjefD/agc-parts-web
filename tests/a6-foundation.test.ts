import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const tokensCss = readFileSync(join(root, "src/web/tokens.css"), "utf8");
const stylesCss = readFileSync(join(root, "src/web/styles.css"), "utf8");

function parseVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[match[1]] = match[2].trim().replace(/\s+/g, " ");
  }
  return vars;
}

const lightBlock = tokensCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
const darkBlock =
  tokensCss.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)?.[1] ?? "";
const light = parseVars(lightBlock);
const dark = { ...light, ...parseVars(darkBlock) };

type Color = [number, number, number, number];

function parseColor(value: string): Color {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw =
      hex[1].length === 3
        ? [...hex[1]].map((c) => c + c).join("")
        : hex[1];
    return [
      parseInt(raw.slice(0, 2), 16),
      parseInt(raw.slice(2, 4), 16),
      parseInt(raw.slice(4, 6), 16),
      1,
    ];
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/i);
  if (rgba) {
    const parts = rgba[1].split(/[ ,/]+/).map(Number);
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  }
  throw new Error(`Unsupported test color: ${value}`);
}

function composite(fg: Color, bg: Color): Color {
  const a = fg[3];
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
    1,
  ];
}

function luminance(c: Color): number {
  const channel = (v: number) => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2])
  );
}

function contrast(a: Color, b: Color): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function worstGlassBackdrop(vars: Record<string, string>): Color[] {
  const bg = parseColor(vars["--bg"]);
  const glass = parseColor(vars["--glass-bg"]);
  return [1, 2, 3, 4].map((i) => {
    const aurora = composite(parseColor(vars[`--aurora-${i}`]), bg);
    return composite(glass, aurora);
  });
}

function collectTsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return collectTsxFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

describe("A6 Liquid Glass foundation", () => {
  it("defines every CSS variable used by the stylesheet and components", () => {
    const defined = new Set(
      [...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]),
    );
    const used = [
      ...[...(tokensCss + stylesCss).matchAll(/var\((--[a-z0-9-]+)/gi)],
      ...collectTsxFiles(join(root, "src/web")).flatMap((file) =>
        [...readFileSync(file, "utf8").matchAll(/var\((--[a-z0-9-]+)\)/gi)],
      ),
    ];
    const missing = used.map((m) => m[1]).filter((name) => !defined.has(name));
    expect([...new Set(missing)]).toEqual([]);
  });

  it("has no duplicate top-level selectors in the stylesheet", () => {
    const withoutComments = stylesCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const seen = new Set<string>();
    const duplicates: string[] = [];
    let depth = 0;
    let buffer = "";
    for (const char of withoutComments) {
      if (char === "{") {
        if (depth === 0) {
          const selector = buffer.trim().replace(/\s+/g, " ");
          if (selector && !selector.startsWith("@")) {
            if (seen.has(selector)) duplicates.push(selector);
            seen.add(selector);
          }
        }
        depth += 1;
        buffer = "";
      } else if (char === "}") {
        depth = Math.max(0, depth - 1);
        buffer = "";
      } else if (depth === 0) {
        buffer += char;
      }
    }
    expect(duplicates).toEqual([]);
  });

  it("keeps hardcoded colours out of components", () => {
    const offenders: string[] = [];
    const pattern = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
    for (const file of collectTsxFiles(join(root, "src/web"))) {
      const text = readFileSync(file, "utf8");
      if (pattern.test(text)) offenders.push(file.replace(root, ""));
    }
    expect(offenders).toEqual([]);
  });

  it("meets WCAG AA text contrast in light and dark palettes", () => {
    const failures: string[] = [];
    for (const [theme, vars] of Object.entries({ light, dark })) {
      const backdrops = [
        ...worstGlassBackdrop(vars),
        parseColor(vars["--bg"]),
        parseColor(vars["--surface-solid"]),
        parseColor(vars["--surface-dialog"]),
        parseColor(vars["--table-head-bg"]),
      ];
      for (const token of [
        "--text-1",
        "--text-2",
        "--text-3",
        "--accent",
        "--success",
        "--warning",
        "--danger",
      ]) {
        const fg = parseColor(vars[token]);
        for (const bg of backdrops) {
          const ratio = contrast(fg, bg);
          if (ratio < 4.5) {
            failures.push(`${theme} ${token} ${ratio.toFixed(2)}`);
          }
        }
      }
      for (const [bgToken, textToken] of [
        ["--btn-primary-bg", "--btn-primary-text"],
        ["--btn-danger-bg", "--btn-danger-text"],
      ] as const) {
        const stops = [
          ...vars[bgToken].matchAll(/#[0-9a-f]{6}/gi),
        ].map((m) => parseColor(m[0]));
        const text = parseColor(vars[textToken]);
        for (const stop of stops) {
          const ratio = contrast(text, stop);
          if (ratio < 4.5) {
            failures.push(`${theme} ${textToken} ${ratio.toFixed(2)}`);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("has dark page tokens and explicit color-scheme", () => {
    expect(tokensCss).toMatch(/color-scheme:\s*light/);
    expect(tokensCss).toMatch(/color-scheme:\s*dark/);
    const bg = parseColor(dark["--bg"]);
    expect(luminance(bg)).toBeLessThan(0.05);
  });
});
