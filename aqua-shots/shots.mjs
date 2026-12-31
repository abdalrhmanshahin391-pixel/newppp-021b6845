import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE);
const here = path.dirname(new URL(import.meta.url).pathname);
const dist = path.join(here, "dist"), out = path.join(here, "shots");
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
const server = http.createServer((q, s) => {
  let f = path.join(dist, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, "index.html");
  s.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); fs.createReadStream(f).pipe(s);
}).listen(4177);
const sizes = { phone: [390, 844], tall: [820, 1180], ipad: [1194, 834], computer: [1440, 900] };
const list = JSON.parse(fs.readFileSync(path.join(here, "shots.json"), "utf8"));
const browsers = { chromium: await chromium.launch(), webkit: await webkit.launch() };
let bad = 0;
await Promise.all(list.map(async (s) => {
  const b = browsers[s.browser ?? "chromium"];
  const [width, height] = sizes[s.size];
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: s.size === "phone" ? 2 : 1.5, reducedMotion: s.motion ? "no-preference" : "reduce" });
  const page = await ctx.newPage();
  const name = s.name ?? `${s.page}-${s.size}`;
  page.on("pageerror", (e) => { bad++; console.log("ERROR", name, e.message.slice(0, 300)); });
  page.on("console", (m) => m.type() === "error" && console.log("console", name, m.text().slice(0, 300)));
  await page.goto(`http://localhost:4177/?page=${s.page}${s.query ?? ""}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  for (const step of s.do ?? []) {
    if (step.scroll !== undefined) await page.evaluate((y) => window.scrollTo(0, y), step.scroll);
    if (step.click) await page.locator(step.click).first().click();
    if (step.text) await page.getByText(step.text, { exact: true }).first().click();
    if (step.triple) await page.locator(step.triple).first().click({ clickCount: 3 });
    if (step.fill) await page.locator(step.fill[0]).first().fill(step.fill[1]);
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(300);
  if (!s.view) {
    await page.addStyleTag({ content: "img { content-visibility: visible !important }" });
    // lazy pictures load as the page is passed over
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); for (const i of document.images) i.loading = 'eager'; });
    await page.waitForTimeout(300);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) console.log("WIDER THAN THE SCREEN", name, over);
  await page.screenshot({ path: path.join(out, `${name}.jpg`), type: "jpeg", quality: 82, fullPage: !s.view });
  if (s.log) console.log(name, await page.evaluate(s.log));
  await ctx.close();
}));
for (const b of Object.values(browsers)) await b.close();
server.close();
console.log("done", list.length, "errors", bad);
