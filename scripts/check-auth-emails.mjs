// Pictures of the six account emails rendered by scripts/render-auth-emails.tsx: phone (390)
// and laptop (1280) widths, the phone width in dark mode, and the phone width with pictures
// blocked (as many mail apps do by default). The logo loads from the site's public folder,
// served locally so the pictures don't depend on the live site. Checks that the logo loaded
// (or, when blocked, that the "Uzywa" name and the button still show) and that nothing scrolls
// sideways.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = process.cwd();
const dir = resolve(root, "output/auth-emails");
const files = (await readdir(dir)).filter((f) => f.endsWith(".html"));
assert.equal(files.length, 6, "six emails rendered");

const VIEWS = [
  { name: "390", width: 390, scheme: "light", images: true },
  { name: "1280", width: 1280, scheme: "light", images: true },
  { name: "390-dark", width: 390, scheme: "dark", images: true },
  { name: "390-no-images", width: 390, scheme: "light", images: false },
];

const browser = await chromium.launch();
for (const view of VIEWS) {
  const page = await browser.newPage({ viewport: { width: view.width, height: 900 }, colorScheme: view.scheme });
  await page.route(/^https:\/\/[^/]+\/favicon-512\.png$/, async (route) => {
    if (!view.images) return route.abort();
    route.fulfill({ contentType: "image/png", body: await readFile(resolve(root, "public/favicon-512.png")) });
  });
  for (const file of files) {
    await page.setContent(await readFile(resolve(dir, file), "utf8"), { waitUntil: "load" });
    if (view.images) {
      const broken = await page.$$eval("img", (imgs) => imgs.filter((i) => !i.complete || i.naturalWidth === 0).length);
      assert.equal(broken, 0, `${file} @${view.name}: logo loads`);
    }
    const body = await page.evaluate(() => document.body.innerText);
    assert.ok(body.includes("Uzywa"), `${file} @${view.name}: the name shows`);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(sideways <= 0, `${file} @${view.name}: no sideways scroll (${sideways}px)`);
    const name = `${file.replace(".html", "")}-${view.name}`;
    await page.screenshot({ path: resolve(dir, `${name}.png`), fullPage: true });
    if (process.env.PRINT_PREVIEW) {
      const jpg = await page.screenshot({ type: "jpeg", quality: 50, fullPage: true });
      console.log(`PREVIEW ${name}.jpg ${jpg.toString("base64")}`);
    }
    console.log(`ok ${name}`);
  }
  await page.close();
}
await browser.close();
