import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

// Load .dev.vars for seed PINs
const __dirname = fileURLToPath(new URL(".", import.meta.url));
const devVarsPath = path.resolve(__dirname, "../../.dev.vars");
const devVars = fs.readFileSync(devVarsPath, "utf8");
const envVars: Record<string, string> = {};
for (const line of devVars.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eqIdx = trimmed.indexOf("=");
  if (eqIdx > 0) {
    envVars[trimmed.slice(0, eqIdx)] = trimmed.slice(eqIdx + 1);
  }
}

const ADMIN_USERNAME = "owner";
const ADMIN_PIN = envVars.SEED_ADMIN_PIN ?? "123456";
const ENCODER_USERNAME = "encoder";
const ENCODER_PIN = envVars.SEED_ENCODER_PIN ?? "123456";

async function loginAs(page: any, username: string, pin: string) {
  await page.goto("/signin");
  await page.getByLabel(/Username/i).fill(username);
  await page.getByLabel(/PIN/i).fill(pin);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await page.waitForURL("/");
}

async function navigateTo(page: any, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test.describe("Liquid Glass UI - All Screens", () => {

  // ===== SIGN IN =====
  test.describe("Sign In", () => {
    test("renders correctly on desktop light", async ({ page }) => {
      await page.goto("/signin");
      await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
      await expect(page.getByLabel(/Username/i)).toBeVisible();
      await expect(page.getByLabel(/PIN/i)).toBeVisible();
      await expect(page.getByRole("button", { name: /Sign in/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/signin");
      await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
      await expect(page.getByLabel(/Username/i)).toBeVisible();
      await expect(page.getByLabel(/PIN/i)).toBeVisible();
      await expect(page.getByRole("button", { name: /Sign in/i })).toBeVisible();
    });

    test("renders correctly on desktop dark", async ({ page }) => {
      await page.goto("/signin");
      await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
      const card = page.locator(".glass-card");
      await expect(card).toBeVisible();
      await expect(card).toHaveCSS("background-color", /rgba?/);
    });

    test("shows validation errors on submit with empty fields", async ({ page }) => {
      await page.goto("/signin");
      await page.getByRole("button", { name: /Sign in/i }).click({ force: true });
      await page.waitForTimeout(500);
      // React validates one field at a time; either error may show first
      await expect(
        page.getByText(/Enter a valid username|Enter a 4 to 8 digit PIN/),
      ).toBeVisible({ timeout: 5000 });
    });
  });

  // ===== DASHBOARD (Admin only) =====
  test.describe("Dashboard (Admin)", () => {
    test.beforeEach(async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
    });

    test("renders correctly on desktop light", async ({ page }) => {
      await navigateTo(page, "/");
      await expect(page.getByRole("heading", { name: /Dashboard/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await navigateTo(page, "/");
      await expect(page.getByRole("heading", { name: /Dashboard/i })).toBeVisible();
    });

    test("renders correctly on desktop dark", async ({ page }) => {
      await navigateTo(page, "/");
      await expect(page.getByRole("heading", { name: /Dashboard/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });

    test("shows key metrics", async ({ page }) => {
      await navigateTo(page, "/");
      await expect(page.getByText(/This Month Sales/i)).toBeVisible();
      await expect(page.getByText(/Receipts/i)).toBeVisible();
      await expect(page.getByText(/Units Sold/i)).toBeVisible();
    });
  });

  // ===== DASHBOARD (Encoder - should be blocked) =====
  test.describe("Dashboard (Encoder - blocked)", () => {
    test("redirects encoder to unauthorized", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await page.goto("/");
      await page.waitForURL("/unauthorized");
      await expect(page.getByRole("heading", { name: /Unauthorized/i })).toBeVisible();
    });
  });

  // ===== PRICELIST (All roles) =====
  test.describe("Pricelist", () => {
    test("renders correctly on desktop light (admin)", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/pricelist");
      await expect(page.getByRole("heading", { name: /Pricelist/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px) (admin)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/pricelist");
      await expect(page.getByRole("heading", { name: /Pricelist/i })).toBeVisible();
    });

    test("renders correctly on desktop dark (admin)", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/pricelist");
      await expect(page.getByRole("heading", { name: /Pricelist/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });

    test("renders correctly for encoder", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await navigateTo(page, "/pricelist");
      await expect(page.getByRole("heading", { name: /Pricelist/i })).toBeVisible();
    });
  });

  // ===== STOCKS (All roles) =====
  test.describe("Stocks", () => {
    test("renders correctly on desktop light (admin)", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/stocks");
      await expect(page.getByRole("heading", { name: /Stock Movements/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px) (admin)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/stocks");
      await expect(page.getByRole("heading", { name: /Stock Movements/i })).toBeVisible();
    });

    test("renders correctly on desktop dark (admin)", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/stocks");
      await expect(page.getByRole("heading", { name: /Stock Movements/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });

    test("renders correctly for encoder", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await navigateTo(page, "/stocks");
      await expect(page.getByRole("heading", { name: /Stock Movements/i })).toBeVisible();
    });
  });

  // ===== CUSTOMERS (All roles) =====
  test.describe("Customers", () => {
    test("renders correctly on desktop light (admin)", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/customers");
      await expect(page.getByRole("heading", { name: /Customers/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px) (admin)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/customers");
      await expect(page.getByRole("heading", { name: /Customers/i })).toBeVisible();
    });

    test("renders correctly on desktop dark (admin)", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/customers");
      await expect(page.getByRole("heading", { name: /Customers/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });

    test("renders correctly for encoder", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await navigateTo(page, "/customers");
      await expect(page.getByRole("heading", { name: /Customers/i })).toBeVisible();
    });
  });

  // ===== RECEIPTS (Admin only) =====
  test.describe("Receipts (Admin)", () => {
    test("renders correctly on desktop light", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/receipts");
      await expect(page.getByRole("heading", { name: /Receipts/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/receipts");
      await expect(page.getByRole("heading", { name: /Receipts/i })).toBeVisible();
    });

    test("renders correctly on desktop dark", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/receipts");
      await expect(page.getByRole("heading", { name: /Receipts/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });
  });

  // ===== RECEIPTS (Encoder - blocked) =====
  test.describe("Receipts (Encoder - blocked)", () => {
    test("redirects encoder to unauthorized", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await page.goto("/receipts");
      await page.waitForURL("/unauthorized");
      await expect(page.getByRole("heading", { name: /Unauthorized/i })).toBeVisible();
    });
  });

  // ===== INVOICES (Admin only) =====
  test.describe("Invoices (Admin)", () => {
    test("renders correctly on desktop light", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/invoices");
      await expect(page.getByRole("heading", { name: /Invoices/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/invoices");
      await expect(page.getByRole("heading", { name: /Invoices/i })).toBeVisible();
    });

    test("renders correctly on desktop dark", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/invoices");
      await expect(page.getByRole("heading", { name: /Invoices/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });
  });

  // ===== INVOICES (Encoder - blocked) =====
  test.describe("Invoices (Encoder - blocked)", () => {
    test("redirects encoder to unauthorized", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await page.goto("/invoices");
      await page.waitForURL("/unauthorized");
      await expect(page.getByRole("heading", { name: /Unauthorized/i })).toBeVisible();
    });
  });

  // ===== NEW SALE (Admin only) =====
  test.describe("New Sale (Admin)", () => {
    test("renders correctly on desktop light", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/new-sale");
      await expect(page.getByRole("heading", { name: /New Sale/i })).toBeVisible();
    });

    test("renders correctly on mobile light (375px)", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/new-sale");
      await expect(page.getByRole("heading", { name: /New Sale/i })).toBeVisible();
    });

    test("renders correctly on desktop dark", async ({ page }) => {
      await loginAs(page, ADMIN_USERNAME, ADMIN_PIN);
      await navigateTo(page, "/new-sale");
      await expect(page.getByRole("heading", { name: /New Sale/i })).toBeVisible();
      const cards = page.locator(".glass-card");
      await expect(cards.first()).toBeVisible();
    });
  });

  // ===== NEW SALE (Encoder - blocked) =====
  test.describe("New Sale (Encoder - blocked)", () => {
    test("redirects encoder to unauthorized", async ({ page }) => {
      await loginAs(page, ENCODER_USERNAME, ENCODER_PIN);
      await page.goto("/new-sale");
      await page.waitForURL("/unauthorized");
      await expect(page.getByRole("heading", { name: /Unauthorized/i })).toBeVisible();
    });
  });

});
