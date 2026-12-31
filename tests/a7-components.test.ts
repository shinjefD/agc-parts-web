import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const webDir = join(root, "src/web");
const read = (relative: string) =>
  readFileSync(join(webDir, relative), "utf8");

function collectFiles(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return collectFiles(full, pattern);
    return pattern.test(name) ? [full] : [];
  });
}

const tsxFiles = collectFiles(webDir, /\.tsx?$/);
const stylesCss = read("styles.css");
const tokensCss = read("tokens.css");

describe("A7 component system", () => {
  it("never calls browser alert, confirm or prompt", () => {
    const offenders: string[] = [];
    const blockPattern = /\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/;
    for (const file of tsxFiles) {
      const text = readFileSync(file, "utf8");
      if (blockPattern.test(text)) offenders.push(file.replace(root, ""));
    }
    expect(offenders).toEqual([]);
  });

  it("ships the shared A7 components with accessible defaults", () => {
    const required = [
      "components/Icon.tsx",
      "components/GlassBadge.tsx",
      "components/GlassCheckbox.tsx",
      "components/GlassDateInput.tsx",
      "components/GlassDialog.tsx",
      "components/GlassTextarea.tsx",
      "components/Pagination.tsx",
      "components/Skeleton.tsx",
      "components/Toast.tsx",
    ];
    for (const file of required) {
      expect(() => read(file)).not.toThrow();
    }

    const icon = read("components/Icon.tsx");
    expect(icon).toContain("IconSprite");
    for (const name of ["logo", "grid", "sale", "tag", "box", "users", "receipt", "invoice", "sun", "moon", "menu", "logout"]) {
      expect(icon).toContain(`id="i-${name}"`);
    }

    const button = read("components/GlassButton.tsx");
    expect(button).toMatch(/type\s*=\s*"button"/);
    expect(button).toContain("isLoading");
    expect(button).toContain("disabled={disabled || isLoading}");

    const dialog = read("components/GlassDialog.tsx");
    expect(dialog).toContain('role="dialog"');
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain('event.key === "Escape"');
    expect(dialog).toContain('event.key !== "Tab"');
    expect(dialog).toContain('document.body.style.overflow = "hidden"');

    const toast = read("components/Toast.tsx");
    expect(toast).toContain("ToastProvider");
    expect(toast).toContain("useToast");
    expect(toast).toContain('aria-live="polite"');

    const checkbox = read("components/GlassCheckbox.tsx");
    expect(checkbox).toContain('type="checkbox"');

    const input = read("components/GlassInput.tsx");
    expect(input).toContain('aria-invalid={error ? true : undefined}');
  });

  it("uses the floating sidebar shell with a mobile drawer", () => {
    const shell = read("components/Shell.tsx");
    expect(shell).toContain("app-shell");
    expect(shell).toContain("sidebar");
    expect(shell).toContain("mobile-bar");
    expect(shell).toContain("mobile-drawer");
    expect(shell).toContain("ThemeSwitch");
    expect(shell).toContain("NavLink");
    expect(shell).toContain("PageHeader");
    expect(stylesCss).toContain(".app-shell");
    expect(stylesCss).toContain("grid-template-columns: 244px minmax(0, 1fr)");
    expect(stylesCss).toMatch(/@media \(max-width: 980px\)[\s\S]*?\.mobile-bar/);
  });

  it("styles hover, focus, disabled, error and reduced-motion states", () => {
    const selectors = [
      ".glass-button:hover:not(:disabled)",
      ".glass-button:focus-visible",
      ".glass-button:disabled",
      ".glass-input:hover:not(:disabled)",
      ".glass-input:focus",
      ".glass-input:disabled",
      ".glass-input--error",
      ".glass-select--error",
      ".glass-textarea--error",
      ".glass-select:focus",
      ".checkbox-input:checked",
      ".checkbox-input:focus-visible",
      ".glass-table__body .glass-table__row:hover",
      ".glass-dialog-overlay",
      ".glass-dialog",
      ".toast",
      ".skeleton",
      ".pagination",
      ".badge--success",
      ".badge--warning",
      ".badge--danger",
      ".segmented",
      ".seg-btn.is-active",
      ".dialog-summary",
      ".dialog-callout",
    ];
    const missing = selectors.filter((selector) => !stylesCss.includes(selector));
    expect(missing).toEqual([]);
    expect(stylesCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(stylesCss).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(stylesCss).toContain("@supports not (");
    expect(stylesCss).toContain("@media (max-width: 390px)");
  });

  it("keeps dialogs on shared components and removes raw overlay markup", () => {
    const customers = read("pages/Customers.tsx");
    const stocks = read("pages/Stocks.tsx");
    const newSale = read("pages/NewSale.tsx");
    const salesList = read("components/SalesList.tsx");
    for (const source of [customers, stocks, newSale, salesList]) {
      expect(source).toContain("GlassDialog");
    }
    expect(customers).not.toContain("dialog-overlay");
    expect(stocks).not.toContain("dialog-overlay");
    expect(newSale).not.toContain("dialog-overlay");
    expect(salesList).not.toContain("dialog-overlay");
    expect(salesList).toContain("useToast");
    expect(salesList).toContain("Pagination");
  });

  it("defines light and dark values for new component tokens", () => {
    const lightBlock = tokensCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
    const darkBlock =
      tokensCss.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)?.[1] ?? "";
    for (const token of [
      "--violet",
      "--teal",
      "--inset-bg",
      "--skeleton-base",
      "--skeleton-shine",
      "--z-toast",
      "--z-dialog",
    ]) {
      expect(lightBlock).toContain(`${token}:`);
      expect(tokensCss).toContain(`${token}:`);
    }
    expect(darkBlock).toContain("--violet:");
    expect(darkBlock).toContain("--skeleton-base:");
  });
});
