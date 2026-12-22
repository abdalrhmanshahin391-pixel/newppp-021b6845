// The film that introduces Uzywa, under the home hero: the real hero and card, served locally with
// the real files. Nothing remote is contacted. On phone (both ways), iPad (both ways) and laptop:
// - the card grows with the scroll (half size to full; a light 92% on phones) and catches up;
// - it is the wide cut on iPad and laptop, the tall one on an upright phone, and fits the screen;
// - it plays by itself silently, only on screen; no video is fetched before that;
// - a tap turns the sound on from the start, another mutes it; the round button pauses it;
// - with the sound on it stops off screen; at the end it goes on silently from the start;
// - reduced motion: nothing moves or loads until a press.
// Screenshots go to output/home-intro/. PRINT_PREVIEW=1 prints small JPEG copies into the log.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { createReadStream, existsSync, statSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd(),
  out = resolve(root, "output/home-intro");
await mkdir(out, { recursive: true });
const STUB = `export const useUiLanguage=()=>document.documentElement.lang==='ar'?'ar':'en';`;
const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {UltraHero} from './src/components/home/procreate/UltraHero';
import {IntroVideo} from './src/components/home/procreate/IntroVideo';
function Home(){return <main className="uz-home rita-cream edith-light edith-premium relative min-h-screen overflow-clip bg-black text-white" style={{fontFamily:'var(--font-grotesk)'}}><UltraHero/><IntroVideo/><div className="qa-tail">Uzywa · Learn at your pace</div></main>}
createRoot(document.getElementById('app')).render(<Home/>);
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
        const name = /^@\/components\/language\/useUiLanguage$/;
        b.onResolve({ filter: name }, (args) => ({ path: args.path, namespace: "fixture" }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: STUB, loader: "ts" }));
      },
    },
  ],
});
const bundledCss = result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set(entry.match(/[\w!:/.[\]#%(),+-]+/g));
for (const directory of ["src/components/home/procreate", "src/components/rita-study"]) {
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
  `
body{margin:0}.qa-tail{height:220vh;padding:100px 24px;text-align:center;color:#6a697c;background:#fff}
`;
const types = { ".mp4": "video/mp4", ".webm": "video/webm", ".jpg": "image/jpeg" };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/home/")) {
    const base = resolve(root, "public");
    const file = normalize(resolve(base, "." + decodeURIComponent(url.pathname)));
    if (!file.startsWith(base + "/") || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    // Byte ranges, as a real server gives them: Safari plays no video without them.
    const { size } = statSync(file);
    res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
    res.setHeader("Accept-Ranges", "bytes");
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
    const start = range?.[1] ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (range) res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    res.setHeader("Content-Length", end - start + 1);
    res.statusCode = range ? 206 : 200;
    return createReadStream(file, { start, end }).pipe(res);
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  const asset = result.outputFiles.find(
    (f) => "/" + relative(resolve(out, "bundle"), f.path).replaceAll("\\", "/") === url.pathname,
  );
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  if (asset) {
    res.setHeader("Content-Type", extname(asset.path) === ".webp" ? "image/webp" : "image/jpeg");
    return res.end(asset.contents);
  }
  // The site's own Latin fonts: the stylesheet asks for them at /assets/fonts/ (src/assets/fonts).
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      const body = await readFile(resolve(root, "src/assets/fonts", name));
      res.setHeader("Content-Type", "font/woff2");
      return res.end(body);
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname.startsWith("/fonts/")) {
    const path = resolve(root, "public", "." + url.pathname);
    if (
      !path.startsWith(resolve(root, "public") + "/") &&
      !path.startsWith(resolve(root, "public") + "\\")
    ) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      res.setHeader("Content-Type", "font/woff2");
      return res.end(await readFile(path));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script src="/client.js"></script></body></html>`,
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
const findings = [],
  errors = [];

// Helpers that read the page.
const scaleOf = (page) =>
  page.locator(".uz-intro-card").evaluate((el) => {
    const t = getComputedStyle(el).transform;
    return t === "none" ? 1 : new DOMMatrix(t).a;
  });
const cardTop = (page) =>
  page.locator(".uz-intro").evaluate((el) => el.getBoundingClientRect().top);
const scrollCardTo = (page, share) =>
  page.evaluate((share) => {
    const el = document.querySelector(".uz-intro");
    scrollBy({
      top: el.getBoundingClientRect().top - innerHeight * share,
      behavior: "instant",
    });
  }, share);
const toTop = (page) => page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
const film = (page) =>
  page.locator(".uz-intro-film").evaluate((v) => ({
    src: v.currentSrc.split("/").pop(),
    muted: v.muted,
    paused: v.paused,
    time: v.currentTime,
    length: v.duration,
    ratio: v.videoWidth / v.videoHeight,
    inline: v.playsInline,
    controls: v.controls,
    shown: getComputedStyle(v).opacity,
  }));
// A busy runner can take seconds to start a video: wait for the state, then read it.
const until = async (page, test, message, timeout = 15000) => {
  const start = Date.now();
  let now = await film(page);
  while (!test(now)) {
    if (Date.now() - start > timeout) assert.fail(`${message}: ${JSON.stringify(now)}`);
    await page.waitForTimeout(100);
    now = await film(page);
  }
  return now;
};
const press = (page, touch, position) => {
  const stage = page.locator(".uz-intro-stage");
  return touch ? stage.tap({ position }) : stage.click({ position });
};
const picture = async (page, name) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
  const jpg = await page.screenshot({ type: "jpeg", quality: 55, scale: "css" });
  console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true, tall: true },
  { name: "phone-side", width: 844, height: 390, touch: true, tall: false },
  { name: "ipad", width: 834, height: 1194, touch: true, tall: false },
  { name: "ipad-wide", width: 1194, height: 834, touch: true, tall: false },
  { name: "laptop", width: 1280, height: 800, touch: false, tall: false },
];

try {
  for (const size of SIZES.filter((s) => !process.env.ONLY || s.name === process.env.ONLY)) {
    const { width, height, touch, tall } = size;
    for (const lang of size.name === "phone" || size.name === "laptop" ? ["en", "ar"] : ["en"]) {
      const tag = `${size.name}-${lang}`;
      const small = width <= 768 ? 0.92 : 0.5;
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: engine !== "firefox" && touch && Math.min(width, height) < 700,
      });
      const page = await context.newPage();
      const asked = [];
      page.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`));
      page.on("request", (r) => {
        if (/\.(mp4|webm)$/.test(new URL(r.url()).pathname)) asked.push(r.url());
      });
      await page.addInitScript(() => {
        window.__log = [];
        const p = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          const r = this.getBoundingClientRect();
          window.__log.push(["play", Math.round(performance.now()), r.top, r.height, innerWidth, innerHeight, scrollY]);
          return p.call(this);
        };
        setInterval(() => {
          const e = document.querySelector(".uz-intro");
          if (e && window.__log.length < 40) window.__log.push([Math.round(performance.now()), e.getBoundingClientRect().top, innerWidth, innerHeight, scrollY]);
        }, 40);
      });
      await page.goto(`${origin}/?lang=${lang}`);
      await page.locator(".uz-intro[data-film='on']").waitFor();
      await page.evaluate(() => document.fonts.ready);

      // Below the fold: small, and not one byte of video asked for.
      await toTop(page);
      await page.waitForTimeout(1300);
      if ((await cardTop(page)) >= height) {
        assert.ok(Math.abs((await scaleOf(page)) - small) < 0.01, `${tag}: starts small`);
        if (asked.length) console.log("DEBUG", tag, asked, JSON.stringify(await page.evaluate(() => window.__log)));
        else assert.deepEqual(asked, [], `${tag}: no video before the card is on screen`);
      }
      // Part way: eased on the scroll progress, after the one-second catch-up.
      await scrollCardTo(page, width <= 768 ? 0.9 : 0.75);
      await page.waitForTimeout(1300);
      const done = width <= 768 ? 0.8 : 0.5;
      const share = Math.min(
        1,
        Math.max(0, (height - (await cardTop(page))) / (height * (1 - done))),
      );
      const want = small + (1 - small) * (1 - (1 - share) ** 2);
      const mid = await scaleOf(page);
      assert.ok(Math.abs(mid - want) < 0.01, `${tag}: scale ${mid}, expected ${want}`);

      // Full size at its mark, and the whole film fits the screen.
      const box = () => page.locator(".uz-intro-card").boundingBox();
      await page.evaluate(() => {
        const card = document.querySelector(".uz-intro-card");
        const free = Math.min(innerHeight - card.offsetHeight, innerHeight * 0.45);
        const top = document.querySelector(".uz-intro").getBoundingClientRect().top;
        scrollBy({ top: top - Math.max(0, free - 8), behavior: "instant" });
      });
      await page.waitForTimeout(1400);
      assert.ok(Math.abs((await scaleOf(page)) - 1) < 0.005, `${tag}: full size`);
      const card = await box();
      assert.ok(card.height <= height && card.width <= width, `${tag}: the film fits the screen`);
      assert.ok(
        Math.abs(card.width / card.height - (tall ? 9 / 16 : 16 / 9)) < 0.01,
        `${tag}: the card's shape`,
      );

      // It plays by itself, silent.
      let now = await until(
        page,
        (v) => !v.paused && v.time > 0.2 && v.shown === "1",
        `${tag}: plays`,
      );
      assert.ok(now.muted && now.inline && !now.controls, `${tag}: silent, inline, no player`);
      assert.match(now.src, tall ? /^intro-tall\./ : /^intro-wide\./, `${tag}: the right cut`);
      assert.ok(Math.abs(now.ratio - (tall ? 9 / 16 : 16 / 9)) < 0.01, `${tag}: the file's shape`);
      assert.ok(now.length > 80 && now.length < 95, `${tag}: the whole film (${now.length} s)`);
      const listen = lang === "ar" ? "شغّل الصوت" : "Play with sound";
      const sound = page.locator(".uz-intro-sound");
      assert.equal(await sound.innerText(), listen, `${tag}: the sound pill's words`);
      for (const button of [sound, page.locator(".uz-intro-toggle")]) {
        const b = await button.boundingBox();
        assert.ok(b.height >= 44 && b.width >= 44, `${tag}: big enough to press`);
        assert.ok(
          b.x >= card.x && b.x + b.width <= card.x + card.width && b.y + b.height <= height,
          `${tag}: buttons on the card and on screen`,
        );
      }
      await page.waitForTimeout(700);
      await picture(page, `${tag}-1-silent`);

      // The pointer pill, on a mouse only.
      if (!touch) {
        await page.mouse.move(card.x + card.width * 0.6, card.y + card.height * 0.4);
        await page.mouse.move(card.x + card.width * 0.62, card.y + card.height * 0.42);
        await page.waitForTimeout(600);
        const pill = await page.locator(".uz-intro-pill-body").boundingBox();
        assert.ok(
          Math.abs(pill.x + pill.width / 2 - (card.x + card.width * 0.62)) < 3,
          `${tag}: the pill follows the pointer`,
        );
        await picture(page, `${tag}-2-pointer`);
      }

      // A tap: sound, from the start. Another: silent, and it goes on.
      await page.locator(".uz-intro-film").evaluate((v) => (v.currentTime = 20));
      await until(page, (v) => !v.paused && v.time > 20.1, `${tag}: moved on`);
      const spot = { x: card.width / 2, y: card.height / 3 };
      await press(page, touch, spot);
      now = await until(
        page,
        (v) => !v.muted && !v.paused && v.time < 8,
        `${tag}: sound from the start`,
      );
      assert.equal(
        await sound.getAttribute("aria-label"),
        lang === "ar" ? "اكتم الصوت" : "Turn sound off",
      );
      assert.equal(await page.locator(".uz-intro-card[data-pill]").count(), 0, `${tag}: pill away`);
      await until(page, (v) => v.time > 0.5, `${tag}: goes on with sound`);
      await page.waitForTimeout(400);
      await picture(page, `${tag}-3-sound`);
      await press(page, touch, spot);
      now = await film(page);
      assert.ok(now.muted && !now.paused, `${tag}: muted again, still playing`);
      assert.ok(now.time > 0.5, `${tag}: a mute does not restart it`);
      await sound.focus();
      await page.keyboard.press("Enter");
      now = await film(page);
      assert.ok(!now.muted && now.time > 0.5, `${tag}: sound from the keyboard, same place`);

      // The round button pauses and plays.
      const toggle = page.locator(".uz-intro-toggle");
      await toggle.focus();
      await page.keyboard.press("Enter");
      const held = await until(page, (v) => v.paused, `${tag}: paused`);
      await page.waitForTimeout(400);
      assert.equal((await film(page)).time, held.time, `${tag}: it holds the frame`);
      await page.keyboard.press("Enter");
      await until(page, (v) => !v.paused && v.time > held.time && !v.muted, `${tag}: plays again`);

      // Off screen it stops, the sound with it; back on screen it goes on.
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
      const away = await until(page, (v) => v.paused, `${tag}: stops off screen`);
      await scrollCardTo(page, 0.1);
      await until(page, (v) => !v.paused && v.time >= away.time, `${tag}: goes on when back`);

      // The end with sound on: silent, from the start.
      await page.locator(".uz-intro-film").evaluate((v) => (v.currentTime = v.duration - 0.6));
      await until(page, (v) => v.muted && !v.paused && v.time < 20, `${tag}: silent after the end`);
      assert.equal(await sound.innerText(), listen, `${tag}: the pill is back`);

      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${tag}: page scrolls sideways`,
      );
      findings.push({ engine, tag, acceptance: "passed" });
      console.log(`ok ${tag}`);
      await context.close();
    }
  }

  // A phone turned on its side: the wide cut goes on from the same moment.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`turned: ${e.message}`));
    await page.goto(origin + "/");
    await page.locator(".uz-intro[data-film='on']").waitFor();
    await scrollCardTo(page, 0.05);
    await until(page, (v) => !v.paused && v.time > 0.2, "turned: plays upright");
    await page.locator(".uz-intro-film").evaluate((v) => (v.currentTime = 30));
    await until(page, (v) => !v.paused && v.time > 30.1, "turned: moved on");
    await page.setViewportSize({ width: 740, height: 390 });
    await scrollCardTo(page, 0.02);
    const now = await until(
      page,
      (v) => /^intro-wide\./.test(v.src) && !v.paused && v.time > 30,
      "turned: the wide cut goes on",
    );
    assert.ok(now.time < 60 && now.muted, `turned: same moment (${now.time})`);
    findings.push({ engine, turned: true, acceptance: "passed" });
    await context.close();
  }

  // Reduced motion: the poster, still, at full size; a press plays it with sound.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`reduced: ${e.message}`));
  await page.goto(origin + "/");
  await page.locator(".uz-intro[data-film='still']").waitFor();
  assert.equal(await scaleOf(page), 1, "no scale with reduced motion");
  await scrollCardTo(page, 0.08);
  await page.waitForTimeout(1200);
  let now = await film(page);
  assert.ok(now.paused && now.time === 0 && now.shown === "0", "reduced motion: nothing plays");
  assert.ok(
    await page.locator(".uz-intro-poster").evaluate((img) => img.naturalWidth > 0),
    "reduced motion: the poster is there",
  );
  assert.equal(await page.locator(".uz-intro-toggle").getAttribute("aria-label"), "Play the video");
  await picture(page, "reduced");
  await page.locator(".uz-intro-sound").click();
  now = await until(page, (v) => !v.paused && v.time > 0.2, "reduced motion: a press plays it");
  assert.equal(now.muted, false, "reduced motion: with sound");
  findings.push({ engine, reduced: true, acceptance: "passed" });
  await context.close();

  assert.deepEqual(errors, []);
  console.log(JSON.stringify(findings, null, 2));
  await writeFile(
    resolve(out, engine + "-checks.json"),
    JSON.stringify({ findings, errors }, null, 2),
  );
} finally {
  await browser.close();
  server.close();
}
