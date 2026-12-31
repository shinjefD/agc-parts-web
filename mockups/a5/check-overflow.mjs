import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = resolve(import.meta.dirname);
const browser = await chromium.launch();
const page = await browser.newPage();
let failures = 0;

for (const screen of ["dashboard", "newsale", "list", "dialog"]) {
  for (const theme of ["light", "dark"]) {
    for (const width of [375, 768, 820, 900, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
      await page.goto(pathToFileURL(join(dir, "mockup.html")).href + `?screen=${screen}&theme=${theme}&chrome=0`, { waitUntil: "networkidle" });
      const info = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        visibleViews: [...document.querySelectorAll("[data-view]")].filter((el) => getComputedStyle(el).display !== "none").map((el) => el.dataset.view),
      }));
      const overflow = info.scrollWidth > info.clientWidth;
      if (overflow || info.visibleViews.length !== 1) failures++;
      console.log(`${screen}-${theme}-${width}: scroll=${info.scrollWidth}/${info.clientWidth} overflow=${overflow} views=${info.visibleViews.join(",")} bodyBg=${info.bodyBg}`);
    }
  }
}

await browser.close();
if (failures) process.exit(1);
