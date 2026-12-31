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
});
