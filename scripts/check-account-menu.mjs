// The account menu in the real header (ProHeader) and the profile section of Settings, on a plain
// page with fixture data: no account or database is contacted.
// Checks, at phone, iPad (both ways) and laptop sizes, in Arabic and English:
//  - the picture in the bar is the cheering study partner on black, for every learner;
//  - opening the account menu shows a black menu with an English hello and the learner's name;
//  - the phone menu is black too; no sideways scroll; no page errors;
//  - Settings shows the same picture and has no photo upload any more.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/account-menu");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/hooks/useAuth": `const who=()=>window.__who==='long'?{username:'klory.shaheen3',full_name:''}:{username:'sara',full_name:'Sara Ahmad'};
export const useAuth=()=>({user:{id:'u1',email:'sara@example.com',user_metadata:{}},profile:{...who(),phone:null,bio:null},isAdmin:true,isRealAdmin:true,viewAsLearner:false,isGolden:false,isCommittee:false,loading:false});
export const setViewAsLearner=()=>{};export const refreshAuthProfile=async()=>{};`,
  "@/integrations/supabase/client": `export const supabase={auth:{signOut:async()=>{}}};`,
  "@/integrations/supabase/legacy-client": `const q=()=>{const b={select:()=>b,eq:()=>b,neq:()=>b,maybeSingle:async()=>({data:null,error:null}),upsert:async()=>({error:null})};return b;};export const supabase={from:q};`,
  "@/lib/auth-dialog": `export const openWelcome=()=>{};`,
  "@/hooks/usePlan": `export const usePlan=()=>({data:{plan:{max_flashcards:200,max_ai_questions:50,max_summaries:10,max_todo_tasks:100,max_calendar_items:100,max_groups:3},usage:{flashcards:150,ai_questions:48,summaries:10,todo_tasks:5,calendar_items:3,groups:0},grants:{},offer_name:null,offer_expires_at:null},planName:'Free',isAdmin:false});`,
  "@/hooks/useVoiceTime": `export const useVoiceTime=()=>({seconds:240,isError:false,data:{resetsAt:'2026-12-01T00:00:00Z',limitSeconds:600,unlimited:false,period:'2026-11'}});`,
  "@/hooks/useGroqRequests": `export const useGroqRequests=()=>({isError:false,data:{unlimited:false,plan:'uzyra',used:120,limit:1000,left:880,period:'2026-11',resetsAt:'2026-12-01T00:00:00Z'}});`,
  "@/hooks/useEmithPack": `export const useEmithPack=()=>({pack:{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD'},href:'/checkout?pack=emith_250'});`,
  "@/hooks/useLearningLanguage": `export const VOICE_SESSION_ERROR='voice-session';
const languages=[{code:'en',name_native:'English',name_ar:'الإنجليزية'},{code:'de',name_native:'Deutsch',name_ar:'الألمانية'}];
export const useLearningLanguage=()=>({code:'en',language:languages[0],languages,ready:true,pending:null,error:null,setLanguage:async()=>true});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "react-i18next": `export const useTranslation=()=>({t:(k)=>({'nav.settings':window.__lang==='ar'?'الإعدادات':'Settings','cms.header.logout':window.__lang==='ar'?'تسجيل الخروج':'Log out','cms.header.roleAdmin':window.__lang==='ar'?'مشرف':'Admin','cms.header.roleUser':'Member'}[k]||k),i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,search,onClick,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>{e.preventDefault();onClick&&onClick(e)},...r},children);export const useNavigate=()=>()=>{};export const useRouter=()=>({history:{push:()=>{}}});export const useRouterState=({select})=>select({location:{pathname:'/learn'}});`,
  "@/components/StartLearningLink": `import {createElement} from 'react';export const StartLearningLink=({children,onOpen,...r})=>createElement('a',{href:'/start',onClick:(e)=>{e.preventDefault();onOpen&&onOpen()},...r},children);`,
  "@/components/InstallAppButton": `export const InstallAppButton=()=>null;`,
  "@/hooks/useSiteNews": `export const useSiteNews=()=>({items:[],unread:0,loading:false,error:null,retry:()=>{},markRead:()=>{}});export const invalidateSiteNews=()=>{};`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {ProHeader} from './src/components/home/procreate/ProHeader';
import {ProfileSettings} from './src/components/settings/ProfileSettings';
import './src/components/settings/settings.css';
function Page(){
  if(window.__page==='settings'){
    const ar=window.__lang==='ar';
    return <div className="settings-page"><div className="settings-wrap" dir={ar?'rtl':'ltr'}><ProfileSettings lang={ar?'ar':'en'} onDirtyChange={()=>{}}/></div></div>;
  }
  return <><ProHeader variant="solid"/><main style={{padding:'120px 24px',height:'140vh',fontFamily:'sans-serif'}}><h1 style={{fontSize:36}}>Lessons</h1><p>Page content under the bar.</p></main></>;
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
  loader: { ".webp": "file", ".jpg": "file", ".png": "file", ".svg": "file" },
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
for (const directory of [
  "src/components/header",
  "src/components/home/procreate",
  "src/components/language",
  "src/components/brand",
  "src/components/settings",
  "src/components",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css = compiler.build([...tokens]) + bundledCss + `body{margin:0;background:#fff}`;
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
  // Files from public/ (the cheering picture, fonts).
  const file = normalize(resolve(root, "public", "." + decodeURIComponent(url.pathname)));
  if (url.pathname !== "/" && file.startsWith(resolve(root, "public")) && existsSync(file)) {
    res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
    return res.end(await readFile(file));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  const page = url.searchParams.get("page") || "bar";
  const who = url.searchParams.get("who") || "sara";
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__page=${JSON.stringify(page)};window.__who=${JSON.stringify(who)};</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const preview = async (page, name, opts = {}) => {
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
const CHEER = "/media/home/emith/emith-cheer-avatar.webp";
const BLACK = "rgb(12, 12, 16)";

/** Every round picture on the page shows the cheering partner, and it has loaded. */
async function picturesAreCheer(page, label) {
  const pics = await page.evaluate(() =>
    [...document.querySelectorAll(".uz-cheer-avatar img")]
      .filter((img) => img.getBoundingClientRect().width > 0)
      .map((img) => ({
        src: new URL(img.src).pathname,
        loaded: img.complete && img.naturalWidth > 0,
        bg: getComputedStyle(img.parentElement).backgroundColor,
      })),
  );
  assert.ok(pics.length > 0, `${label}: a picture shows`);
  for (const pic of pics) {
    assert.equal(pic.src, CHEER, `${label}: the cheering picture`);
    assert.ok(pic.loaded, `${label}: the picture loaded`);
    assert.equal(pic.bg, BLACK, `${label}: on black`);
  }
  assert.equal(await page.locator('input[type="file"]').count(), 0, `${label}: no photo upload`);
}

try {
  for (const size of SIZES) {
    for (const lang of ["ar", "en"]) {
      const label = `${size.name}-${lang}`;
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch && size.width < 800,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${origin}/?lang=${lang}`);
      await page.locator(".rh-bar").waitFor();
      await page.waitForTimeout(400);
      await picturesAreCheer(page, `${label} bar`);
      await preview(page, `${label}-bar`, {
        clip: { x: 0, y: 0, width: size.width, height: Math.min(110, size.height) },
      });

      const desktop = size.width >= 1024;
      const trigger = page.locator(desktop ? ".rh-avatar-btn" : ".rh-burger");
      if (size.touch) await trigger.tap();
      else await trigger.click();
      let menu;
      if (desktop) {
        await page
          .locator('.uz-mp-host[data-state="open"][data-menu="account"]')
          .waitFor({ state: "attached" });
        menu = page.locator('.uz-mp-pane[data-mp-pane="account"]');
        await page.waitForTimeout(500);
        const bg = await page
          .locator('.uz-mp-host[data-menu="account"] .uz-mp-box')
          .evaluate((el) => getComputedStyle(el).backgroundColor);
        assert.equal(bg, BLACK, `${label}: the account menu is black`);
      } else {
        await page.locator("dialog.rh-sheet-wrap[open]").waitFor();
        menu = page.locator(".rh-sheet");
        await page.waitForTimeout(500);
        const bg = await menu.evaluate((el) => getComputedStyle(el).backgroundColor);
        assert.equal(bg, BLACK, `${label}: the phone menu is black`);
      }
      const hello = menu.locator(".rh-who-name");
      assert.equal((await hello.textContent())?.trim(), "Hi, Sara!", `${label}: hello by name`);
      assert.equal(
        await hello.getAttribute("dir"),
        "ltr",
        `${label}: the hello reads left to right`,
      );
      const ink = await hello.evaluate((el) => getComputedStyle(el).color);
      assert.equal(ink, "rgb(255, 255, 255)", `${label}: the hello is white`);
      const settings = menu.locator(".rh-item", {
        hasText: lang === "ar" ? "الإعدادات" : "Settings",
      });
      assert.equal(
        await settings.first().evaluate((el) => getComputedStyle(el).color),
        "rgb(244, 244, 246)",
        `${label}: menu rows are light on black`,
      );
      await picturesAreCheer(page, `${label} menu`);
      await preview(page, `${label}-menu`);

      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${label}: no sideways scroll`,
      );
      assert.deepEqual(errors, [], `${label}: no page errors`);
      await context.close();
    }
  }

  // A long username with no full name (the owner's own account looks like this).
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(`${origin}/?lang=ar&who=long`);
    await page.locator(".rh-avatar-btn").click();
    await page
      .locator('.uz-mp-host[data-state="open"][data-menu="account"]')
      .waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    assert.equal(
      (
        await page.locator('.uz-mp-pane[data-mp-pane="account"] .rh-who-name').textContent()
      )?.trim(),
      "Hi, klory.shaheen3!",
    );
    await preview(page, "laptop-ar-long-name");
    // The language menu, opened afresh, keeps its light panel.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await page.locator(".uz-mp-group .rh-language-tool").click();
    await page
      .locator('.uz-mp-host[data-state="open"][data-menu="language"]')
      .waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    const bg = await page
      .locator('.uz-mp-host[data-menu="language"] .uz-mp-box')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(bg, "rgb(255, 255, 255)", "other menus stay white");
    await context.close();
  }

  // Settings: the same picture, no upload.
  for (const size of [SIZES[0], SIZES[3]]) {
    for (const lang of ["ar", "en"]) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${origin}/?lang=${lang}&page=settings`);
      await page.locator(".settings-avatar").waitFor();
      await page.waitForTimeout(300);
      await picturesAreCheer(page, `settings-${size.name}-${lang}`);
      await preview(page, `settings-${size.name}-${lang}`, {
        clip: { x: 0, y: 0, width: size.width, height: Math.min(520, size.height) },
      });
      assert.deepEqual(errors, [], `settings ${lang}: no page errors`);
      await context.close();
    }
  }
  console.log(`Account menu checked in ${engine}; screenshots in output/account-menu.`);
} finally {
  await browser.close();
  server.close();
}
