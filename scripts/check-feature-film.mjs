// The free-talk film on the home page (`FeatureFilm`), on a plain page with no account or database.
// The browser's clock is moved by hand, so each step of the story is checked at its own moment, at
// phone, iPad (both ways) and laptop sizes, in Arabic and English:
// - it plays by itself and has no controls (no buttons or fields inside the film);
// - nothing spills out of the card, the app window or its windows;
// - the pointer lands on what it presses: the table rows, Emith's «Flashcards» and «Practice», and
//   the right answers;
// - the flashcard turns to its meaning, the answer turns green, the end card shows, then it loops;
// - it waits while off screen.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/feature-film");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',...r},children);`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {FeatureFilm} from './src/components/home/procreate/FeatureFilm';
function Page(){return <><FeatureFilm/><div style={{height:'200vh'}}/></>}
createRoot(document.getElementById('app')).render(<Page/>);
`;
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  loader: { ".webp": "file", ".jpg": "file", ".png": "file", ".svg": "file", ".woff2": "file" },
  assetNames: "assets/[name]-[hash]",
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        const names = Object.keys(STUBS).map((n) => n.replace(/[/@.-]/g, "\\$&"));
        b.onResolve({ filter: new RegExp(`^(${names.join("|")})$`) }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: STUBS[args.path],
          loader: "tsx",
          resolveDir: root,
        }));
      },
    },
  ],
});
const bundledCss = result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const directory of ["src/components/home/procreate", "src/components/brand"]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css = compiler.build([...tokens]) + bundledCss + `body{margin:0;background:#fff}`;

const TYPES = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  const asset = result.outputFiles.find(
    (f) => "/" + relative(resolve(out, "bundle"), f.path).replaceAll("\\", "/") === url.pathname,
  );
  if (asset) {
    res.setHeader("Content-Type", TYPES[extname(asset.path)] ?? "application/octet-stream");
    return res.end(asset.contents);
  }
  // Emith's picture comes from public/, as on the site.
  const file = normalize(resolve(root, "public", "." + decodeURIComponent(url.pathname)));
  if (
    url.pathname.startsWith("/media/") &&
    file.startsWith(resolve(root, "public")) &&
    existsSync(file)
  ) {
    res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
    return res.end(await readFile(file));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log(origin);
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const errors = [];

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "phone-small", width: 360, height: 640, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];

// The moments looked at, in seconds of the film (see CUES in feature-film.ts).
const MOMENTS = [
  { name: "1-board", at: 10.5 },
  { name: "2-select", at: 14.0 },
  { name: "3-wheel", at: 15.9 },
  { name: "4-card", at: 18.2 },
  { name: "5-practice", at: 26.0 },
  { name: "6-right", at: 27.4 },
  { name: "7-end", at: 32.6 },
];

/** Moves the film's clock to `at` seconds, then lets the CSS transitions settle in real time.
 *  The clock is paused, so the wait does not move the film on. */
async function seek(page, now, at) {
  await page.clock.runFor(Math.round((at - now) * 1000));
  await page.waitForTimeout(2400);
  return at;
}

/** Everything the film draws stays inside its boxes. */
const fit = (page) =>
  page.evaluate(() => {
    const issues = [];
    const r = (el) => el.getBoundingClientRect();
    const inside = (a, b, slack = 1) =>
      a.left >= b.left - slack &&
      a.right <= b.right + slack &&
      a.top >= b.top - slack &&
      a.bottom <= b.bottom + slack;
    const shown = (el) => {
      for (let e = el; e && !e.classList?.contains("uz-ff-stage"); e = e.parentElement) {
        if (getComputedStyle(e).opacity === "0") return false;
      }
      return true;
    };
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("page scrolls sideways");
    const card = document.querySelector(".uz-ff-card");
    const viewport = document.querySelector(".uz-ff-viewport");
    if (!inside(r(viewport), r(card))) issues.push("film is wider than its card");
    const app = document.querySelector(".ff-app");
    for (const sel of [".ff-her p", ".ff-me", ".ff-doc", ".ff-voice", ".ff-chip", ".ff-win"]) {
      for (const el of document.querySelectorAll(sel)) {
        if (shown(el) && !inside(r(el), r(app), 2)) issues.push(sel + " leaves the app window");
      }
    }
    for (const sel of [".ff-guide-head", ".ff-guide-sub", ".ff-tr", ".ff-watch", ".ff-empty p"]) {
      const paper = r(document.querySelector(".ff-paper"));
      for (const el of document.querySelectorAll(sel)) {
        if (shown(el) && !inside(r(el), paper)) issues.push(sel + " leaves the board");
        if (el.scrollWidth > el.clientWidth + 1) issues.push(sel + " text is cut");
      }
    }
    for (const win of document.querySelectorAll(".ff-win[data-in]")) {
      for (const el of win.querySelectorAll(
        ".ff-options li, .ff-quiz-q, .ff-card, .ff-dots, .ff-win-foot",
      )) {
        if (shown(el) && !inside(r(el), r(win))) issues.push(el.className + " leaves its window");
      }
      for (const el of win.querySelectorAll(".ff-quiz-q, .ff-options li")) {
        if (el.scrollHeight > el.clientHeight + 2) issues.push("question text is cut");
      }
    }
    if (viewport.querySelector("button, input, [role=slider], video"))
      issues.push("film has controls");
    return issues;
  });

/** What sits under the pointer's tip: the open window first, then Emith's chips, then the board.
 *  Found by box, not by hit testing, since nothing in the film takes clicks. */
const under = (page) =>
  page.evaluate(() => {
    const p = document.querySelector(".ff-pointer");
    if (!p) return null;
    const { left: x, top: y } = p.getBoundingClientRect();
    const shown = (el) => {
      for (let e = el; e && !e.classList?.contains("uz-ff-stage"); e = e.parentElement) {
        if (getComputedStyle(e).opacity === "0") return false;
      }
      return true;
    };
    const sels = [".ff-win[data-in] .ff-options li", ".ff-emith[data-open] .ff-chip", ".ff-tr"];
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) {
        const b = el.getBoundingClientRect();
        if (shown(el) && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) {
          return el.outerHTML.slice(0, 200);
        }
      }
    }
    return "";
  });

for (const size of SIZES) {
  for (const lang of ["en", "ar"]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: size.touch && size.width < 800,
      locale: lang === "ar" ? "ar-JO" : "en-GB",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${size.name} ${lang}: ${e.message}`));
    // The film's clock stands still between steps; CSS transitions still run in real time.
    const start = new Date("2026-12-18T20:00:00Z").getTime();
    await page.clock.install({ time: start });
    await page.clock.pauseAt(start + 1000);
    await page.goto(`${origin}/?lang=${lang}`);
    await page.waitForSelector(".ff-app");
    // The film starts once it is seen on screen (WebKit reports that a little later than Chromium).
    await page.waitForSelector(".uz-ff-card[data-playing]");
    await page.evaluate(() => document.fonts.ready);
    const tag = `${size.name}-${lang}`;

    let now = 0;
    for (const m of MOMENTS) {
      now = await seek(page, now, m.at);
      const issues = await fit(page);
      assert.deepEqual(issues, [], `${tag} ${m.name}: ${issues.join("; ")}`);
      const shot = await page.locator(".uz-ff-card").screenshot({
        path: resolve(out, `${engine}-${tag}-${m.name}.png`),
      });
      if (process.env.PRINT_PREVIEW && engine === "chromium" && size.name !== "phone-small") {
        const jpg = await page
          .locator(".uz-ff-card")
          .screenshot({ type: "jpeg", quality: 50, scale: "css" });
        console.log(`PREVIEW ${tag}-${m.name} ${jpg.toString("base64")}`);
      }
      void shot;

      if (m.name === "1-board") {
        assert.equal(await page.locator(".ff-paper").getAttribute("data-state"), "written");
        assert.equal(await page.locator(".ff-tr").count(), 6);
      }
      if (m.name === "2-select") {
        assert.match((await under(page)) ?? "", /ff-tr/, `${tag}: the drag ends on the table`);
      }
      if (m.name === "3-wheel") {
        const hit = await under(page);
        assert.match(hit ?? "", /ff-chip-1/, `${tag}: the pointer presses Flashcards (${hit})`);
      }
      if (m.name === "4-card") {
        const flipped = page.locator('.ff-card[data-place="now"]');
        assert.equal(await flipped.getAttribute("data-flipped"), "true");
      }
      if (m.name === "5-practice") {
        // The pointer is on its way to the right answer: check where it lands.
        now = await seek(page, now, 26.6);
        const hit = await under(page);
        assert.match(hit ?? "", /Erkenntnis/, `${tag}: the pointer picks Erkenntnis (${hit})`);
      }
      if (m.name === "6-right") {
        assert.equal(await page.locator(".ff-options li[data-right]").count(), 1);
      }
      if (m.name === "7-end") {
        assert.equal(await page.locator(".ff-end[data-in]").count(), 1);
      }
    }

    // The second question's right answer.
    now = await seek(page, now, 35 + 29.4);
    const hit2 = await under(page);
    assert.match(
      hit2 ?? "",
      lang === "ar" ? /حرية/ : /freedom/,
      `${tag}: the pointer picks the meaning of Freiheit (${hit2})`,
    );
    // It loops: after the end, the next turn starts from the empty board.
    now = await seek(page, now, 35 * 2 + 1.2);
    assert.equal(await page.locator(".ff-paper").getAttribute("data-state"), "empty");
    assert.equal(await page.locator(".ff-me[data-in]").count(), 0);

    // Off screen it waits: scrolled away, the clock moves but the film does not.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    const before = await page.locator(".ff-paper").getAttribute("data-state");
    await page.clock.runFor(9000);
    await page.waitForTimeout(200);
    assert.equal(await page.locator(".ff-paper").getAttribute("data-state"), before);

    await context.close();
    console.log(`ok ${tag}`);
  }
}

await browser.close();
server.close();
assert.deepEqual(errors, [], errors.join("\n"));
console.log(`feature film: all sizes pass in ${engine}`);
