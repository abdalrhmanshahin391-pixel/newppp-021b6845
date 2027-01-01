// The thank-you to Cartesia on the home page, right under the owner's film: the real components
// served locally with no account or database, at phone, iPad (both ways) and computer sizes, English
// and Arabic. Nothing remote is contacted.
// - it stands between the film and the first recording, and nothing spills sideways;
// - the logo is the owner's transparent file, whole, sharp, in its own proportions, alone on its
//   black card, on the left of the words (above them on phones);
// - «Thank you, Cartesia» is typed in once on two lines, in English for every visitor;
// - Emith comes with her flowers, moves, and keeps off the card;
// - reduced motion: the words are there at once, and one still picture.
// While that file is not in the repository, a box that says so stands in for the pictures, and the
// check fails at the end: the page must never ship without it.
// Screenshots go to output/cartesia-support/. PRINT_PREVIEW=1 prints small JPEG copies into the log.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, writeFile, stat } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd(),
  out = resolve(root, "output/cartesia-support");
await mkdir(out, { recursive: true });

const LOGO = "/home/cartesia/cartesia-symbol.png";
const file = resolve(root, "public" + LOGO);
const official = existsSync(file);
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect x="30" y="54" width="540" height="490" rx="40" fill="none" stroke="#8d8d98" stroke-width="5" stroke-dasharray="26 20"/><text x="300" y="290" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="54" font-weight="600" fill="#fff">Cartesia’s logo</text><text x="300" y="350" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="34" fill="#b4b4be">waiting for the</text><text x="300" y="394" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="34" fill="#b4b4be">transparent file</text></svg>`;

const homeSource = await readFile(
  resolve(root, "src/components/home/procreate/ProHome.tsx"),
  "utf8",
);
assert.match(
  homeSource,
  /<IntroVideo \/>\s*<CartesiaSupport \/>\s*<FeatureVideos \/>/,
  "right under the film",
);

const STUBS = {
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
};
const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {createRootRoute, createRouter, RouterProvider, createMemoryHistory} from '@tanstack/react-router';
import {IntroVideo} from './src/components/home/procreate/IntroVideo';
import {CartesiaSupport} from './src/components/home/procreate/CartesiaSupport';
import {FeatureVideos} from './src/components/home/procreate/FeatureVideos';
function Home(){return <main className="uz-home rita-cream edith-light edith-premium relative min-h-screen overflow-clip bg-black text-white" style={{fontFamily:'var(--font-grotesk)'}}><IntroVideo/><CartesiaSupport/><FeatureVideos/><div className="qa-tail">Uzywa · Learn at your pace</div></main>}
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
for (const directory of ["src/components/home/procreate"]) {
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
  if (url.pathname === LOGO && !official) {
    res.setHeader("Content-Type", "image/svg+xml");
    return res.end(PLACEHOLDER);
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
const print = (name, jpg) => {
  if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
  console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
};
/** Puts the section's top `share` of the way down the screen. */
const place = (page, share) =>
  page.evaluate((share) => {
    const top = scrollY + document.querySelector(".uz-ct").getBoundingClientRect().top;
    scrollTo({ top: top - innerHeight * share, behavior: "instant" });
  }, share);

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "small-phone", width: 320, height: 640, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1440, height: 900, touch: false },
  { name: "desktop", width: 1920, height: 1080, touch: false },
];

/** Where everything is, in page pixels. */
const layout = (page) =>
  page.evaluate(() => {
    const box = (s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY };
    };
    const img = document.querySelector(".uz-ct-logo");
    return {
      film: box(".uz-intro"),
      section: box(".uz-ct"),
      next: box("section.uz-fv"),
      card: box(".uz-ct-card"),
      logo: box(".uz-ct-logo"),
      words: box(".uz-ct-words"),
      emith: box(".uz-ct-emith"),
      natural: img.naturalWidth,
      spill: document.documentElement.scrollWidth > innerWidth + 1,
      wide: innerWidth,
    };
  });
const typed = (page) =>
  page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".uz-ct-big .uz-ag-last")).visibility === "visible",
    undefined,
    { timeout: 8000 },
  );

async function open(size, lang, extra = {}) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    hasTouch: size.touch,
    isMobile: size.touch && size.width < 800,
    deviceScaleFactor: size.width < 800 ? 2 : 1,
    locale: lang === "ar" ? "ar-JO" : "en-GB",
    ...extra,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${size.name}-${lang}: ${e.message}`));
  await page.goto(`${origin}/?lang=${lang}`);
  await page.waitForSelector(".uz-ct-logo", { state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

async function checkSize(size, lang) {
  const tag = `${size.name}-${lang}`;
  const { context, page } = await open(size, lang);
  const shot = async (name) => {
    await page.screenshot({ path: resolve(out, `${engine}-${tag}-${name}.png`) });
    print(`${tag}-${name}`, await page.screenshot({ type: "jpeg", quality: 74 }));
  };
  await place(page, size.width < 768 ? 0.06 : 0.16);
  await page.waitForSelector(".uz-ct-emith[data-film]");
  await page.waitForSelector(".uz-ct-grid[data-shown]");
  // On a small phone the words start under the screen: they are typed when they are reached.
  await page.locator(".uz-ct-for").evaluate((el) => {
    const { bottom } = el.getBoundingClientRect();
    if (bottom > innerHeight) scrollBy({ top: bottom - innerHeight + 24, behavior: "instant" });
  });
  await typed(page);
  await place(page, size.width < 768 ? 0.06 : 0.16);
  // She has drawn herself and holds the flowers out, bowing.
  await page.waitForTimeout(3000);
  const at = await layout(page);
  const info = JSON.stringify(at);
  assert.equal(at.natural, 600, `${tag}: the logo loads`);
  const [w, h] = [at.logo.r - at.logo.l, at.logo.b - at.logo.t];
  assert.ok(Math.abs(w - h) < 1 && w <= 300, `${tag}: the logo's own shape, and sharp (${info})`);
  assert.ok(
    Math.min(at.logo.l - at.card.l, at.card.r - at.logo.r, at.logo.t - at.card.t) >= 32,
    `${tag}: room around the logo (${info})`,
  );
  assert.ok(Math.abs(at.section.t - at.film.b) < 1, `${tag}: right under the film (${info})`);
  assert.ok(Math.abs(at.next.t - at.section.b) < 1, `${tag}: the recordings follow (${info})`);
  assert.ok(
    size.width >= 768 ? at.card.r + 32 <= at.words.l : at.card.b + 32 <= at.words.t,
    `${tag}: the logo on the left, the words on the right; or over them (${info})`,
  );
  assert.ok(at.card.l >= 0 && at.words.r <= at.wide, `${tag}: all of it fits (${info})`);
  assert.equal(at.spill, false, `${tag}: nothing spills sideways`);
  await shot("1-offers");

  const picture = () => page.locator(".uz-ct-emith g").innerHTML();
  const before = await picture();
  await page.waitForTimeout(400);
  assert.notEqual(await picture(), before, `${tag}: Emith moves`);

  const words = await page.evaluate(() => {
    const name = document.querySelector(".uz-ct-big");
    const letters = [...name.querySelectorAll(".uz-ag-ch")].map((el) => el.getBoundingClientRect());
    return {
      lang: document.querySelector(".uz-ct").lang,
      text: document.querySelector(".uz-ct-title").innerText.replace(/\s+/g, " "),
      lines: new Set(letters.map((r) => Math.round(r.top))).size,
      right: Math.max(...letters.map((r) => r.right)),
      name: getComputedStyle(document.querySelector(".uz-ct-card")).backgroundColor,
    };
  });
  assert.equal(words.lang, "en", `${tag}: in English for everyone`);
  assert.match(words.text, /Thank you, Cartesia.*for supporting Uzywa\.$/, `${tag}: ${words.text}`);
  assert.equal(words.lines, 2, `${tag}: two lines`);
  assert.ok(words.right <= size.width - 12, `${tag}: the big words fit (${words.right})`);
  assert.equal(words.name, "rgb(18, 17, 23)", `${tag}: the card is black`);

  // In its place: the end of the film over it.
  await place(page, 0.3);
  await page.waitForTimeout(700);
  await shot("4-under-the-film");
  if (size.width < 768) {
    await page.evaluate(() => {
      const r = document.querySelector(".uz-ct-words").getBoundingClientRect();
      scrollTo({ top: scrollY + r.bottom + 40 - innerHeight, behavior: "instant" });
    });
    await page.waitForTimeout(500);
    await shot("5-words");
  }
  await context.close();
  console.log(`ok ${tag}`);
}

try {
  const jobs = SIZES.flatMap((size) => ["en", "ar"].map((lang) => [size, lang]));
  // Three at a time: quick, and the timings stay true.
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await checkSize(...job);
  };
  await Promise.all([worker(), worker(), worker()]);

  for (const size of [SIZES[4], SIZES[0]]) {
    const night = await open(size, "en");
    await night.page.goto(`${origin}/?lang=en&night=1`);
    await place(night.page, size.width < 768 ? 0.06 : 0.16);
    await night.page.waitForSelector(".uz-ct-emith[data-film]");
    await night.page.waitForTimeout(4300);
    print(`night-${size.name}`, await night.page.screenshot({ type: "jpeg", quality: 74 }));
    await night.context.close();
  }
  const { context, page } = await open(SIZES[4], "en", { reducedMotion: "reduce" });
  await place(page, 0.16);
  await page.waitForSelector(".uz-ct-emith[data-film]");
  const still = await page.locator(".uz-ct-emith g").innerHTML();
  await page.waitForTimeout(3000);
  assert.equal(await page.locator(".uz-ct-emith g").innerHTML(), still, "reduced motion: still");
  assert.ok(
    await page.locator(".uz-ct-big .uz-ag-ch, .uz-ct-for").evaluateAll((els) =>
      els.every((el) => {
        const css = getComputedStyle(el);
        return css.visibility === "visible" && css.opacity === "1";
      }),
    ),
    "reduced motion: the words are there",
  );
  await context.close();
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  server.close();
}
assert.ok(
  official,
  `public${LOGO} is missing: add Cartesia's symbol with a transparent background`,
);
// Transparent: a PNG with alpha (colour type 4 or 6), or a palette with a transparency table.
const png = await readFile(file);
assert.ok(
  [4, 6].includes(png[25]) || png.includes(Buffer.from("tRNS")),
  "the logo's own background is transparent: a white one would show as a square on the black card",
);
console.log("The thank-you to Cartesia: all checks passed");
