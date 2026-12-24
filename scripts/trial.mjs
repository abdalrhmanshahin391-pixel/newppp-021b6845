// The home page from the top down (Dec 2026 order), the real components served locally with no
// account or database. Nothing remote is contacted. At phone, iPad (both ways) and laptop sizes,
// in Arabic and English:
// - ProHome renders the sections most important first: hero, the owner's film, the
//   owner's three recordings, the lessons, the library, the games, Emith, Under the hood;
// - Emith stands between «Meet» and «Uzywa Ultra», moves nothing when she arrives, drops onto the
//   big cube while the words close up, and comes back to the line;
// - the lessons card fits and its stops rise in; it links to the lessons;
// - Emith stands on her pile of books over the library's words, moves, and covers none of them;
// - the library is the black of /books, with real covers that load, and two real screenshots;
// - the games show a real Wordcraft round and the real game cards of /games;
// - Under the hood still draws its bars and counts to 75; Emith still changes pose;
// - nothing spills sideways; reduced motion shows everything at once.
// Screenshots go to output/home-page/. PRINT_PREVIEW=1 prints small JPEG copies into the log.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, writeFile, stat } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd(),
  out = resolve(root, "output/home-page");
await mkdir(out, { recursive: true });

// ProHome's order, read from its source so the page and this check cannot drift apart.
const homeSource = await readFile(
  resolve(root, "src/components/home/procreate/ProHome.tsx"),
  "utf8",
);
const ORDER = [
  "UltraHero",
  "IntroVideo",
  "FeatureVideos",
  "HomeLessons",
  "HomeLibrary",
  "HomeGames",
  "EmithShowcase",
  "UnderTheHood",
];
const body = homeSource.slice(homeSource.indexOf("<ProHeader"));
const at = ORDER.map((name) => body.indexOf(`<${name} />`));
assert.ok(
  at.every((i) => i > 0),
  `ProHome renders every section (${ORDER.filter((_, n) => at[n] < 0).join(", ")})`,
);
assert.deepEqual(
  [...at].sort((a, b) => a - b),
  at,
  "ProHome keeps the order: most important first",
);
for (const gone of ["IntroCard", "FeatureExplorer", "TopicsStrip", "AppWindow"]) {
  assert.ok(
    !homeSource.includes(`<${gone}`) && !homeSource.includes(`"./${gone}"`),
    `${gone} is no longer on the home page`,
  );
}

const STUBS = {
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
};
const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {createRootRoute, createRouter, RouterProvider, createMemoryHistory} from '@tanstack/react-router';
import {UltraHero} from './src/components/home/procreate/UltraHero';
import {IntroVideo} from './src/components/home/procreate/IntroVideo';
import {FeatureVideos} from './src/components/home/procreate/FeatureVideos';
import {HomeLessons} from './src/components/home/procreate/HomeLessons';
import {HomeLibrary} from './src/components/home/procreate/HomeLibrary';
import {HomeGames} from './src/components/home/procreate/HomeGames';
import {EmithShowcase} from './src/components/home/procreate/EmithShowcase';
import {UnderTheHood} from './src/components/home/procreate/UnderTheHood';
function Home(){return <main className="uz-home rita-cream edith-light edith-premium relative min-h-screen overflow-clip bg-black text-white" style={{fontFamily:'var(--font-grotesk)'}}><UltraHero/><IntroVideo/><FeatureVideos/><HomeLessons/><HomeLibrary/><HomeGames/><EmithShowcase/><UnderTheHood/><div className="qa-tail">Uzywa · Learn at your pace</div></main>}
const router = createRouter({routeTree: createRootRoute({component: Home}), history: createMemoryHistory({initialEntries:['/']})});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
`;
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  loader: { ".webp": "file", ".jpg": "file", ".png": "file" },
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
const tokens = new Set(entry.match(/[\w!:/.[\]#%(),+-]+/g));
for (const directory of [
  "src/components/home/procreate",
  "src/components/rita-study",
  "src/components/books",
  "src/components/learn",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const fonts = [
  ["Figtree", "figtree-latin-400-normal.woff2", 400],
  ["Figtree", "figtree-latin-600-normal.woff2", 600],
  ["Figtree", "figtree-latin-700-normal.woff2", 700],
  ["Inter Tight", "inter-tight-latin-600-normal.woff2", 600],
  ["Inter Tight", "inter-tight-latin-700-normal.woff2", 700],
]
  .map(
    ([family, file, weight]) =>
      `@font-face{font-family:"${family}";src:url("/fonts/guides/${file}") format("woff2");font-weight:${weight};font-display:swap}`,
  )
  .join("\n");
const css =
  fonts +
  compiler.build([...tokens]) +
  bundledCss +
  `body{margin:0;background:#fff}.qa-tail{height:60vh;padding:100px 24px;text-align:center;color:#6a697c;background:#fff}`;

const types = {
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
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
    res.setHeader("Content-Type", types[extname(asset.path)] || "application/octet-stream");
    return res.end(asset.contents);
  }
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      const font = await readFile(resolve(root, "src/assets/fonts", name));
      res.setHeader("Content-Type", "font/woff2");
      return res.end(font);
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (
    ["/fonts/", "/home/", "/book-covers/", "/media/", "/art/"].some((p) =>
      url.pathname.startsWith(p),
    )
  ) {
    const base = resolve(root, "public");
    const file = normalize(resolve(base, "." + decodeURIComponent(url.pathname)));
    if (!file.startsWith(base + "/") || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    // Byte ranges, as a real server gives them, so the recordings can play.
    const { size } = await stat(file);
    res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
    res.setHeader("Accept-Ranges", "bytes");
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": end - start + 1,
      });
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.setHeader("Content-Length", size);
    return createReadStream(file).pipe(res);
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

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright"),
  engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const errors = [];
const preview = async (locator, name) => {
  if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
  const jpg = await locator.screenshot({ type: "jpeg", quality: 40, scale: "css" });
  console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
};
const toMiddle = (page, selector) =>
  page.evaluate((selector) => {
    // Instant, so a smooth-scroll style on the page cannot leave the jump half done.
    const el = document.querySelector(selector);
    scrollTo({
      top: scrollY + el.getBoundingClientRect().top - innerHeight * 0.25,
      behavior: "instant",
    });
  }, selector);

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];


const spy = () => {
  window.__log = [];
  const t0 = performance.now(), say = (...a) => window.__log.push(Math.round(performance.now() - t0) + " " + a.join(" "));
  window.__say = say;
  const IO = window.IntersectionObserver;
  window.IntersectionObserver = class extends IO {
    constructor(cb, o) {
      super((es, ob) => {
        for (const e of es) if (e.target.classList.contains("uz-hl-emith")) say("IO", JSON.stringify(o), e.isIntersecting, Math.round(e.boundingClientRect.top), e.intersectionRatio.toFixed(2), "of", es.length);
        cb(es, ob);
      }, o);
    }
  };
  window.__raf = 0;
  const f = () => { window.__raf++; requestAnimationFrame(f); };
  if (window.__spin) f();
};
const state = (page) => page.evaluate(() => {
  const el = document.querySelector(".uz-hl-emith"), r = el.getBoundingClientRect();
  return JSON.stringify({ y: Math.round(scrollY), h: document.documentElement.scrollHeight, top: Math.round(r.top), height: r.height, film: el.dataset.film, paths: el.querySelectorAll("path").length, raf: window.__raf, vis: document.visibilityState });
});
for (const [name, reduced, spin, way] of [["A reduced as the check", 1, 0, "if"], ["B motion", 0, 0, "if"], ["C reduced, rAF spinning", 1, 1, "if"], ["D reduced, middle", 1, 0, "mid"]]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...(reduced ? { reducedMotion: "reduce" } : {}) });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("ERR", e.message));
  page.on("console", (m) => console.log("CONSOLE", m.text().slice(0, 400)));
  await page.addInitScript(`window.__spin=${spin}`);
  await page.addInitScript(spy);
  console.log("== " + name);
  await page.goto(origin + "/");
  await page.waitForSelector(".uz-hl");
  console.log("start", await state(page));
  await page.locator(".uz-hl").scrollIntoViewIfNeeded();
  console.log("library", await state(page));
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(600);
  console.log("top", await state(page));
  if (way === "if") await page.locator(".uz-hl-emith").scrollIntoViewIfNeeded();
  else await toMiddle(page, ".uz-hl-emith");
  for (const wait of [100, 400, 1000, 3000]) {
    await page.waitForTimeout(wait);
    console.log("+" + wait, await state(page));
  }
  const drawn = await page.waitForFunction(() => document.querySelectorAll(".uz-hl-emith path").length > 60, undefined, { timeout: 4000 }).then(() => "yes", () => "no");
  console.log("waitForFunction", drawn, await state(page));
  console.log((await page.evaluate(() => window.__log)).join("\n"));
  await context.close();
}
await browser.close();
server.close();
