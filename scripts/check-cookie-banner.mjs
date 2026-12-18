// The cookie banner on a stand-in page with the real site footer: no account or database is
// contacted. Checks, at phone, iPad (both ways) and laptop sizes, in Arabic and English:
//  - a first visit shows the banner as an open, non-modal dialog inside the screen, without
//    taking focus, with Accept and Decline the same size and at least 44px tall;
//  - nothing optional starts before Accept; Decline saves «declined» and starts nothing;
//  - a signed-out visitor sees it again on every visit (a reload is a new visit), without the
//    stored choice counting ahead of a new one; a signed-in member with a stored choice does not;
//  - «Cookie settings» in the footer opens it again with the current choice, and Accept then
//    starts the optional part once;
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
const out = resolve(root, "output/cookie-banner");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/hooks/useAuth": `export const useAuth=()=>({user:window.__signedIn?{id:'u1'}:null,loading:false});`,
  "react-i18next": `export const useTranslation=()=>({t:(k)=>k,i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';
export const Link=({to,search,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>e.preventDefault(),...r},children);
export const useRouterState=({select})=>select({location:{pathname:window.__path||'/'}});`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {SiteFooterView} from './src/components/SiteFooterView';
import {CookieConsentGate} from './src/components/cookies/CookieConsentGate';
import {footerColumns} from './src/lib/footer-links';
import {whenOptionalAllowed} from './src/lib/cookie-consent';
window.__optionalStarted=0;
whenOptionalAllowed(()=>{window.__optionalStarted++;});
function Page(){
  const ar=window.__lang==='ar';
  return <>
    <main dir={ar?'rtl':'ltr'} style={{padding:'72px 24px 96px',maxWidth:960,margin:'0 auto',fontFamily:'var(--font-grotesk)'}}>
      <h1 style={{fontSize:44,lineHeight:1.05,fontWeight:700,letterSpacing:'-0.035em',margin:0}}>{ar?'احكِ لغة جديدة بصوتك':'Speak a new language out loud'}</h1>
      <p style={{fontSize:18,lineHeight:1.6,color:'#6a697c',maxWidth:560}}>{ar?'دروس قصيرة، ومحادثة مع يوزيوا، ومكتبة بمستواك، وكل كلمة بتصير بطاقة.':'Short lessons, conversation with Uzywa, a library at your level, and every word kept as a flashcard.'}</p>
      <div style={{height:'60vh'}}/>
    </main>
    <SiteFooterView ar={ar} columns={footerColumns(ar,true)} supportEmail="support@uzywa.com" year={2026}/>
    <CookieConsentGate/>
  </>;
}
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
for (const directory of ["src/components", "src/components/cookies", "src/components/brand"]) {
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
  // The site's own fonts (styles.css points at ./assets/fonts) and files from public/.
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
  const signedIn = url.searchParams.get("signedIn") === "1";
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
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];
const KEY = "uz-cookie-consent-v1";

try {
  for (const size of SIZES) {
    for (const lang of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch && size.width < 600 && engine === "chromium",
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const tag = `${size.name}-${lang}`;
      await page.goto(`${origin}/?lang=${lang}`);
      const banner = page.locator("dialog.uz-cookies");
      await banner.waitFor({ state: "visible" });
      await page.waitForTimeout(400);

      // Open, non-modal, inside the screen, focus left alone.
      const facts = await page.evaluate(() => {
        const d = document.querySelector("dialog.uz-cookies");
        const r = d.getBoundingClientRect();
        const buttons = [...d.querySelectorAll("button")].map((b) => {
          const x = b.getBoundingClientRect();
          return { w: Math.round(x.width), h: Math.round(x.height) };
        });
        return {
          open: d.open,
          modal: d.matches(":modal"),
          rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
          focusInside: d.contains(document.activeElement),
          buttons,
          sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
          started: window.__optionalStarted,
          stored: localStorage.getItem("uz-cookie-consent-v1"),
          dir: d.getAttribute("dir"),
        };
      });
      assert.equal(facts.open, true, `${tag}: banner open`);
      assert.equal(facts.modal, false, `${tag}: banner is not modal`);
      assert.equal(facts.focusInside, false, `${tag}: banner does not take focus`);
      assert.ok(facts.rect.top >= 0 && facts.rect.bottom <= size.height + 0.5, `${tag}: inside`);
      assert.ok(facts.rect.left >= -0.5 && facts.rect.right <= size.width + 0.5, `${tag}: inside`);
      assert.equal(facts.buttons.length, 2, `${tag}: two buttons`);
      for (const b of facts.buttons) assert.ok(b.h >= 44, `${tag}: button ${b.h}px tall`);
      assert.ok(Math.abs(facts.buttons[0].w - facts.buttons[1].w) <= 1, `${tag}: equal buttons`);
      assert.equal(facts.sideways, false, `${tag}: no sideways scroll`);
      assert.equal(facts.started, 0, `${tag}: nothing optional before a choice`);
      assert.equal(facts.stored, null, `${tag}: nothing stored before a choice`);
      assert.equal(facts.dir, lang === "ar" ? "rtl" : "ltr", `${tag}: direction`);
      await shot(page, `${tag}-banner`);

      // Decline: stored, nothing starts, banner gone.
      await banner.getByRole("button", { name: lang === "ar" ? "رفض" : "Decline" }).click();
      await banner.waitFor({ state: "detached" });
      const declined = await page.evaluate(
        (k) => ({
          stored: JSON.parse(localStorage.getItem(k) || "{}").choice,
          started: window.__optionalStarted,
        }),
        KEY,
      );
      assert.equal(declined.stored, "declined", `${tag}: Decline is saved`);
      assert.equal(declined.started, 0, `${tag}: Decline starts nothing`);

      // Signed out, the next visit asks again, as on the first visit (no «your choice now» line),
      // and the earlier Decline still keeps anything optional from starting.
      await page.reload();
      await banner.waitFor({ state: "visible" });
      const again = await page.evaluate(() => ({
        now: document.querySelectorAll(".uz-cookies-now").length,
        started: window.__optionalStarted,
      }));
      assert.equal(again.now, 0, `${tag}: asked again like the first time`);
      assert.equal(again.started, 0, `${tag}: still nothing optional`);
      await banner.getByRole("button", { name: lang === "ar" ? "رفض" : "Decline" }).click();
      await banner.waitFor({ state: "detached" });

      // A signed-in member with a stored choice is not asked again.
      await page.goto(`${origin}/?lang=${lang}&signedIn=1`);
      await page.waitForTimeout(800);
      assert.equal(await page.locator("dialog.uz-cookies").count(), 0, `${tag}: member not asked`);

      // «Cookie settings» in the footer opens it again, with the choice now.
      const settings = page.getByRole("button", {
        name: lang === "ar" ? "إعدادات الكوكيز" : "Cookie settings",
      });
      await settings.scrollIntoViewIfNeeded();
      await settings.click();
      await banner.waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      assert.match(
        await banner.locator(".uz-cookies-now").innerText(),
        lang === "ar" ? /رفض/ : /declined/,
        `${tag}: current choice shown`,
      );
      if (size.name === "phone" || size.name === "laptop") await shot(page, `${tag}-reopened`);
      await banner.getByRole("button", { name: lang === "ar" ? "قبول" : "Accept" }).click();
      await banner.waitFor({ state: "detached" });
      const accepted = await page.evaluate(
        (k) => ({
          stored: JSON.parse(localStorage.getItem(k) || "{}").choice,
          started: window.__optionalStarted,
        }),
        KEY,
      );
      assert.equal(accepted.stored, "accepted", `${tag}: Accept is saved`);
      assert.equal(accepted.started, 1, `${tag}: Accept starts the optional part once`);

      // The checkout never shows it to a first-time visitor.
      await page.evaluate((k) => localStorage.removeItem(k), KEY);
      await page.goto(`${origin}/?lang=${lang}&path=/checkout`);
      await page.waitForTimeout(800);
      assert.equal(await page.locator("dialog.uz-cookies").count(), 0, `${tag}: not on checkout`);

      assert.deepEqual(errors, [], `${tag}: no page errors`);
      await context.close();
    }
  }

  // Keyboard: Tab reaches both buttons, and Enter chooses.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto(`${origin}/?lang=en`);
  await page.locator("dialog.uz-cookies").waitFor({ state: "visible" });
  let reached = false;
  for (let i = 0; i < 60 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await page.evaluate(
      () =>
        document.activeElement?.textContent === "Accept" &&
        !!document.activeElement.closest(".uz-cookies"),
    );
  }
  assert.ok(reached, "Tab reaches Accept");
  await shot(page, "laptop-en-focus");
  await page.keyboard.press("Enter");
  await page.locator("dialog.uz-cookies").waitFor({ state: "detached" });
  await context.close();

  console.log(`Cookie banner checked in ${engine}; screenshots in output/cookie-banner.`);
} finally {
  await browser.close();
  server.close();
}
