// Emith's tip card on a stand-in page with the real cookie banner and site footer: no account or
// database is contacted (the sign-in is a stand-in). Checks, at phone, iPad and laptop sizes, in
// Arabic and English:
//  - signed in with no cookie choice yet: the banner shows and the tip card does not, and answering
//    the banner does not bring the card on that visit;
//  - the next visit (a new tab): the card shows in the banner's corner, inside the screen, not
//    modal, without taking focus, every button at least 44px, in the page's direction;
//  - a reload keeps the same tip; «Next tip» changes it; the × hides it, also after a reload, and
//    the next visit brings it back with another tip;
//  - signed out, or on the checkout, there is no card; «Cookie settings» hides it while open;
//  - no sideways scroll and no page errors.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/emith-tips");
await mkdir(out, { recursive: true });

const STUBS = {
  "react-i18next": `export const useTranslation=()=>({t:(k)=>k,i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';
export const Link=({to,search,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>e.preventDefault(),...r},children);
export const useRouterState=({select})=>select({location:{pathname:window.__path||'/'}});`,
  "@/hooks/useAuth": `export const useAuth=()=>({user:window.__signedIn?{id:'00000000-0000-0000-0000-000000000001'}:null,loading:false});`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {SiteFooterView} from './src/components/SiteFooterView';
import {CookieConsentGate} from './src/components/cookies/CookieConsentGate';
import {EmithTipsGate} from './src/components/tips/EmithTipsGate';
import {footerColumns} from './src/lib/footer-links';
window.__tourOpened=0;
window.addEventListener('uz:open-tour',()=>{window.__tourOpened++;});
function Page(){
  const ar=window.__lang==='ar';
  return <>
    <main dir={ar?'rtl':'ltr'} style={{padding:'72px 24px 96px',maxWidth:960,margin:'0 auto',fontFamily:'var(--font-grotesk)'}}>
      <h1 style={{fontSize:44,lineHeight:1.05,fontWeight:700,letterSpacing:'-0.035em',margin:0}}>{ar?'أهلا من جديد':'Welcome back'}</h1>
      <p style={{fontSize:18,lineHeight:1.6,color:'#6a697c',maxWidth:560}}>{ar?'كمّل من وين ما وقفت: درسك، بطاقاتك، وكتابك.':'Pick up where you stopped: your lesson, your cards and your book.'}</p>
      <div style={{height:'60vh'}}/>
    </main>
    <SiteFooterView ar={ar} columns={footerColumns(ar,true)} supportEmail="support@uzywa.com" year={2026}/>
    <CookieConsentGate/>
    <EmithTipsGate/>
  </>;
}
createRoot(document.getElementById('app')).render(<Page/>);
`;
const stubNames = Object.keys(STUBS).map((n) => n.replace(/[/@.-]/g, "\\$&"));
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  // The site's files use the automatic JSX runtime (tsconfig «react-jsx»).
  jsx: "automatic",
  outdir: resolve(out, "bundle"),
  loader: { ".webp": "file", ".jpg": "file", ".png": "file", ".svg": "file", ".woff2": "file" },
  assetNames: "assets/[name]-[hash]",
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        b.onResolve({ filter: new RegExp(`^(${stubNames.join("|")})$`) }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: STUBS[args.path],
          loader: "tsx",
          resolveDir: root,
        }));
        // The site's «@/» paths, resolved here so the stand-ins above win over the real files.
        b.onResolve({ filter: /^@\// }, (args) =>
          b.resolve("./" + args.path.slice(2), {
            kind: args.kind,
            resolveDir: resolve(root, "src"),
          }),
        );
      },
    },
  ],
});
const bundledCss = result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const directory of ["src/components", "src/components/cookies", "src/components/tips"]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css =
  compiler.build([...tokens]) + bundledCss + `body{margin:0;background:#fff;color:#121117}`;
const types = {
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
    res.setHeader("Content-Type", types[extname(asset.path)] ?? "application/octet-stream");
    return res.end(asset.contents);
  }
  for (const base of [resolve(root, "src"), resolve(root, "public")]) {
    const file = normalize(resolve(base, "." + decodeURIComponent(url.pathname)));
    if (url.pathname !== "/" && file.startsWith(base) && existsSync(file)) {
      res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
      return res.end(await readFile(file));
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  const path = url.searchParams.get("path") || "/";
  const signedIn = url.searchParams.get("out") !== "1";
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__path=${JSON.stringify(path)};window.__signedIn=${signedIn};</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

const shot = async (page, name, opts = {}) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), ...opts });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 70, ...opts });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "small-phone", width: 360, height: 640, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];
const CARD = "aside.uz-tip";
/** Past the card's 1.2s arrival. */
const SETTLE = 1900;

try {
  for (const size of SIZES) {
    for (const lang of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch && size.width < 600 && engine === "chromium",
      });
      const errors = [];
      const open = async (query = "") => {
        const p = await context.newPage();
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
        await p.goto(`${origin}/?lang=${lang}${query}`);
        await p.waitForTimeout(SETTLE);
        return p;
      };
      const tag = `${size.name}-${lang}`;

      // Signed in, no cookie choice yet: the banner, no card, and none after answering it.
      const first = await open();
      await first
        .locator("dialog.uz-cookies")
        .waitFor({ state: "visible", timeout: 8000 })
        .catch(async (e) => {
          const body = await first.evaluate(() => document.body.innerHTML.slice(0, 600));
          throw new Error(
            `${tag}: no cookie banner. Errors: ${errors.join(" | ")}. Body: ${body}`,
            {
              cause: e,
            },
          );
        });
      assert.equal(await first.locator(CARD).count(), 0, `${tag}: no card beside the banner`);
      await first
        .locator("dialog.uz-cookies")
        .getByRole("button", { name: lang === "ar" ? "قبول" : "Accept" })
        .click();
      await first.waitForTimeout(SETTLE);
      assert.equal(await first.locator(CARD).count(), 0, `${tag}: not on the visit that answered`);
      await first.close();

      // The next visit: the card.
      const page = await open();
      const card = page.locator(CARD);
      await card.waitFor({ state: "visible" });
      await page.waitForTimeout(500);
      assert.equal(await page.locator("dialog.uz-cookies").count(), 0, `${tag}: no banner now`);
      const facts = await page.evaluate((sel) => {
        const c = document.querySelector(sel);
        const r = c.getBoundingClientRect();
        const targets = [...c.querySelectorAll("a, button")].map((b) => {
          const x = b.getBoundingClientRect();
          return {
            name: b.textContent || b.getAttribute("aria-label"),
            h: Math.round(x.height),
            w: Math.round(x.width),
          };
        });
        const text = c.querySelector(".uz-tip-text").getBoundingClientRect();
        const close = c.querySelector(".uz-tip-close").getBoundingClientRect();
        // Emith's glasses (the pose's --fx/--fy point of the picture) should sit in the circle's
        // middle band, so her whole head shows.
        const disc = c.querySelector(".uz-tip-portal").getBoundingClientRect();
        const pic = c.querySelector(".uz-tip-portal img");
        const pr = pic.getBoundingClientRect();
        const fx = parseFloat(pic.style.getPropertyValue("--fx"));
        const fy = parseFloat(pic.style.getPropertyValue("--fy"));
        const face = {
          x: (pr.left + fx * pr.width - disc.left) / disc.width,
          y: (pr.top + fy * pr.height - disc.top) / disc.height,
          loaded: pic.complete && pic.naturalWidth > 0,
        };
        return {
          face,
          rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
          focusInside: c.contains(document.activeElement),
          targets,
          overlap: !(
            text.right <= close.left ||
            text.left >= close.right ||
            text.bottom <= close.top ||
            text.top >= close.bottom
          ),
          sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
          dir: c.getAttribute("dir"),
          tip: c.dataset.tip,
          bg: getComputedStyle(c).backgroundColor,
        };
      }, CARD);
      assert.equal(facts.focusInside, false, `${tag}: the card does not take focus`);
      assert.ok(facts.rect.top >= 0 && facts.rect.bottom <= size.height + 0.5, `${tag}: inside`);
      assert.ok(facts.rect.left >= -0.5 && facts.rect.right <= size.width + 0.5, `${tag}: inside`);
      for (const t of facts.targets)
        assert.ok(t.h >= 44 && t.w >= 44, `${tag}: ${t.name} ${t.w}x${t.h}`);
      assert.equal(facts.overlap, false, `${tag}: the × keeps clear of the words`);
      assert.ok(
        Math.abs(facts.face.x - 0.5) < 0.04 && Math.abs(facts.face.y - 0.64) < 0.04,
        `${tag}: Emith's face sits in the circle (${JSON.stringify(facts.face)})`,
      );
      assert.equal(facts.sideways, false, `${tag}: no sideways scroll`);
      assert.equal(facts.dir, lang === "ar" ? "rtl" : "ltr", `${tag}: direction`);
      assert.equal(facts.bg, "rgb(12, 12, 16)", `${tag}: the books page's black`);
      if (lang === "en") {
        assert.ok(facts.rect.left < size.width / 2, `${tag}: bottom left in English`);
      } else {
        assert.ok(facts.rect.right > size.width / 2, `${tag}: bottom right in Arabic`);
      }
      await shot(page, `${tag}-tip`);

      // A reload keeps the same tip; «Next tip» changes it.
      await page.reload();
      await card.waitFor({ state: "visible" });
      assert.equal(await card.getAttribute("data-tip"), facts.tip, `${tag}: same tip on reload`);
      await card.getByRole("button", { name: lang === "ar" ? "نصيحة ثانية" : "Next tip" }).click();
      await page.waitForTimeout(500);
      const next = await card.getAttribute("data-tip");
      assert.notEqual(next, facts.tip, `${tag}: next tip`);
      if (size.name === "laptop" || size.name === "phone") await shot(page, `${tag}-next`);

      // «Cookie settings» hides it while the banner is open.
      const settings = page.getByRole("button", {
        name: lang === "ar" ? "إعدادات الكوكيز" : "Cookie settings",
      });
      await settings.scrollIntoViewIfNeeded();
      await settings.click();
      await page.locator("dialog.uz-cookies").waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      assert.equal(await page.locator(CARD).count(), 0, `${tag}: hidden under cookie settings`);
      await page
        .locator("dialog.uz-cookies")
        .getByRole("button", { name: lang === "ar" ? "رفض" : "Decline" })
        .click();
      await card.waitFor({ state: "visible", timeout: 4000 });

      // The ×: gone, also after a reload.
      await card
        .getByRole("button", { name: lang === "ar" ? "سكّر النصيحة" : "Close the tip" })
        .click();
      await card.waitFor({ state: "detached" });
      await page.reload();
      await page.waitForTimeout(SETTLE);
      assert.equal(await page.locator(CARD).count(), 0, `${tag}: closed for the visit`);
      await page.close();

      // Opening the site again brings it back, with another tip.
      const again = await open();
      await again.locator(CARD).waitFor({ state: "visible" });
      const third = await again.locator(CARD).getAttribute("data-tip");
      assert.ok(third !== next && third !== facts.tip, `${tag}: a new tip on the new visit`);
      await again.close();

      // Signed out, or on the checkout: no card.
      const out = await open("&out=1");
      assert.equal(await out.locator(CARD).count(), 0, `${tag}: none when signed out`);
      await out.close();
      const checkout = await open("&path=/checkout");
      assert.equal(await checkout.locator(CARD).count(), 0, `${tag}: none on the checkout`);
      await checkout.close();

      assert.deepEqual(errors, [], `${tag}: no page errors`);
      await context.close();
    }
  }

  // Keyboard: Tab reaches the card's buttons, and Enter on the × closes it.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    localStorage.setItem(
      "uz-cookie-consent-v1",
      JSON.stringify({ choice: "accepted", at: "2026-12-01" }),
    );
  });
  const page = await context.newPage();
  await page.goto(`${origin}/?lang=en`);
  await page.locator(CARD).waitFor({ state: "visible" });
  let reached = false;
  for (let i = 0; i < 80 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await page.evaluate(
      () => document.activeElement?.getAttribute("aria-label") === "Close the tip",
    );
  }
  assert.ok(reached, "Tab reaches the ×");
  await shot(page, "laptop-en-focus");
  await page.keyboard.press("Enter");
  await page.locator(CARD).waitFor({ state: "detached" });
  await context.close();

  console.log(`Emith's tip card checked in ${engine}; screenshots in output/emith-tips.`);
} finally {
  await browser.close();
  server.close();
}
