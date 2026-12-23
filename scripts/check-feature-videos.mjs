// The owner's three screen recordings on the home page (`FeatureVideos`), on a plain page with no
// account or database, at phone, iPad (both ways) and laptop sizes, in Arabic and English:
// - three separate sections, each with its own heading, text, steps and link;
// - each recording plays by itself (muted, looping, inline) with no controls, and waits off screen;
// - nothing spills sideways; laptop: copy beside the recording, the second section mirrored;
//   smaller screens: copy above the recording.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir, stat } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/feature-videos");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',...r},children);`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {FeatureVideos} from './src/components/home/procreate/FeatureVideos';
function Page(){return <><div id="top" style={{height:'150vh',background:'#000'}}/><FeatureVideos/><div style={{height:'150vh',background:'#000'}}/></>}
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
const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const css = compiler.build([]) + bundledCss + `body{margin:0;background:#000}`;

const TYPES = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".png": "image/png",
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
  if (asset) return res.end(asset.contents);
  // The recordings come from public/, as on the site, with byte ranges as a real server gives.
  const file = normalize(resolve(root, "public", "." + decodeURIComponent(url.pathname)));
  if (
    url.pathname.startsWith("/home/") &&
    file.startsWith(resolve(root, "public")) &&
    existsSync(file)
  ) {
    const { size } = await stat(file);
    res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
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

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
const errors = [];
const SECTIONS = 3;

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "phone-small", width: 360, height: 640, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];

const videoState = (page, n) =>
  page
    .locator(".uz-fv-video")
    .nth(n)
    .evaluate((v) => ({
      paused: v.paused,
      time: v.currentTime,
      muted: v.muted,
      loop: v.loop,
      inline: v.playsInline,
      controls: v.controls || v.hasAttribute("controls"),
      error: v.error?.code ?? null,
      src: v.currentSrc.split("/").pop(),
      width: v.videoWidth,
    }));

for (const size of SIZES) {
  for (const lang of ["en", "ar"]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: engine !== "firefox" && size.touch && size.width < 800,
      locale: lang === "ar" ? "ar-JO" : "en-GB",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${size.name} ${lang}: ${e.message}`));
    await page.goto(`${origin}/?lang=${lang}`);
    await page.waitForSelector(".uz-fv-video");
    const tag = `${size.name}-${lang}`;

    // Three sections, each with its own heading, steps and link.
    assert.equal(await page.locator("section.uz-fv").count(), SECTIONS, `${tag}: three sections`);
    for (let n = 0; n < SECTIONS; n++) {
      const section = page.locator("section.uz-fv").nth(n);
      assert.equal(await section.locator("h2").count(), 1);
      assert.equal(await section.locator(".uz-fv-steps li").count(), 3);
      assert.equal(
        await section.locator("a.uz-fv-cta").getAttribute("href"),
        "/rita-conversations",
      );
      assert.equal(await section.locator("video").count(), 1);
      assert.equal(await section.getAttribute("dir"), lang === "ar" ? "rtl" : "ltr");
    }

    // Off screen nothing loads or plays.
    for (let n = 0; n < SECTIONS; n++) {
      const s = await videoState(page, n);
      assert.equal(s.paused, true, `${tag}: video ${n} waits off screen`);
    }

    for (let n = 0; n < SECTIONS; n++) {
      const section = page.locator("section.uz-fv").nth(n);
      await section.locator(".uz-fv-video").evaluate((el) => {
        const box = el.getBoundingClientRect();
        scrollBy(0, box.top - Math.max(0, (innerHeight - box.height) / 2));
      });
      // It plays by itself: muted, looping, inline, no controls, and time moves on.
      await page.waitForFunction(
        (i) => {
          const v = document.querySelectorAll(".uz-fv-video")[i];
          return v && !v.paused && v.currentTime > 0.6;
        },
        n,
        { timeout: 15000 },
      );
      const s = await videoState(page, n);
      assert.equal(s.error, null, `${tag}: video ${n} loads (${s.src})`);
      assert.ok(s.muted && s.loop && s.inline, `${tag}: video ${n} muted, looping, inline`);
      assert.equal(s.controls, false, `${tag}: video ${n} has no controls`);
      const small = size.width <= 767;
      assert.match(s.src, small ? /-960\./ : /-1600\./, `${tag}: video ${n} size (${s.src})`);

      // Layout.
      const copy = await section.locator(".uz-fv-copy").boundingBox();
      const media = await section.locator(".uz-fv-media").boundingBox();
      if (size.width >= 1024) {
        const copyFirst = lang === "ar" ? copy.x > media.x : copy.x < media.x;
        // The second section is mirrored.
        assert.equal(copyFirst, n % 2 === 0, `${tag}: section ${n} side`);
        assert.ok(
          Math.abs(copy.y + copy.height / 2 - (media.y + media.height / 2)) < media.height,
          "beside",
        );
      } else {
        assert.ok(
          copy.y + copy.height <= media.y + 1,
          `${tag}: section ${n} copy above the recording`,
        );
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      assert.equal(overflow, false, `${tag}: page scrolls sideways`);
      await page.waitForTimeout(1600);
      await section.screenshot({ path: resolve(out, `${engine}-${tag}-${n + 1}.png`) });
      if (process.env.PRINT_PREVIEW && engine === "chromium" && size.name !== "phone-small") {
        const jpg = await section.screenshot({ type: "jpeg", quality: 45, scale: "css" });
        console.log(`PREVIEW ${tag}-${n + 1} ${jpg.toString("base64")}`);
      }
    }

    // Scrolled away again, they all wait.
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(500);
    for (let n = 0; n < SECTIONS; n++) {
      assert.equal(
        (await videoState(page, n)).paused,
        true,
        `${tag}: video ${n} pauses off screen`,
      );
    }

    await context.close();
    console.log(`ok ${tag}`);
  }
}

await browser.close();
server.close();
assert.deepEqual(errors, [], errors.join("\n"));
console.log(`feature videos: all sizes pass in ${engine}`);
