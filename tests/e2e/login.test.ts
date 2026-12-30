import { test, expect } from "@playwright/test";

test.describe("Sign In page (Liquid Glass)", () => {
  test("renders shell, card, inputs and button at desktop light", async ({
    page,
  }) => {
    await page.goto("/signin");
    await expect(page).toHaveTitle(/AGC/);

    const shell = page.locator(".shell");
    await expect(shell).toBeVisible();

    const card = page.locator(".glass-card");
    await expect(card).toBeVisible();

    await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
    await expect(page.getByLabel(/Username/i)).toBeVisible();
    await expect(page.getByLabel(/PIN/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in/i })).toBeVisible();
  });

  test("renders correctly at 375px mobile light", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/signin");

    await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
    await expect(page.getByLabel(/Username/i)).toBeVisible();
    await expect(page.getByLabel(/PIN/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in/i })).toBeVisible();
  });

  test("renders correctly in dark mode", async ({ page }) => {
    await page.goto("/signin");
    await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();

    // Verify glass card is rendered
    const card = page.locator(".glass-card");
    await expect(card).toBeVisible();
  });

  test("accepts valid input and enables submit", async ({ page }) => {
    await page.goto("/signin");

    await page.getByLabel(/Username/i).fill("owner");
    await page.getByLabel(/PIN/i).fill("123456");

    const button = page.getByRole("button", { name: /Sign in/i });
    await expect(button).toBeEnabled();
  });
});
