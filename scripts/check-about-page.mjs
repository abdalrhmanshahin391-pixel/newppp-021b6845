// The About page (/about), offline: the real page and footer with the site's own stylesheet, fonts and
// pictures. The site's header is a stand-in; nothing reaches the network. Checks from 320 to 1440 that
// - nothing spills sideways, every picture loads and every link has room for a finger;
// - Emith is whole in her frame, moves, stops off the screen, and is still with reduced motion;
// - AquaQBank opens at the owner's address, and the universities are not shown as partners.
// Saves pictures to output/about-page. PRINT_PREVIEW=1 prints JPEG copies into the log.
// Run: PLAYWRIGHT_MODULE=… [BROWSER=webkit] [PRINT_PREVIEW=1] node scripts/check-about-page.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, normalize, resolve } from "node:path";

const root = process.cwd(),
  out = resolve(root, "output/about-page");
await mkdir(out, { recursive: true });

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createMemoryHistory,createRootRoute,createRouter,Outlet,RouterProvider} from '@tanstack/react-router';
import {Route as About} from './src/routes/about';
import {SiteFooterView} from './src/components/SiteFooterView';
import {footerColumns} from './src/lib/footer-links';
import {SUPPORT_EMAIL} from './src/lib/support-contact';
const rootRoute=createRootRoute({component:()=><div className="rita-app" style={{display:'contents'}}><Outlet/><SiteFooterView ar={false} tone="light" columns={footerColumns(false,true)} supportEmail={SUPPORT_EMAIL} year={2026}/></div>});
const router=createRouter({routeTree:rootRoute.addChildren([About.update({id:'/about',path:'/about',getParentRoute:()=>rootRoute})]),history:createMemoryHistory({initialEntries:['/about']})});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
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
  plugins: [
    {
      name: "header-stand-in",
      setup(b) {
        b.onResolve({ filter: /[\\/]ProHeader$/ }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          loader: "tsx",
          resolveDir: root,
          contents: `import React from 'react';import {UzyraWordmark} from '@/components/brand/UzyraWordmark';export function ProHeader(){return <header className="rh-bar sticky z-50"><div className="rh-bar-inner uz-header-shell"><UzyraWordmark size={16}/></div></header>}`,
        }));
      },
    },
  ],
});
const files = new Map(
  bundle.outputFiles.map((file) => ["/js/" + file.path.split(/[\\/]/).pop(), file.text]),
);
const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const candidates = new Set(["sticky", "z-50"]);
for (const file of [
  "src/components/SiteFooterView.tsx",
  "src/components/brand/UzyraWordmark.tsx",
  "src/components/brand/UzyraMark.tsx",
])
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css = compiler.build([...candidates]) + (files.get("/js/client.css") ?? "");

const types = { ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const send = (type, body) => {
    res.setHeader("Content-Type", type);
    res.end(body);
  };
  if (pathname === "/client.css") return send("text/css", css);
  if (files.has(pathname)) return send("text/javascript", files.get(pathname));
  const font = /^\/assets\/fonts\/([\w.-]+\.woff2)$/.exec(pathname);
  const base = resolve(root, font ? "src/assets/fonts" : "public");
  const file = normalize(resolve(base, "." + (font ? "/" + font[1] : pathname)));
  if (pathname !== "/" && file.startsWith(base + "/") && existsSync(file))
    return send(types[extname(file)] ?? "application/octet-stream", await readFile(file));
  if (pathname !== "/") {
    res.statusCode = 404;
    return res.end();
  }
  send(
    "text/html; charset=utf-8",
    '<!doctype html><html lang="en" class="rita-app"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script type="module" src="/js/client.js"></script></body></html>',
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const FILM = ".uz-ab-emith";
const picture = (page) =>
  page.evaluate(
    (film) => [...document.querySelectorAll(`${film} path`)].map((p) => p.getAttribute("d")).join(),
    FILM,
  );
const open = async (width, height, options = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, ...options });
  const page = await context.newPage();
  const wrong = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("response", (r) => r.status() >= 400 && wrong.push(`${r.status()} ${r.url()}`));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) wrong.push(r.url());
  });
  await page.goto(origin + "/");
  // On the smallest phone her drawing starts under the fold, and she waits until she is on screen.
  await page.locator(FILM).evaluate((svg) => svg.scrollIntoView({ block: "center" }));
  await page.locator(`${FILM}[data-film="on"] path`).first().waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  return {
    page,
    close: async () => {
      assert.deepEqual(wrong, [], `${engine} ${width}: errors or outside requests`);
      await context.close();
    },
  };
};
const keep = async (page, name, options = {}) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), ...options });
  if (!process.env.PRINT_PREVIEW) return;
  const jpg = await page.screenshot({ type: "jpeg", quality: 70, ...options });
  console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
};

const SIZES = [
  ["phone-small", 320, 640],
  ["phone", 390, 844],
  ["upright", 834, 1194],
  ["ipad", 1194, 834],
  ["laptop", 1440, 900],
];
try {
  await Promise.all([
    ...SIZES.map(async ([name, width, height]) => {
      const { page, close } = await open(width, height, {
        deviceScaleFactor: width < 500 ? 2 : 1,
      });
      // Every picture on the page, also the ones that wait for the scroll.
      const pictures = await page.evaluate(async () => {
        const all = [...document.querySelectorAll(".uz-ab img")];
        for (const img of all) img.loading = "eager";
        await Promise.all(all.map((img) => img.decode().catch(() => undefined)));
        return all.filter((img) => !img.naturalWidth).map((img) => img.src);
      });
      assert.deepEqual(pictures, [], `${name}: pictures that did not load`);
      const look = await page.evaluate((film) => {
        const svg = document.querySelector(film),
          frame = document.querySelector(".uz-ab-paper").getBoundingClientRect(),
          box = svg.getBoundingClientRect();
        return {
          sideways: document.documentElement.scrollWidth > innerWidth + 1,
          whole:
            box.left >= frame.left - 1 &&
            box.right <= frame.right + 1 &&
            box.bottom <= frame.bottom + 1,
          h1: document.querySelectorAll("h1").length,
          figures: new Set(
            [...document.querySelectorAll(".uz-ab-figures div")].map((el) =>
              Math.round(el.getBoundingClientRect().top),
            ),
          ).size,
          low: [...document.querySelectorAll(".uz-ab main a")]
            .filter((a) => a.getBoundingClientRect().height < 43.5)
            .map((a) => a.textContent),
          wide: [...document.querySelectorAll(".uz-ab main :is(h1,h2,h3,p,a,dd)")]
            .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
            .map((el) => el.textContent),
          squashed: [...document.querySelectorAll(".uz-ab main img")]
            .filter((i) => {
              if (getComputedStyle(i).objectFit === "cover") return false;
              const r = i.getBoundingClientRect();
              return (
                r.width &&
                Math.abs(r.width / r.height / (i.naturalWidth / i.naturalHeight) - 1) > 0.02
              );
            })
            .map((i) => i.src),
        };
      }, FILM);
      assert.equal(look.sideways, false, `${name}: sideways scroll`);
      assert.ok(look.whole, `${name}: Emith's drawing is cut`);
      assert.equal(look.h1, 1, `${name}: one h1`);
      if (width > 1100) assert.equal(look.figures, 1, `${name}: AquaQBank's figures in one line`);
      assert.deepEqual(look.low, [], `${name}: links under 44px high`);
      assert.deepEqual(look.wide, [], `${name}: words past the edge`);
      assert.deepEqual(look.squashed, [], `${name}: pictures out of shape`);
      await page.waitForTimeout(2300);
      const before = await picture(page);
      // A busy browser may go a while without drawing a frame, so wait for the next picture itself.
      const moves = await page
        .waitForFunction(
          ([film, was]) =>
            [...document.querySelectorAll(`${film} path`)]
              .map((p) => p.getAttribute("d"))
              .join() !== was,
          [FILM, before],
          { timeout: 8000 },
        )
        .then(
          () => true,
          () => false,
        );
      assert.ok(moves, `${name}: she moves`);
      await page.waitForTimeout(5500); // she is stitching
      await page.evaluate(() => scrollTo(0, 0));
      await keep(page, `${name}-top`);
      await keep(page, `${name}-page`, { fullPage: true, scale: "css" });
      await close();
    }),
    // She stops once she is off the screen, and the links lead where they should.
    (async () => {
      const { page, close } = await open(1194, 834);
      await page.waitForTimeout(500);
      await page.evaluate(() => scrollTo(0, 2600));
      // A busy browser may take a while to say she is off the screen, and draws nothing meanwhile:
      // wait until it has said so and has drawn two more frames. From then on she must not move.
      const frames = () =>
        page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
      await page.evaluate(
        (film) =>
          new Promise((done) => {
            const watch = new IntersectionObserver((entries) => {
              if (entries.at(-1).isIntersecting) return;
              watch.disconnect();
              done();
            });
            watch.observe(document.querySelector(film));
          }),
        FILM,
      );
      await frames();
      const rest = await picture(page);
      await page.waitForTimeout(800);
      await frames();
      assert.ok((await page.evaluate(() => scrollY)) > 2000, "the page stayed scrolled");
      assert.equal(await picture(page), rest, "still off the screen");
      const aqua = page.getByRole("link", { name: "Visit AquaQBank" });
      assert.equal(await aqua.getAttribute("href"), "https://www.aquaqbank.com");
      assert.equal(await aqua.getAttribute("target"), "_blank");
      assert.match(
        await page.locator(".uz-ab-unis").innerText(),
        /neither university\s+runs or endorses it/,
      );
      assert.equal(await page.locator('.uz-footer a[href="/about"]').count(), 1);
      await close();
    })(),
    // Reduced motion: one still picture, mask down and smiling.
    (async () => {
      const { page, close } = await open(1194, 834, { reducedMotion: "reduce" });
      const rest = await picture(page);
      assert.ok(rest.length > 1000, "she is drawn");
      await page.waitForTimeout(700);
      assert.equal(await picture(page), rest, "still with reduced motion");
      await keep(page, "still");
      await close();
    })(),
  ]);
  console.log(`${engine}: about page ok`);
} finally {
  await browser.close();
  server.close();
}
