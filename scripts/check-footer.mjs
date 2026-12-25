// The site's footer, offline, with the site's own stylesheet and fonts: the links and their targets,
// then Emith's drawing on the big letters (EmithFooterFilm.tsx). She lies on the letters' tops, the
// blue line ends at her pen, she moves, and stops off the screen and with reduced motion. Nothing
// reaches the network. Saves pictures to output/footer-preview.
// Run: PLAYWRIGHT_MODULE=… [BROWSER=webkit] [PRINT_PREVIEW=1] node scripts/check-footer.mjs
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/footer-preview");
await mkdir(out, { recursive: true });

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createMemoryHistory,createRootRoute,createRouter,RouterContextProvider} from '@tanstack/react-router';
import {SiteFooterView} from './src/components/SiteFooterView';
import {footerColumns} from './src/lib/footer-links';
import {SUPPORT_EMAIL} from './src/lib/support-contact';
const params=new URLSearchParams(location.search);
if(params.get('dark'))document.documentElement.classList.add('dark');
const router=createRouter({routeTree:createRootRoute(),history:createMemoryHistory({initialEntries:['/']})});
createRoot(document.getElementById('app')).render(<RouterContextProvider router={router}><div style={{height:Number(params.get('above')||0)}}/><SiteFooterView ar={false} tone="light" columns={footerColumns(false,true)} supportEmail={SUPPORT_EMAIL} year={2026}/></RouterContextProvider>);
`;
const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "esm",
  splitting: true,
  platform: "browser",
  write: false,
  outdir: "/js",
  entryNames: "client",
  alias: { "@": resolve(root, "src") },
  define: { "process.env.NODE_ENV": '"production"' },
});
const scripts = new Map(
  bundle.outputFiles.map((file) => ["/js/" + file.path.split(/[\\/]/).pop(), file.text]),
);
const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const candidates = new Set();
for (const file of [
  "src/components/SiteFooterView.tsx",
  "src/components/brand/UzyraWordmark.tsx",
  "src/components/brand/UzyraMark.tsx",
])
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css = compiler.build([...candidates]);

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const send = (type, body) => {
    res.setHeader("Content-Type", type);
    res.end(body);
  };
  if (scripts.has(pathname)) return send("text/javascript", scripts.get(pathname));
  if (pathname === "/client.css") return send("text/css", css);
  const font = /^\/assets\/fonts\/([\w.-]+\.woff2)$/.exec(pathname);
  if (font)
    try {
      return send("font/woff2", await readFile(resolve(root, "src/assets/fonts", font[1])));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  if (pathname !== "/") {
    res.statusCode = 404;
    return res.end();
  }
  send(
    "text/html; charset=utf-8",
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script type="module" src="/js/client.js"></script></body></html>',
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

const FILM = ".uz-footer-emith";
const open = async (width, height, { query = "", drawing = 0, ...options } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, ...options });
  // The last visit's drawing: this one starts with the next.
  await context.addInitScript(
    (last) => localStorage.setItem("uzywa-footer-drawing", String(last)),
    (drawing + 2) % 3,
  );
  const page = await context.newPage();
  const errors = [],
    remote = [],
    asked = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    asked.push(new URL(r.url()).pathname);
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
  });
  await page.goto(origin + "/?" + query);
  await page.locator(".uz-footer-signature").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return {
    page,
    asked,
    close: async () => {
      assert.deepEqual(errors, [], `${engine} ${width} page errors`);
      assert.deepEqual(remote, [], `${engine} ${width} remote requests`);
      await context.close();
    },
  };
};
const toEnd = async (page) => {
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.locator(`${FILM}[data-film="on"] path`).first().waitFor({ state: "attached" });
};
const keep = async (page, name, options = {}) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), ...options });
  if (!process.env.PRINT_PREVIEW) return;
  const jpg = await page.screenshot({ type: "jpeg", quality: 72, ...options });
  console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
};
const picture = (page) =>
  page.evaluate(
    (film) =>
      [...document.querySelectorAll(`${film} path, .uz-footer-thread path`)]
        .map((el) => el.getAttribute("d"))
        .join(""),
    FILM,
  );
// Where the drawing really lands, from the shapes the browser painted.
const place = (page) =>
  page.evaluate((film) => {
    const art = document.querySelector(".uz-footer-art").getBoundingClientRect(),
      svg = document.querySelector(film),
      m = svg.getScreenCTM(),
      all = [...svg.querySelectorAll("path")].map((el) => el.getBoundingClientRect()),
      path = document.querySelector(".uz-footer-thread path"),
      end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()),
      start = path.getPointAtLength(0).matrixTransform(path.getScreenCTM());
    // The letters' box and their size: the tops of the capitals are 0.7em over the art's edge.
    const word = document.querySelector(".uz-footer-signature > span"),
      em = parseFloat(getComputedStyle(word).fontSize),
      range = document.createRange();
    range.setStart(word.firstChild, 0);
    range.setEnd(word.firstChild, 1);
    const u = range.getBoundingClientRect();
    const words = [
      ...document.querySelectorAll(
        ".uz-footer-inner a, .uz-footer-inner button, .uz-footer-inner p",
      ),
    ];
    return {
      top: Math.min(...all.map((r) => r.top)) - art.top,
      left: Math.min(...all.map((r) => r.left)),
      right: Math.max(...all.map((r) => r.right)),
      ground: art.bottom - (m.f + 500 * m.d) - em * 0.7,
      u: { left: u.left, right: u.left + u.width - em * 0.2 },
      root: m.e + 20 * m.a,
      end: [end.x, end.y],
      start: start.x,
      over: words.filter((w) => w.getBoundingClientRect().bottom > art.top + 1).length,
      sideways: document.documentElement.scrollWidth > innerWidth + 1,
      small: words.filter((w) => w.tagName !== "P" && w.getBoundingClientRect().height < 43.5)
        .length,
    };
  }, FILM);

const SIZES = [
  ["phone-small", 320, 640],
  ["phone", 390, 844],
  ["upright", 820, 1180],
  ["ipad", 1194, 834],
  ["laptop", 1440, 860],
  ["wide", 1920, 1000],
];
try {
  await Promise.all(
    SIZES.map(async ([name, width, height], i) => {
      const { page, close } = await open(width, height, { drawing: i % 3 });
      await toEnd(page);
      const started = Date.now();
      const until = (s) => page.waitForTimeout(Math.max(0, s * 1000 - (Date.now() - started)));
      const at = await place(page);
      assert.equal(at.sideways, false, `${name} sideways scroll`);
      assert.equal(at.over, 0, `${name}: nothing of the footer is under the drawing`);
      assert.equal(at.small, 0, `${name}: links 44px high`);
      assert.ok(at.top >= 0, `${name}: her hair is not cut (${at.top})`);
      assert.ok(at.left >= 0 && at.right <= width, `${name}: ${at.left} to ${at.right}`);
      assert.ok(Math.abs(at.ground) < 1.5, `${name}: she lies on the letters (${at.ground})`);
      assert.ok(at.root > at.u.left && at.root < at.u.right, `${name}: the line in the U`);
      assert.ok(at.start >= width, `${name}: the line comes in from the edge (${at.start})`);
      const before = await picture(page);
      await until(2.4);
      assert.notEqual(await picture(page), before, `${name}: she moves`);
      await keep(page, `${name}-draws`);
      await until(4.8);
      await keep(page, `${name}-smiles`);
      await until(7.5);
      await keep(page, `${name}-wave`);
      await close();
    }),
  );
  // Turning an iPad: the same drawing, in its new place.
  {
    const { page, close } = await open(820, 1180);
    await toEnd(page);
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const at = await place(page);
    assert.ok(Math.abs(at.ground) < 1.5 && at.start >= 1180, "after a turn");
    await close();
  }
  // Fetched only when the footer is near, and still once it is off the screen.
  {
    const { page, asked, close } = await open(1194, 834, { query: "above=6000" });
    await page.waitForTimeout(500);
    const early = asked.length;
    assert.equal(await page.locator(`${FILM} path`).count(), 0, "nothing drawn at the top");
    await toEnd(page);
    assert.ok(asked.length > early, "fetched at the footer");
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(300);
    const rest = await picture(page);
    await page.waitForTimeout(500);
    assert.equal(await picture(page), rest, "still off the screen");
    await close();
  }
  // Reduced motion: one still picture, the heart and her smile.
  {
    const { page, close } = await open(1194, 834, { reducedMotion: "reduce" });
    await toEnd(page);
    const rest = await picture(page);
    await page.waitForTimeout(700);
    assert.equal(await picture(page), rest, "still with reduced motion");
    await keep(page, "ipad-still");
    await close();
  }
  // The dark footer of the seasonal themes: the same drawing in chalk.
  {
    const { page, close } = await open(1194, 834, { query: "dark=1", reducedMotion: "reduce" });
    await toEnd(page);
    await keep(page, "ipad-dark");
    await close();
  }
  // How many pictures a second.
  {
    const { page, close } = await open(1194, 834);
    await toEnd(page);
    const rate = await page.evaluate(
      () =>
        new Promise((done) => {
          let n = 0;
          const line = document.querySelector(".uz-footer-thread path");
          const seen = new MutationObserver(() => n++);
          seen.observe(line, { attributes: true, attributeFilter: ["d"] });
          setTimeout(() => (seen.disconnect(), done(n / 3)), 3000);
        }),
    );
    console.log(`${engine}: ${rate.toFixed(0)} pictures a second`);
    assert.ok(rate > 20, `${rate} pictures a second`);
    await close();
  }
  // Back to top, and the focus ring.
  {
    const { page, close } = await open(1194, 834, {
      query: "above=1500",
      reducedMotion: "reduce",
    });
    await toEnd(page);
    await page.getByRole("button", { name: "Back to top" }).click();
    assert.equal(await page.evaluate(() => scrollY), 0);
    await close();
  }
  // A short run of pictures for the owner's moving preview.
  if (process.env.FRAMES && engine === "chromium") {
    const { page, close } = await open(1194, 834, { drawing: 1 });
    await toEnd(page);
    const art = await page.locator(".uz-footer-art").boundingBox();
    const from = Date.now();
    for (let i = 0; i < 95; i++) {
      await page.waitForTimeout(Math.max(0, i * 100 - (Date.now() - from)));
      const jpg = await page.screenshot({ type: "jpeg", quality: 60, clip: art });
      console.log(`FRAME ${Date.now() - from} ${jpg.toString("base64")}`);
    }
    await close();
  }
  console.log(`${engine}: footer ok`);
} finally {
  await browser.close();
  server.close();
}
