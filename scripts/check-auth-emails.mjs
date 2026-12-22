// Pictures of the six account emails rendered by scripts/render-auth-emails.tsx, at phone (390)
// and laptop (1280) widths. The logo and mascot load from the site's public folder (served
// locally, so the pictures don't depend on the live site). Checks that both images loaded and
// that nothing scrolls sideways on a phone.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = process.cwd();
const dir = resolve(root, "output/auth-emails");
const files = (await readdir(dir)).filter((f) => f.endsWith(".html"));
assert.equal(files.length, 6, "six emails rendered");

const browser = await chromium.launch();
for (const width of [390, 1280]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.route(/^https:\/\/[^/]+\/(favicon-512|brand-uzyra-wave)\.png$/, async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    route.fulfill({ contentType: "image/png", body: await readFile(resolve(root, "public", name)) });
  });
  for (const file of files) {
    await page.setContent(await readFile(resolve(dir, file), "utf8"), { waitUntil: "load" });
    const broken = await page.$$eval("img", (imgs) => imgs.filter((i) => !i.complete || i.naturalWidth === 0).length);
    assert.equal(broken, 0, `${file} @${width}: images load`);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(sideways <= 0, `${file} @${width}: no sideways scroll (${sideways}px)`);
    const name = `${file.replace(".html", "")}-${width}`;
    await page.screenshot({ path: resolve(dir, `${name}.png`), fullPage: true });
    if (process.env.PRINT_PREVIEW) {
      const jpg = await page.screenshot({ type: "jpeg", quality: 45, fullPage: true });
      console.log(`PREVIEW ${name}.jpg ${jpg.toString("base64")}`);
    }
    console.log(`ok ${name}`);
  }
  await page.close();
}
await browser.close();
