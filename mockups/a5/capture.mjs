import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = resolve(import.meta.dirname);
const out = join(dir, "screens");
mkdirSync(out, { recursive: true });

const screens = ["dashboard", "newsale", "list", "dialog"];
const themes = ["light", "dark"];
const sizes = [
  { key: "1440", width: 1440, height: 1000 },
  { key: "375", width: 375, height: 812 },
];

const browser = await chromium.launch();
const page = await browser.newPage();

for (const screen of screens) {
  for (const theme of themes) {
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      const url = pathToFileURL(join(dir, "mockup.html")).href + `?screen=${screen}&theme=${theme}&chrome=0`;
      await page.goto(url, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts?.ready);
      await page.waitForTimeout(120);
      const file = join(out, `${screen}-${theme}-${size.key}.png`);
      await page.screenshot({ path: file, fullPage: screen !== "dialog" });
      console.log("captured", file);
    }
  }
}

await browser.close();
