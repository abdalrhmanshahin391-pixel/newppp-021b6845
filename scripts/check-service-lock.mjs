// Services for subscribers only, on a stand-in page with the real lock (ServiceGate, the dialog and
// the locked page). No account or database is contacted: the sign-in and the access answer are
// stand-ins. Checks, at phone and laptop sizes, in Arabic and English:
//  - an account without a subscription sees the learning page and its links; a tap on a link to a
//    service (a call, a lesson, flashcards, a book, Wordcraft) opens the "for subscribers" note and
//    stays on the page; a link to a page that only shows things (the library) still opens;
//  - a service opened by code (a lesson's Start button) opens the note too and does not start;
//  - a service page opened by its address shows the locked page, never the service;
//  - a subscriber opens everything with no note; while the answer loads, a service page shows
//    neither the service nor the note;
//  - a call that ends because the free minutes (given once) are used up says so and offers the plans;
//  - the note closes with Esc, "Not now" and a tap outside; no sideways scroll, no page errors.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/service-lock");
await mkdir(out, { recursive: true });

const STUBS = {
  "@tanstack/react-router": `import {createElement} from 'react';
export const Link=({to,search,children,onClick,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>{onClick&&onClick(e);if(e.defaultPrevented)return;e.preventDefault();window.__went=(window.__went||[]).concat(to);},...r},children);
export const useRouterState=({select})=>select({location:{pathname:window.__path||'/'}});
export const useRouter=()=>({history:{back(){window.__went=(window.__went||[]).concat('back');}},navigate:({to})=>{window.__went=(window.__went||[]).concat(to);}});`,
  "@/hooks/useServiceAccess": `export function useServiceAccess(){const a=window.__access;
if(a==='loading')return {loading:true,locked:false,data:null};
if(a==='open')return {loading:false,locked:false,data:{access:true,admin:false,paid:true}};
return {loading:false,locked:true,data:{access:false,admin:false,paid:false}};}`,
  // One book is bought: "b0000000-…-1" opens without a subscription, every other book does not.
  "@/hooks/useBookStore": `export function useBoughtBooks(on){return {loading:false,has:(id)=>on&&id==='b0000000-0000-4000-8000-000000000001'};}`,
  "@/components/SiteHeader": `export function SiteHeader(){return <header style={{height:56,borderBottom:'1px solid #e6e5ee',display:'flex',alignItems:'center',padding:'0 20px',fontWeight:800}}>Uzywa</header>;}`,
  "@/hooks/useVoiceTime": `export const useVoiceTime=()=>({data:{unlimited:false,limitSeconds:600,remainingSeconds:0,period:window.__access==='daily'?'2026-12-28':'lifetime',resetsAt:null}});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {Link} from '@tanstack/react-router';
import {ServiceGate,ServiceUpgradeDialog,useServiceOpen} from './src/components/plan/ServiceLock';
import {VoiceTimeOver} from './src/components/rita/VoiceTimeOver';
const CARDS=[
  ['/rita-live','Free conversation','المحادثة الحرة'],
  ['/rita-study','Path lesson','درس المسار'],
  ['/study','Flashcards','الفلاش كاردز'],
  ['/books/b1/read','Read a book','اقرأ كتاب'],
  ['/wordcraft','Wordcraft','Wordcraft'],
  ['/books','Library','المكتبة'],
];
function StartLesson(){
  const mayOpen=useServiceOpen();
  return <button type="button" data-start onClick={()=>{if(!mayOpen())return;window.__started=(window.__started||0)+1;}} style={{marginTop:16,height:48,padding:'0 20px',borderRadius:999,border:'1px solid #ccc',fontWeight:700}}>{window.__lang==='ar'?'ابدأ الدرس':'Start lesson'}</button>;
}
function Learn(){
  const ar=window.__lang==='ar';
  return <main dir={ar?'rtl':'ltr'} style={{padding:'32px 20px',maxWidth:960,margin:'0 auto'}}>
    <h1 style={{fontSize:32,fontWeight:800,margin:0}}>{ar?'تعلّم':'Learn'}</h1>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:12,marginTop:20}}>
      {CARDS.map(([to,en,arText])=><Link key={to} to={to} data-card={to} style={{display:'block',padding:20,border:'1px solid #e6e5ee',borderRadius:20,fontWeight:700,color:'inherit',textDecoration:'none'}}>{ar?arText:en}</Link>)}
    </div>
    <StartLesson/>
  </main>;
}
function Page(){
  return <>
    <ServiceGate>{window.__path==='/learn'?<Learn/>:<main data-service-content style={{padding:40}}>The service itself</main>}</ServiceGate>
    <ServiceUpgradeDialog/>
    {window.__path==='/time-over'&&<VoiceTimeOver open arabic={window.__lang==='ar'} onDone={()=>{window.__done=true;}} onPlans={()=>{}}/>}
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
  jsx: "automatic",
  outdir: resolve(out, "bundle"),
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
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const name of await readdir(resolve(root, "src/components/plan"))) {
  if (extname(name) !== ".tsx") continue;
  const text = await readFile(resolve(root, "src/components/plan", name), "utf8");
  for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
}
const timeOver = await readFile(resolve(root, "src/components/rita/VoiceTimeOver.tsx"), "utf8");
for (const token of timeOver.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
// The note's own stylesheet (service-lock.css), bundled by esbuild next to the script.
const ownCss = result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const css = compiler.build([...tokens]) + ownCss + `body{margin:0;background:#fff;color:#121117}`;
const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(js);
  }
  // Emith's real artwork from public/media.
  if (url.pathname.startsWith("/media/")) {
    const file = resolve(root, "public", normalize(url.pathname).replace(/^[/\\]+/, ""));
    if (!file.startsWith(resolve(root, "public"))) return res.writeHead(404).end();
    return readFile(file).then(
      (data) => {
        res.setHeader("Content-Type", file.endsWith(".webp") ? "image/webp" : "image/png");
        res.end(data);
      },
      () => res.writeHead(404).end(),
    );
  }
  const ar = url.searchParams.get("lang") === "ar";
  const path = url.searchParams.get("path") || "/learn";
  const access = url.searchParams.get("access") || "locked";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__path=${JSON.stringify(path)};window.__access=${JSON.stringify(access)};</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

const shot = async (page, name) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];
const DIALOG = '[data-service-lock="dialog"]';
const LOCKED_PAGE = '[data-service-lock="page"]';
const SERVICE = "[data-service-content]";
const LOCKED_LINKS = ["/rita-live", "/rita-study", "/study", "/books/b1/read", "/wordcraft"];
let checks = 0;

try {
  for (const size of SIZES) {
    for (const lang of ["en", "ar"]) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
      });
      const errors = [];
      const open = async (query) => {
        const p = await context.newPage();
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
        await p.goto(`${origin}/?lang=${lang}&${query}`);
        await p.waitForTimeout(300);
        return p;
      };
      const tag = `${size.name}-${lang}`;
      const went = (p) => p.evaluate(() => window.__went || []);
      const sideways = (p) =>
        p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

      // Without a subscription: the learning page shows every service.
      const learn = await open("path=/learn&access=locked");
      for (const to of LOCKED_LINKS)
        assert.equal(await learn.locator(`[data-card="${to}"]`).count(), 1, `${tag}: ${to} shown`);
      // A tap on any service opens the note and stays here.
      for (const [i, to] of LOCKED_LINKS.entries()) {
        await learn.locator(`[data-card="${to}"]`).click();
        await learn.locator(DIALOG).waitFor({ state: "visible", timeout: 3000 });
        assert.deepEqual(await went(learn), [], `${tag}: ${to} did not open`);
        if (i === 0) {
          await learn.waitForTimeout(900); // Emith and the bubble finish arriving
          await shot(learn, `${tag}-note`);
        }
        // Close it three ways in turn.
        if (i % 3 === 0) await learn.keyboard.press("Escape");
        else if (i % 3 === 1)
          await learn
            .locator(`${DIALOG} button`, { hasText: lang === "ar" ? "بعدين" : "Maybe later" })
            .click();
        else await learn.mouse.click(5, 5);
        await learn.locator(DIALOG).waitFor({ state: "detached", timeout: 3000 });
        checks += 2;
      }
      // The note points to the plans.
      await learn.locator(`[data-card="/rita-live"]`).click();
      const plans = learn.locator(`${DIALOG} a[href="/pricing"]`);
      assert.equal(await plans.count(), 1, `${tag}: the note links to the plans`);
      assert.equal(await sideways(learn), false, `${tag}: no sideways scroll with the note`);
      // Emith is there (the real artwork loaded), and no price is named (owner's choice).
      await learn.waitForFunction(
        (sel) => {
          const img = document.querySelector(sel + " .uz-lock-emith");
          return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
        },
        DIALOG,
        { timeout: 5000 },
      );
      assert.doesNotMatch(await learn.locator(DIALOG).innerText(), /\$\s?\d/);
      // The whole card fits on the screen, so "See the plans" is never off the bottom.
      const card = await learn.locator(`${DIALOG} .uz-lock-card`).boundingBox();
      assert.ok(card && card.y >= 0 && card.y + card.height <= size.height, `${tag}: card fits`);
      checks += 3;
      await learn.keyboard.press("Escape");
      // A lesson started by code does not start.
      await learn.locator("[data-start]").click();
      await learn.locator(DIALOG).waitFor({ state: "visible", timeout: 3000 });
      assert.equal(await learn.evaluate(() => window.__started || 0), 0, `${tag}: no lesson start`);
      await learn.keyboard.press("Escape");
      // The library only shows books, so it still opens.
      await learn.locator(`[data-card="/books"]`).click();
      assert.deepEqual(await went(learn), ["/books"], `${tag}: the library opens`);
      assert.equal(await learn.locator(DIALOG).count(), 0, `${tag}: no note for the library`);
      await shot(learn, `${tag}-learn`);
      await learn.close();
      checks += 5;

      // A book the learner bought opens without a subscription.
      const own = await open("path=/books/b0000000-0000-4000-8000-000000000001/read&access=locked");
      await own.locator(SERVICE).waitFor({ state: "visible", timeout: 3000 });
      await own.close();
      checks += 1;

      // A service page opened by its address: the locked page, never the service.
      for (const path of ["/rita-live", "/study/pairs", "/books/b1/read", "/path-words/7"]) {
        const page = await open(`path=${path}&access=locked`);
        await page.locator(LOCKED_PAGE).waitFor({ state: "visible", timeout: 3000 });
        assert.equal(await page.locator(SERVICE).count(), 0, `${tag}: ${path} stays closed`);
        assert.equal(await page.locator(`${LOCKED_PAGE} a[href="/pricing"]`).count(), 1);
        assert.equal(await sideways(page), false, `${tag}: ${path} no sideways scroll`);
        if (path === "/rita-live") {
          await page.waitForTimeout(700);
          await shot(page, `${tag}-locked-page`);
        }
        await page.close();
        checks += 3;
      }

      // A subscriber: everything opens with no note.
      const paid = await open("path=/learn&access=open");
      await paid.locator(`[data-card="/rita-live"]`).click();
      await paid.locator("[data-start]").click();
      assert.deepEqual(await went(paid), ["/rita-live"], `${tag}: a subscriber opens a call`);
      assert.equal(await paid.evaluate(() => window.__started || 0), 1, `${tag}: lesson starts`);
      assert.equal(await paid.locator(DIALOG).count(), 0, `${tag}: no note for a subscriber`);
      await paid.close();
      const paidPage = await open("path=/rita-live&access=open");
      assert.equal(await paidPage.locator(SERVICE).count(), 1, `${tag}: subscriber sees service`);
      await paidPage.close();
      checks += 4;

      // While the answer loads: neither the service nor the note.
      const waiting = await open("path=/rita-live&access=loading");
      assert.equal(await waiting.locator(SERVICE).count(), 0, `${tag}: no service while loading`);
      assert.equal(await waiting.locator(LOCKED_PAGE).count(), 0, `${tag}: no note while loading`);
      await waiting.close();
      checks += 2;

      // A call that ends because the free minutes are used up: they do not come back, extra hours
      // are not offered (they need a plan), books and lessons stay open. A plan's daily time does.
      const over = await open("path=/time-over&access=once");
      const dialog = over.getByRole("alertdialog");
      await dialog.waitFor({ state: "visible", timeout: 3000 });
      const words = await dialog.innerText();
      assert.match(
        words,
        lang === "ar" ? /خلصت دقائقك المجانية/ : /Your free minutes are used up/,
        `${tag}: the free minutes are used up`,
      );
      assert.match(words, lang === "ar" ? /بتضل مفتوحة إلك/ : /stay open for you/);
      assert.doesNotMatch(words, /midnight|1st|extra call time|12 بالليل|أول الشهر|ساعات إضافية/);
      assert.equal(await dialog.locator('a[href="/pricing"]').count(), 1);
      assert.equal(await sideways(over), false, `${tag}: no sideways scroll when time is over`);
      await shot(over, `${tag}-free-minutes-over`);
      await over.close();
      const daily = await open("path=/time-over&access=daily");
      assert.match(
        await daily.getByRole("alertdialog").innerText(),
        lang === "ar" ? /12 بالليل/ : /midnight/,
        `${tag}: a plan's time comes back`,
      );
      await daily.close();
      checks += 6;

      assert.deepEqual(errors, [], `${tag}: page errors`);
      await context.close();
    }
  }
  console.log(`Service lock: ${checks} checks passed (${engine}).`);
} finally {
  await browser.close();
  server.close();
}
