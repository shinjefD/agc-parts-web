import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = resolve(import.meta.dirname);
const browser = await chromium.launch();
const page = await browser.newPage();
let failed = 0;

for (const width of [1900, 1440, 1024, 800, 375]) {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(pathToFileURL(join(dir, "gallery.html")).href, { waitUntil: "load" });
  const info = await page.evaluate(() => {
    const shots = [...document.querySelectorAll(".shots")];
    return shots.map((s) => {
      const desk = s.querySelector(".shot--desktop");
      const mob = s.querySelector(".shot--mobile");
      const di = desk.querySelector("img");
      const mi = mob.querySelector("img");
      const dr = desk.getBoundingClientRect();
      const mr = mob.getBoundingClientRect();
      const dir = di.getBoundingClientRect();
      const mir = mi.getBoundingClientRect();
      const sameRow = Math.abs(dr.top - mr.top) < 4;
      return {
        deskW: Math.round(dr.width),
        deskImgW: Math.round(dir.width),
        mobW: Math.round(mr.width),
        mobImgW: Math.round(mir.width),
        sameRow,
        overlap: sameRow && dr.right > mr.left + 1,
        imgOverflow: dir.right > dr.right + 1 || dir.width > dr.width + 1 || mir.width > mr.width + 1,
      };
    });
  });
  const bad = info.filter((x) => x.overlap || x.imgOverflow);
  const docOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (bad.length || docOverflow) failed++;
  console.log(`width=${width} docOverflow=${docOverflow} first=${JSON.stringify(info[0])} bad=${bad.length}`);
  if (bad.length) console.log(JSON.stringify(bad, null, 2));
}

await browser.close();
if (failed) process.exit(1);
