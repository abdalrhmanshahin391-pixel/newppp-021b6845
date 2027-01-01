// Cartesia's support on the home page, right under the owner's film: the real components served
// locally with no account or database, at phone, iPad (both ways) and computer sizes, English and
// Arabic. Nothing remote is contacted.
// - it stands between the film and the first recording, and nothing spills sideways;
// - the logo is the official file, whole, in its own proportions, and the wave leaves it room;
// - the wave is spoken once by itself, the logo comes in its pause, then everything is still;
// - the button plays the real recording, the wave turns blue, and a second press stops it;
// - nothing of the recording is fetched before the press; reduced motion shows all of it at once.
// While the official logo file is not in the repository, a box that says so stands in for the
// pictures, and the check fails at the end: the page must never ship without the real file.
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

const LOGO = "/home/cartesia/cartesia-startups-primary.svg";
const official = existsSync(resolve(root, "public" + LOGO));
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="100"><rect x="2" y="2" width="596" height="96" rx="14" fill="#fff" stroke="#9a9aa0" stroke-width="2" stroke-dasharray="9 8"/><text x="300" y="44" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="25" font-weight="600" fill="#47474a">Cartesia Startups logo goes here</text><text x="300" y="74" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="19" fill="#6d6d73">placeholder, waiting for the official file</text></svg>`;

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
  ".mp3": "audio/mpeg",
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
    ["/fonts/", "/home/", "/book-covers/", "/media/", "/art/", "/sounds/"].some((p) =>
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
const browser = await pw[engine].launch({
  headless: true,
  args: engine === "chromium" ? ["--autoplay-policy=no-user-gesture-required"] : [],
});
const errors = [];
const print = (name, jpg) => {
  if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
  console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
};
/** The section in the middle of the screen; `lift` moves it up (more of what follows). */
const center = (page, lift = 0) =>
  page.evaluate((lift) => {
    const r = document.querySelector(".uz-ct").getBoundingClientRect();
    const top = scrollY + r.top + r.height / 2 - innerHeight / 2 + lift;
    scrollTo({ top, behavior: "instant" });
  }, lift);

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
      logo: box(".uz-ct-logo"),
      before: box('[data-half="before"]'),
      after: box('[data-half="after"]'),
      natural: [img.naturalWidth, img.naturalHeight],
      spill: document.documentElement.scrollWidth > innerWidth + 1,
      wide: innerWidth,
    };
  });
const bars = (page) =>
  page.locator(".uz-ct-bars").evaluateAll((p) => p.map((x) => x.getAttribute("d")));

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
  const asked = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  page.on("pageerror", (e) => errors.push(`${size.name}-${lang}: ${e.message}`));
  await page.goto(`${origin}/?lang=${lang}`);
  await page.waitForSelector(".uz-ct-logo", { state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, asked };
}

async function checkSize(size, lang) {
  const tag = `${size.name}-${lang}`;
  const { context, page, asked } = await open(size, lang);
  const shot = async (name) => {
    await page.screenshot({ path: resolve(out, `${engine}-${tag}-${name}.png`) });
    print(`${tag}-${name}`, await page.screenshot({ type: "jpeg", quality: 72 }));
  };
  await center(page);
  await page.waitForSelector(".uz-ct-stage:not([data-ready])", { state: "attached" });
  if (lang === "en") {
    await page.waitForTimeout(700);
    await shot("1-speaking");
  }
  await page.waitForSelector(".uz-ct-stage[data-ready]");
  await page.waitForTimeout(3000);
  const settled = await bars(page);
  await page.waitForTimeout(400);
  assert.deepEqual(await bars(page), settled, `${tag}: still once the sentence is over`);
  assert.ok(
    settled.every((d) => d.split("M").length === 57),
    `${tag}: every bar is drawn`,
  );

  const at = await layout(page);
  const info = JSON.stringify(at);
  assert.ok(at.natural[0] > 0, `${tag}: the logo loads`);
  const shape = (at.logo.r - at.logo.l) / (at.logo.b - at.logo.t);
  assert.ok(
    Math.abs(shape / (at.natural[0] / at.natural[1]) - 1) < 0.01,
    `${tag}: the logo keeps its proportions (${info})`,
  );
  assert.ok(Math.abs(at.section.t - at.film.b) < 1, `${tag}: right under the film (${info})`);
  assert.ok(Math.abs(at.next.t - at.section.b) < 1, `${tag}: the recordings follow (${info})`);
  assert.ok(at.logo.l >= 16 && at.logo.r <= at.wide - 16, `${tag}: the logo is whole (${info})`);
  const room =
    size.width >= 1024
      ? Math.min(at.logo.l - at.before.r, at.after.l - at.logo.r)
      : Math.min(at.logo.t - at.before.b, at.after.t - at.logo.b);
  assert.ok(room >= 32, `${tag}: room around the logo (${room})`);
  if (size.width >= 1024) {
    const middle = (b) => (b.t + b.b) / 2;
    assert.ok(
      Math.abs(middle(at.logo) - middle(at.before)) < 1,
      `${tag}: the voice runs through the middle of the logo (${info})`,
    );
  }
  assert.equal(at.spill, false, `${tag}: nothing spills sideways`);
  await shot("2-section");

  // Nothing of the recording before the press; then the voice, in blue, and a second press stops it.
  assert.ok(!asked.includes("/sounds/uzyra/meaning-1.mp3"), `${tag}: no sound fetched before`);
  const button = page.locator(".uz-ct-play");
  const size48 = await button.evaluate((b) => [b.offsetWidth, b.offsetHeight]);
  assert.ok(size48[1] >= 48, `${tag}: a full-size button (${size48})`);
  if (engine === "chromium") {
    await button.click();
    await page.waitForSelector(".uz-ct-stage[data-playing]");
    await page.waitForFunction(
      () =>
        document.querySelector('[data-half="after"] .uz-ct-spoken').getAttribute("d").length > 200,
      undefined,
      { timeout: 10000 },
    );
    await shot("3-playing");
    assert.ok(asked.includes("/sounds/uzyra/meaning-1.mp3"), `${tag}: the real recording`);
    assert.deepEqual(
      await button.evaluate((b) => [b.offsetWidth, b.offsetHeight]),
      size48,
      `${tag}: the button keeps its size`,
    );
    await page.waitForSelector(".uz-ct-stage:not([data-playing])", { timeout: 10000 });
    await button.click();
    await page.waitForSelector(".uz-ct-stage[data-playing]");
    await button.click();
    await page.waitForSelector(".uz-ct-stage:not([data-playing])");
  }
  // In its place: the end of the film over it, and the first recording under it.
  await page.evaluate(() => {
    const r = document.querySelector(".uz-ct").getBoundingClientRect();
    scrollTo({ top: scrollY + r.top - innerHeight * 0.3, behavior: "instant" });
  });
  await page.waitForTimeout(1500);
  await shot("4-under-the-film");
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

  const { context, page } = await open(SIZES[4], "en", { reducedMotion: "reduce" });
  await page.waitForSelector(".uz-ct-stage[data-ready]", { state: "attached" });
  await center(page);
  const whole = await bars(page);
  await page.waitForTimeout(500);
  assert.deepEqual(await bars(page), whole, "reduced motion: still");
  assert.equal(
    await page.locator(".uz-ct-logo").evaluate((el) => getComputedStyle(el).opacity),
    "1",
    "reduced motion: the logo is there at once",
  );
  await context.close();
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  server.close();
}
assert.ok(
  official,
  `public${LOGO} is missing: add Cartesia's own Startups lockup from cartesia.ai/brand, unchanged`,
);
console.log("Cartesia's support: all checks passed");
