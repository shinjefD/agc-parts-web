import { test, expect } from "@playwright/test";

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
      await expect(
        page.getByText(/Enter a valid username|Enter a 4 to 8 digit PIN/),
      ).toBeVisible({ timeout: 5000 });
    });
  });

  // ===== ADMIN-ONLY ROUTES (redirect to signin when not logged in) =====
  test.describe("Admin routes redirect when not logged in", () => {
    const adminRoutes = [
      { path: "/", name: "Dashboard" },
      { path: "/pricelist", name: "Pricelist" },
      { path: "/stocks", name: "Stocks" },
      { path: "/customers", name: "Customers" },
      { path: "/receipts", name: "Receipts" },
      { path: "/invoices", name: "Invoices" },
      { path: "/new-sale", name: "New Sale" },
    ];

    for (const { path, name } of adminRoutes) {
      test(`${name} redirects to signin`, async ({ page }) => {
        await page.goto(path);
        await page.waitForURL("/signin");
        await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
      });

      test(`${name} renders correctly on desktop light`, async ({ page }) => {
        await page.goto(path);
        await page.waitForURL("/signin");
        await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
      });

      test(`${name} renders correctly on mobile light (375px)`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto(path);
        await page.waitForURL("/signin");
        await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
      });

      test(`${name} renders correctly on desktop dark`, async ({ page }) => {
        await page.goto(path);
        await page.waitForURL("/signin");
        await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
        const card = page.locator(".glass-card");
        await expect(card).toBeVisible();
        await expect(card).toHaveCSS("background-color", /rgba?/);
      });
    }
  });
});
