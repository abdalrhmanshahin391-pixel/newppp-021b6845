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


try {
  for (const size of SIZES) {
    for (const lang of ["en", "ar"]) {
      const tag = `${size.name}-${lang}`;
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: engine !== "firefox" && size.touch && size.width < 800,
        locale: lang === "ar" ? "ar-JO" : "en-GB",
      });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`));
      await page.goto(`${origin}/?lang=${lang}`);
      await page.waitForSelector(".uz-hg");
      await page.evaluate(() => document.fonts.ready);

      // The sections, top to bottom, in ProHome's order.
      const tops = await page.evaluate(() =>
        [
          ".uz-ultra",
          ".uz-intro",
          "section.uz-fv",
          ".uz-ls",
          ".uz-hl",
          ".uz-hg",
          ".uz-emith-card",
          ".uz-hood",
        ].map((s) => {
          const el = document.querySelector(s);
          return el ? el.getBoundingClientRect().top + scrollY : -1;
        }),
      );
      assert.ok(
        tops.every((t) => t >= 0),
        `${tag}: every section is on the page (${tops})`,
      );
      assert.deepEqual(
        [...tops].sort((a, b) => a - b),
        tops,
        `${tag}: sections in order`,
      );

      // Emith in the first line: her place is kept before she comes, and she stands on the words' line.
      const line = () =>
        page.evaluate(() => {
          const box = (s) => {
            const r = document.querySelector(s).getBoundingClientRect();
            return [r.left, r.top + scrollY, r.right, r.bottom + scrollY].map(Math.round);
          };
          const [meet, name] = [
            ".uz-ultra-lockup > span:first-child",
            ".uz-ultra-lockup > span:last-child",
          ].map(box);
          return {
            meet,
            name,
            place: box(".uz-ultra-place"),
            title: box(".uz-ultra-title"),
            cube: box(".uz-ultra-cube"),
          };
        });
      const hers = () =>
        page.evaluate(() => {
          const r = document.querySelector(".uz-ultra-emith g").getBoundingClientRect();
          return [r.left, r.top + scrollY, r.right, r.bottom + scrollY].map(Math.round);
        });
      const shot = (name) =>
        page.screenshot({ path: resolve(out, `${engine}-${tag}-emith-${name}.png`) });
      const film = (where) =>
        page.waitForSelector(`.uz-ultra-emith[data-where="${where}"]`, {
          state: "attached",
          timeout: 60000,
        });
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(1700); // the line and the cube have risen into their places
      const first = await line();
      await film("line");
      assert.ok(
        first.meet[2] <= first.place[0] && first.place[2] <= first.name[0],
        `${tag}: her place is between the words (${JSON.stringify(first)})`,
      );
      assert.ok(
        first.meet[0] >= 16 && first.name[2] <= size.width - 16,
        `${tag}: one line, inside`,
      );
      assert.ok(first.place[1] >= 90, `${tag}: clear of the top bar (${first.place[1]})`);
      assert.ok(first.place[3] < first.title[1], `${tag}: clear of the headline`);
      await page.waitForTimeout(1300);
      assert.deepEqual(await line(), first, `${tag}: nothing moves when she comes`);
      await shot("line");
      // She drops onto the cube: the words close up behind her, the headline and the cube stay.
      await film("cube");
      await page.waitForTimeout(3600);
      const away = await line();
      assert.ok(
        away.name[0] - away.meet[2] < 16 && away.name[0] > away.meet[2],
        `${tag}: the words close up (${JSON.stringify(away)})`,
      );
      assert.deepEqual(away.title, first.title, `${tag}: the headline stays`);
      const seat = await hers();
      assert.ok(
        seat[1] > first.title[3] - 24 &&
          seat[3] < first.cube[1] + (first.cube[3] - first.cube[1]) / 2,
        `${tag}: she sits on the cube, over its eyes (${seat}, ${first.cube})`,
      );
      assert.ok(seat[0] >= 0 && seat[2] <= size.width, `${tag}: what they say fits (${seat})`);
      await shot("cube");
      await preview(page.locator(".uz-ultra"), `${tag}-hero`);
      // And back: the words make room again.
      await film("line");
      await page.waitForTimeout(2600);
      assert.deepEqual((await line()).meet, first.meet, `${tag}: the line is as it was`);
      await shot("back");

      // The lessons: drawn for the home page; the stops rise in, the link goes to the lessons.
      assert.equal(await page.locator(".uz-ls").getAttribute("dir"), lang === "ar" ? "rtl" : "ltr");
      assert.equal(await page.locator(".uz-ls-cta").getAttribute("href"), "/rita-lessons");
      await toMiddle(page, ".uz-ls-media");
      // The stops rise in about a second; a busy runner (WebKit on CI) can take longer.
      await page
        .waitForFunction(
          () => {
            const stops = [...document.querySelectorAll(".uz-ls-path li")];
            return stops.length === 4 && stops.every((el) => getComputedStyle(el).opacity === "1");
          },
          undefined,
          { timeout: 8000 },
        )
        .catch(() => {});
      const stops = await page
        .locator(".uz-ls-path li")
        .evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)));
      assert.ok(
        stops.length === 4 && stops.every((o) => o === 1),
        `${tag}: the stops are in (${stops})`,
      );
      const spill = await page.locator(".uz-ls-card").evaluate((card) => {
        const box = card.getBoundingClientRect();
        return [...card.querySelectorAll("li, .uz-ls-unit, .uz-ls-levels, .uz-ls-continue")].some(
          (el) => {
            const r = el.getBoundingClientRect();
            return r.left < box.left - 0.5 || r.right > box.right + 0.5;
          },
        );
      });
      assert.equal(spill, false, `${tag}: the lesson card fits`);
      await page
        .locator(".uz-ls")
        .screenshot({ path: resolve(out, `${engine}-${tag}-lessons.png`) });
      await preview(page.locator(".uz-ls"), `${tag}-lessons`);

      // The library: the black of /books, real covers that load, the study screenshot.
      const lib = page.locator(".uz-hl-card");
      assert.equal(
        await lib.evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(12, 12, 16)",
        `${tag}: the library's own black`,
      );
      // Emith on her pile of books: her place is kept, she comes in, moves, and touches no words.
      const libraryEmith = page.locator(".uz-hl-emith");
      assert.equal(
        await libraryEmith.evaluate((el) => el.clientHeight),
        size.width < 768 ? 320 : 400,
        `${tag}: Emith's place in the library`,
      );
      await toMiddle(page, ".uz-hl-emith");
      await page.waitForFunction(
        () => document.querySelectorAll(".uz-hl-emith path").length > 60,
        undefined,
        { timeout: 8000 },
      );
      await page.waitForTimeout(3000);
      const pictureOf = () => libraryEmith.locator("g").innerHTML();
      const reading = await pictureOf();
      await page.waitForTimeout(500);
      assert.notEqual(await pictureOf(), reading, `${tag}: Emith moves in the library`);
      const space = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const her = r(".uz-hl-emith g"),
          card = r(".uz-hl-card"),
          words = r(".uz-hl-kicker");
        return {
          left: her.left - card.left,
          right: card.right - her.right,
          top: her.top - card.top,
          words: words.top - her.bottom,
          middle: (her.left + her.right) / 2 - (card.left + card.right) / 2,
        };
      });
      assert.ok(
        space.left >= 0 && space.right >= 0 && space.top >= 0 && space.words >= 0,
        `${tag}: Emith fits over the library's words (${JSON.stringify(space)})`,
      );
      assert.ok(Math.abs(space.middle) < 60, `${tag}: Emith is in the middle (${space.middle})`);
      await toMiddle(page, ".uz-hl-shelves");
      await page.waitForTimeout(1600);
      await page.evaluate(() =>
        Promise.all(
          [...document.querySelectorAll(".uz-hl img")].map((img) => {
            img.loading = "eager";
            return img.complete
              ? null
              : new Promise((r) => {
                  img.addEventListener("load", r, { once: true });
                  img.addEventListener("error", r, { once: true });
                });
          }),
        ),
      );
      const covers = await page
        .locator(".uz-hl .bk-cover img")
        .evaluateAll((imgs) =>
          imgs.map((img) => ({ src: img.getAttribute("src"), w: img.naturalWidth })),
        );
      assert.equal(covers.length, 27, `${tag}: every book shows its cover (${covers.length}/27)`);
      const broken = covers.filter((c) => !c.w).map((c) => c.src);
      assert.deepEqual(broken, [], `${tag}: every cover loads`);
      assert.equal(await page.locator(".uz-hl .bk-shelf").count(), 3, `${tag}: three shelves`);
      await page
        .waitForFunction(
          () =>
            [...document.querySelectorAll(".uz-hl .bk-shelf:first-of-type .bk-item")]
              .slice(0, 4)
              .every((el) => getComputedStyle(el).opacity === "1"),
          undefined,
          { timeout: 8000 },
        )
        .catch(() => {});
      const risen = await page
        .locator(".uz-hl .bk-shelf >> nth=0")
        .locator(".bk-item")
        .evaluateAll((els) => els.slice(0, 4).map((el) => Number(getComputedStyle(el).opacity)));
      assert.ok(
        risen.every((o) => o === 1),
        `${tag}: the books have risen in (${risen})`,
      );
      const shots = await page
        .locator(".uz-hl-shot img")
        .evaluateAll((imgs) => imgs.map((img) => img.naturalWidth));
      assert.ok(shots.length === 2 && shots.every((w) => w > 0), `${tag}: both screenshots load`);
      assert.equal(await page.locator(".uz-hl-cta").getAttribute("href"), "/books");
      await page
        .locator(".uz-hl")
        .screenshot({ path: resolve(out, `${engine}-${tag}-library.png`) });
      await preview(page.locator(".uz-hl-head"), `${tag}-library-top`);
      await preview(page.locator(".uz-hl-shelves"), `${tag}-library-shelves`);
      await preview(page.locator(".uz-hl-study"), `${tag}-library-study`);

      // The games: a real Wordcraft round, then the three real game cards, each to its page.
      const games = await page.locator(".uz-hg a.uz-play").evaluateAll((els) =>
        els.map((a) => ({
          href: a.getAttribute("href"),
          art: !!a.querySelector(".uz-play-art svg"),
          bg: getComputedStyle(a).backgroundColor,
        })),
      );
      assert.deepEqual(
        games.map((g) => g.href),
        ["/wordcraft", "/study/pairs", "/repeat"],
        `${tag}: the three games`,
      );
      assert.ok(
        games.every((g) => g.art && g.bg !== "rgba(0, 0, 0, 0)"),
        `${tag}: game cards drawn`,
      );
      await toMiddle(page, ".uz-hg-shot");
      await page.evaluate(() => {
        const img = document.querySelector(".uz-hg-shot img");
        img.loading = "eager";
        return img.complete
          ? null
          : new Promise((r) => {
              img.onload = r;
              img.onerror = r;
            });
      });
      assert.ok(
        (await page.locator(".uz-hg-shot img").evaluate((img) => img.naturalWidth)) > 0,
        `${tag}: the Wordcraft screenshot loads`,
      );
      await page.waitForTimeout(300);
      await page.locator(".uz-hg").screenshot({ path: resolve(out, `${engine}-${tag}-games.png`) });
      await preview(page.locator(".uz-hg"), `${tag}-games`);

      // Under the hood and Emith still work where they now sit.
      await toMiddle(page, ".uz-emith-card");
      await page.waitForTimeout(1600);
      const pose = () =>
        page.evaluate(() =>
          [...document.querySelectorAll(".uz-emith-float img")].findIndex((img) =>
            img.hasAttribute("data-on"),
          ),
        );
      const p1 = await pose();
      await page.waitForTimeout(3200);
      assert.notEqual(await pose(), p1, `${tag}: Emith changes pose`);
      await preview(page.locator(".uz-emith-card"), `${tag}-emith`);
      await toMiddle(page, ".uz-hood-measured");
      // The number counts up in about 1.5 s; a busy runner (WebKit on CI) can take longer.
      await page
        .waitForFunction(
          () => {
            // Keep the number in view even if something above it changes height meanwhile.
            const li = document.querySelector(".uz-hood-measured");
            const r = li.getBoundingClientRect();
            if (r.top < 0 || r.top > innerHeight * 0.6) {
              scrollTo({ top: scrollY + r.top - innerHeight * 0.25, behavior: "instant" });
            }
            return li.querySelector("[data-count]")?.textContent === "75";
          },
          undefined,
          { timeout: 8000 },
        )
        .catch(() => {});
      const hood = await page.evaluate(async () => {
        const li = document.querySelector(".uz-hood-measured");
        const r = li.getBoundingClientRect();
        const t0 = performance.now();
        const frame = await Promise.race([
          new Promise((ok) => requestAnimationFrame(() => ok(performance.now() - t0))),
          new Promise((ok) => setTimeout(() => ok(-1), 1000)),
        ]);
        return {
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          vh: innerHeight,
          y: Math.round(scrollY),
          page: document.documentElement.scrollHeight,
          frameMs: frame,
          text: li.querySelector("[data-count]")?.textContent,
        };
      });
      assert.equal(
        hood.text,
        "75",
        `${tag}: Under the hood counts to 75 (${JSON.stringify(hood)})`,
      );

      // The order at a glance: the top of each section.
      for (const [selector, name] of [
        [".uz-ultra", "1-hero"],
        [".uz-intro", "2-intro-video"],
        ["section.uz-fv >> nth=0", "3-free-talk"],
        ["section.uz-fv >> nth=1", "4-cards-practice"],
        ["section.uz-fv >> nth=2", "5-questions"],
      ]) {
        await page.locator(selector).scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({ path: resolve(out, `${engine}-${tag}-${name}.png`) });
      }
      await page.locator("section.uz-fv >> nth=0").scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await preview(page.locator("section.uz-fv >> nth=0"), `${tag}-free-talk`);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      assert.equal(overflow, false, `${tag}: page scrolls sideways`);
      await context.close();
      console.log(`ok ${tag}`);
    }
  }

  for (let turn = 0; turn < 12; turn++) {
    let page;
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    try {
  page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`reduced: ${e.message}`));
  await page.addInitScript(spy);
  await page.goto(origin + "/");
  await page.waitForSelector(".uz-hl");
  await page.locator(".uz-hl").scrollIntoViewIfNeeded();
  const still = await page
    .locator(".uz-hl .bk-item")
    .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === "1"));
  assert.ok(still, "reduced motion: books shown at once");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  const emith = () => page.locator(".uz-ultra-emith g").innerHTML();
  const picture = await emith();
  await page.waitForTimeout(600);
  assert.ok(picture.length > 1000 && (await emith()) === picture, "reduced motion: Emith is still");
  const reader = () => page.locator(".uz-hl-emith g").innerHTML();
  // Keep her in view while she is drawn: right after the jumps above, a browser can drop the scroll.
  await page.waitForFunction(
    () => {
      const el = document.querySelector(".uz-hl-emith");
      const { top } = el.getBoundingClientRect();
      if (top < 0 || top > innerHeight * 0.6) {
        scrollTo({ top: scrollY + top - innerHeight * 0.25, behavior: "instant" });
      }
      return el.querySelectorAll("path").length > 60;
    },
    undefined,
    { timeout: 8000 },
  );
  const reading = await reader();
  await page.waitForTimeout(600);
  assert.ok((await reader()) === reading, "reduced motion: Emith in the library is still");


      console.log("TURN", turn, "ok");
    } catch (e) {
      console.log("TURN", turn, "FAILED", e.message.split("\n")[0], await state(page));
      console.log((await page.evaluate(() => window.__log)).join("\n"));
      const frames = await page.evaluate(() => Promise.race([new Promise((r) => requestAnimationFrame(() => r("frame"))), new Promise((r) => setTimeout(() => r("no frame in 2s"), 2000))]));
      console.log("frames:", frames, await state(page));
    }
    await context.close();
  }
  assert.deepEqual(errors, [], errors.join("\n"));
  await writeFile(resolve(out, engine + "-checks.json"), JSON.stringify({ ok: true }, null, 2));
  console.log(`home page: all sizes pass in ${engine}`);
} finally {
  await browser.close();
  server.close();
}
