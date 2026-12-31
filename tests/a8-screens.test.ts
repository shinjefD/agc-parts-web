import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const webDir = join(root, "src/web");
const read = (relative: string) => readFileSync(join(webDir, relative), "utf8");

describe("A8 screen application", () => {
  it("sign in keeps a masked numeric PIN and accessible sign-in form", () => {
    const source = read("pages/Login.tsx");
    expect(source).toContain('autoComplete="username"');
    expect(source).toContain('autoComplete="current-password"');
    expect(source).toContain('type="password"');
    expect(source).toContain('inputMode="numeric"');
    expect(source).toContain('role="alert"');
  });

  it("dashboard formats money as PHP and uses responsive list layout", () => {
    const source = read("pages/Dashboard.tsx");
    expect(source).toContain('currency: "PHP"');
    expect(source).toContain("toLocaleString");
    expect((source.match(/className="list-row"/g) ?? []).length).toBeGreaterThan(0);
  });

  it("dashboard tables render rows as cards on phones", () => {
    const styles = readFileSync(join(root, "src/web/styles.css"), "utf8");
    expect(styles).toContain(".glass-table--card-rows");
    expect(styles).toContain("attr(data-label)");
  });

  it("pricelist right-aligns numbers, labels cells and formats money as PHP", () => {
    const source = read("pages/Products.tsx");
    expect((source.match(/GlassTableCell numeric/g) ?? []).length).toBeGreaterThan(0);
    expect((source.match(/label="/g) ?? []).length).toBeGreaterThan(0);
    expect(source).toContain("toLocaleString");
    expect(source).not.toMatch(/\.toFixed\(2\)/);
  });

  it("stocks right-aligns numbers, labels cells and formats money as PHP", () => {
    const source = read("pages/Stocks.tsx");
    expect((source.match(/GlassTableCell numeric/g) ?? []).length).toBeGreaterThan(0);
    expect((source.match(/label="/g) ?? []).length).toBeGreaterThan(0);
    expect(source).toContain("currency: \"PHP\"");
  });
});
