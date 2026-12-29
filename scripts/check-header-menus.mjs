// The real header (ProHeader) with its menus, on a plain page. Account, plan, voice-time and
// language data are fixtures: no account, voice provider or database is contacted.
// Checks: the shared panel opens, follows the pointer and the keys, switches between menus, hangs
// from the right edge (also right-to-left), the grey highlight finds its item, and nothing in the
// bar or its menus has a colour (only ink, white and grey).
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, relative, extname } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/header-menus");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/hooks/useAuth": `export const useAuth=()=>({user:window.__anon?null:{id:'u1',email:'sara@example.com'},profile:{username:'sara',full_name:'Sara Ahmad'},isAdmin:true,isRealAdmin:true,viewAsLearner:false,isGolden:false,loading:false});export const setViewAsLearner=()=>{};`,
  "@/integrations/supabase/client": `export const supabase={auth:{signOut:async()=>{}}};`,
  "@/lib/auth-dialog": `export const openWelcome=()=>{};`,
  // The usage card's learners (window.__usage, from ?usage=): none is the old fixture (a free
  // plan with a little call time); uzywa pays with calls and extra hours; reader is Books Reader
  // (no calls); low has 3 minutes and no Emith requests left; free has no calls at all;
  // start is a new account's free start (10 minutes and 15 requests, once), spent the same used up. admin and
  // learnerview are an admin's account (the second in "view as learner"): its switch between no
  // limit and 500 requests changes a small store here, as the server's answer does on the site, and
  // window.__ask(milli, usd, ok) stands for an answer from Emith.
  "@/hooks/usage-fixtures": `import {useSyncExternalStore} from 'react';
const free={unlimited:true,plan:'admin',used:null,limit:null,left:null,bought:null,period:'2026-12',resetsAt:null};
let run=0,adminStatus=free;const subs=new Set();const set=(s)=>{adminStatus=s;subs.forEach(f=>f())};
const at500=(usedMilli,test)=>({unlimited:false,plan:'admin',used:Math.ceil(usedMilli/100)/10,usedMilli,limit:500,left:Math.floor((500000-usedMilli)/100)/10,bought:0,period:'test-'+run,resetsAt:null,test});
export const isAdminUsage=()=>['admin','learnerview'].includes(window.__usage);
export const useAdminStatus=()=>useSyncExternalStore((f)=>{subs.add(f);return()=>subs.delete(f)},()=>adminStatus);
export const pressSwitch=()=>{window.__presses=(window.__presses||0)+1;if(adminStatus.test)set(free);else{run+=1;set(at500(0,{answers:0,costUsd:0,last:null}))}};
window.__ask=(milli,usd,ok=true)=>{const s=adminStatus;if(!s.test)return;const take=ok?Math.min(milli,500000-s.usedMilli):0;set(at500(s.usedMilli+take,{answers:s.test.answers+(ok?1:0),costUsd:s.test.costUsd+usd,last:{tool:'page_translate',delivered:ok,takenMilli:take,costUsd:usd,at:'2026-12-24T09:00:00Z'}}))};
const daily={uzywa:1,low:1};
const once={start:1,spent:1};
const freeStart={slug:'starter',name:'Free',price_cents:0,free_talk_seconds:600,free_talk_period:'lifetime',emith_period:'lifetime',services_open:true};
const plans={uzywa:{slug:'uzywa',name:'Uzywa',price_cents:1700,billing_months:1,free_talk_seconds:1800,free_talk_period:'daily'},low:{slug:'uzywa',name:'Uzywa',price_cents:1700,billing_months:1,free_talk_seconds:1800,free_talk_period:'daily'},reader:{slug:'books_reader',name:'Books Reader',price_cents:499,billing_months:1,free_talk_seconds:0,free_talk_period:'daily'},free:{slug:'free',name:'Free',price_cents:0,free_talk_seconds:0,free_talk_period:'monthly'},start:freeStart,spent:freeStart};
const voices={uzywa:[1260+7200,1800,7200],low:[180,1800,0],reader:[0,0,0],free:[0,0,0],start:[372,600,0],spent:[0,600,0]};
const emith={uzywa:[750,512,250],low:[750,0,0],reader:[1500,1320,0],free:[30,22,0],start:[15,11,0],spent:[15,0,0]};
export const who=()=>window.__usage||null;
export const plan=()=>plans[who()]||null;
export const voice=()=>{if(isAdminUsage())return{seconds:null,isError:false,isLoading:false,data:{unlimited:true,limitSeconds:null,resetsAt:null,period:'admin'}};const v=voices[who()];if(!v)return{seconds:240,isError:false,isLoading:false,data:{resetsAt:'2026-12-01T00:00:00Z',limitSeconds:600,unlimited:false,period:'2026-11'}};return{seconds:v[0],isError:false,isLoading:false,data:{resetsAt:once[who()]?null:'2026-12-21T00:00:00+03:00',limitSeconds:v[1],boughtSeconds:v[2],boughtUsable:v[2]>0,unlimited:false,period:once[who()]?'lifetime':daily[who()]?'2026-12-20':'2026-12'}}};
export const requests=()=>{const e=emith[who()];if(!e)return{isError:false,isLoading:false,data:{unlimited:false,plan:'uzyra',used:120,limit:1000,left:880,period:'2026-11',resetsAt:'2026-12-01T00:00:00Z'}};return{isError:false,isLoading:false,data:{unlimited:false,plan:plans[who()].slug,used:e[0]-e[1],limit:e[0],left:e[1],bought:e[2],period:once[who()]?'lifetime':'2026-12',resetsAt:once[who()]?null:'2027-01-01T00:00:00+03:00'}}};
export const paid=()=>isAdminUsage()||['uzywa','low','reader'].includes(who());
export const calls=()=>isAdminUsage()||['uzywa','low'].includes(who());`,
  "@/hooks/useEmithAdminTest": `import {isAdminUsage,useAdminStatus,pressSwitch} from '@/hooks/usage-fixtures';export const useEmithAdminTest=()=>{const s=useAdminStatus();return{show:isAdminUsage()&&window.__usage!=='learnerview',on:!!s.test,pending:false,toggle:pressSwitch}};`,
  "@/hooks/usePlan": `import {plan,isAdminUsage} from '@/hooks/usage-fixtures';export const usePlan=()=>{if(isAdminUsage())return{data:{plan:{slug:'starter',name:'Free',price_cents:0,free_talk_seconds:0},usage:{},grants:{},offer_name:null,offer_expires_at:null},planName:'Free',isAdmin:true};const p=plan();if(p)return{data:{plan:p,usage:{},grants:{},offer_name:null,offer_expires_at:null},planName:p.name,isAdmin:false};return{data:{plan:{max_flashcards:200,max_ai_questions:50,max_summaries:10,max_todo_tasks:100,max_calendar_items:100,max_groups:3},usage:{flashcards:150,ai_questions:48,summaries:10,todo_tasks:5,calendar_items:3,groups:0},grants:{},offer_name:'Study offer',offer_expires_at:new Date(Date.now()+5*86400000).toISOString()},planName:'Free',isAdmin:false}};`,
  "@/hooks/useVoiceTime": `import {voice} from '@/hooks/usage-fixtures';export const useVoiceTime=()=>voice();`,
  "@/hooks/useDailyStreak": `export const useDailyStreak=()=>({data:{today:'2026-12-19',days:['2026-12-18','2026-12-19'],current:2,best:2,activeToday:true,celebrate:null,tracked:true},isPending:false,isError:false,refetch:()=>{}});`,
  "@/hooks/useGroqRequests": `import {requests,isAdminUsage,useAdminStatus} from '@/hooks/usage-fixtures';export const useGroqRequests=()=>{const s=useAdminStatus();return isAdminUsage()?{isError:false,isLoading:false,data:s}:requests()};`,
  "@/hooks/useUsageOffers": `import {paid,calls} from '@/hooks/usage-fixtures';export const useEmithTopUp=()=>{const ok=paid();return{canBuy:ok,pack:{slug:'emith_pack_250',name:'Emith top-up',requests:250,price_cents:200,currency:'USD'},href:ok?'/checkout?pack=emith_pack_250':null}};export const useCallTimeTopUp=()=>{const ok=calls();return{canBuy:ok,pack:{slug:'call_hour',name:'Call hour',seconds:3600,price_cents:300,currency:'USD'},href:ok?'/checkout?time=call_hour':null}};export const useStartingPrice=()=>'$17';`,
  "@/hooks/useEmithPack": `export const useEmithPack=()=>({pack:{slug:'emith_pack_250',name:'Emith top-up',requests:250,price_cents:200,currency:'USD'},href:'/checkout?pack=emith_pack_250'});`,
  "@/hooks/useLearningLanguage": `export const VOICE_SESSION_ERROR='voice-session';
const languages=[{code:'en',name_native:'English',name_ar:'الإنجليزية'},{code:'de',name_native:'Deutsch',name_ar:'الألمانية'},{code:'ar',name_native:'العربية',name_ar:'العربية'},{code:'fr',name_native:'Français',name_ar:'الفرنسية'}];
export const useLearningLanguage=()=>({code:'en',language:languages[0],languages,ready:true,pending:null,error:null,setLanguage:async()=>true});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@/lib/avatars": `export const avatarTone=()=>'#5b6b8c';export const useAvatarUrl=()=>null;`,
  "react-i18next": `export const useTranslation=()=>({t:(k)=>({'nav.settings':'Settings','cms.header.logout':'Log out','cms.header.roleAdmin':'Admin','cms.header.roleUser':'Member'}[k]||k),i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,search,onClick,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>{e.preventDefault();onClick&&onClick(e)},...r},children);export const useNavigate=()=>()=>{};export const useRouter=()=>({history:{push:()=>{}}});export const useRouterState=({select})=>select({location:{pathname:window.__path||'/games'}});`,
  "@/components/StartLearningLink": `import {createElement} from 'react';export const StartLearningLink=({children,onOpen,...r})=>createElement('a',{href:'/start',onClick:(e)=>{e.preventDefault();onOpen&&onOpen()},...r},children);`,
  "@/components/InstallAppButton": `export const InstallAppButton=()=>null;`,
  "@/hooks/useSiteNews": `const items=[{id:'w1',kind:'welcome',title_ar:'أهلين! أنا إيمث',title_en:"Hi there, I'm Emith",body_ar:'نص',body_en:'Text',image_path:null,image_url:null,art:'cheer',link_url:'/learn',link_label_ar:null,link_label_en:null,sort_order:1,status:'published',published_at:'2026-12-01T00:00:00Z',created_at:'2026-12-01T00:00:00Z',arrived_at:'2026-12-01T00:00:00Z',unread:true}];export const useSiteNews=()=>({items,unread:2,loading:false,error:null,retry:()=>{},markRead:()=>{}});export const invalidateSiteNews=()=>{};`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {ProHeader} from './src/components/home/procreate/ProHeader';
function Page(){return <><ProHeader variant="solid"/><main style={{padding:'120px 40px',height:'160vh',fontFamily:'sans-serif'}}><h1 style={{fontSize:40}}>Page under the bar</h1><p>Some text under the header so the menus open over real content.</p></main></>}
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
const tokens = new Set(entry.match(/[\w!:/.[\]#%(),+-]+/g));
for (const directory of [
  "src/components/header",
  "src/components/home/procreate",
  "src/components/language",
  "src/components/brand",
  "src/components",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css = compiler.build([...tokens]) + bundledCss + `body{margin:0;background:#fff}`;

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
    res.setHeader("Content-Type", extname(asset.path) === ".svg" ? "image/svg+xml" : "image/webp");
    return res.end(asset.contents);
  }
  // Emith's picture (the account button) is a public file, not part of the bundle.
  if (/^\/media\/[\w/.-]+\.webp$/.test(url.pathname) && !url.pathname.includes("..")) {
    try {
      const body = await readFile(resolve(root, "public", "." + url.pathname));
      res.setHeader("Content-Type", "image/webp");
      return res.end(body);
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  const anon = url.searchParams.get("anon") === "1";
  const usage = url.searchParams.get("usage");
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__anon=${anon};window.__usage=${JSON.stringify(usage)};</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log(origin);
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const errors = [];
const results = [];

/** A screenshot, also printed small into the log with PRINT_PREVIEW=1 (no artifact download). */
async function shot(page, name) {
  await page.screenshot({ path: resolve(out, engine + "-" + name + ".png") });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({
      type: "jpeg",
      quality: 70,
      clip: { x: name.startsWith("rtl") ? 0 : 780, y: 0, width: 500, height: 520 },
    });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

/** The account menu (Dec 18 2026): the books page's black, Emith's head, «Hello, name», the role. */
async function accountLook(page) {
  return page.evaluate(() => {
    const host = document.querySelector('.uz-mp-host[data-menu="account"]');
    const box = host?.querySelector(".uz-mp-box");
    const pane = host?.querySelector('[data-mp-pane="account"]');
    const img = document.querySelector(".rh-avatar-btn .rh-emith img");
    return {
      background: box ? getComputedStyle(box).backgroundColor : null,
      name: pane?.querySelector(".rh-who-name")?.textContent ?? null,
      role: pane?.querySelector(".rh-badge")?.textContent ?? null,
      itemColour: pane ? getComputedStyle(pane.querySelector(".rh-item")).color : null,
      emith: Boolean(img && img.complete && img.naturalWidth > 0),
    };
  });
}

/** Every element of the bar and its menus that is not ink, white or grey. */
async function colourOffenders(page) {
  return page.evaluate(() => {
    const parse = (value) => {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a = 1] = m[1]
        .split(/[ ,/]+/)
        .filter(Boolean)
        .map(Number);
      return { r, g, b, a };
    };
    const coloured = (c) =>
      c && c.a > 0.02 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 12;
    const bad = [];
    const roots = [...document.querySelectorAll(".rh-bar, .uz-mp-host, dialog.rh-sheet-wrap")];
    for (const rootEl of roots) {
      for (const el of [rootEl, ...rootEl.querySelectorAll("*")]) {
        if (el.closest(".rh-avatar")) continue; // a person's picture or initial colour
        if (el.closest(".uz-inbox-badge")) continue; // the inbox's red count (the owner asked for red)
        if (el.closest(".uz-streak-btn")) continue; // the streak's flame (the owner asked for fire)
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const tag =
          el.tagName.toLowerCase() +
          (el.className && typeof el.className === "string"
            ? "." + el.className.trim().split(/\s+/).join(".")
            : "");
        if (
          el.childNodes.length &&
          [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        ) {
          if (coloured(parse(cs.color))) bad.push(tag + " text " + cs.color);
        }
        if (coloured(parse(cs.backgroundColor)))
          bad.push(tag + " background " + cs.backgroundColor);
        for (const side of ["Top", "Right", "Bottom", "Left"]) {
          if (
            parseFloat(cs["border" + side + "Width"]) > 0 &&
            cs["border" + side + "Style"] !== "none" &&
            coloured(parse(cs["border" + side + "Color"]))
          ) {
            bad.push(tag + " border " + cs["border" + side + "Color"]);
          }
        }
        if (
          cs.outlineStyle !== "none" &&
          parseFloat(cs.outlineWidth) > 0 &&
          coloured(parse(cs.outlineColor))
        )
          bad.push(tag + " outline " + cs.outlineColor);
        if (
          el instanceof SVGElement &&
          el.closest("svg") &&
          coloured(parse(cs.color)) &&
          cs.stroke !== "none"
        )
          bad.push(tag + " svg " + cs.color);
      }
    }
    return [...new Set(bad)];
  });
}

// Two groups (navigation, account tools) each have a panel; these look at the open one.
const state = (page) =>
  page.evaluate(() => {
    const hosts = [...document.querySelectorAll(".uz-mp-host")];
    const host = hosts.find((h) => h.dataset.state === "open") ?? hosts[0];
    return {
      open: host?.dataset.state,
      panes: [...host.querySelectorAll(".uz-mp-pane")].map(
        (p) => p.dataset.mpPane + (p.dataset.active ? "*" : ""),
      ),
    };
  });
const surfaceBox = (page) =>
  page.evaluate(() => {
    const hosts = [...document.querySelectorAll(".uz-mp-host")];
    const host = hosts.find((h) => h.dataset.state === "open") ?? hosts[0];
    const el = host.querySelector(".uz-mp-surface");
    const r = el.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      width: el.offsetWidth,
      height: el.offsetHeight,
    };
  });
const OPEN = '.uz-mp-host[data-state="open"]';

async function openPage(
  viewport,
  { lang = "en", anon = false, touch = false, reduced = false, video = false, usage = "" } = {},
) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch && viewport.width < 800,
    reducedMotion: reduced ? "reduce" : "no-preference",
    recordVideo: video ? { dir: resolve(out, engine + "-video"), size: viewport } : undefined,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    `${origin}/?lang=${lang}${anon ? "&anon=1" : ""}${usage ? "&usage=" + usage : ""}`,
  );
  await page.locator(".rh-bar").waitFor();
  await page.waitForTimeout(300);
  return { context, page };
}

try {
  // ---- Desktop, English: the whole story with a mouse and the keys.
  {
    const { context, page } = await openPage({ width: 1280, height: 800 });
    await page.screenshot({ path: resolve(out, engine + "-bar.png") });
    assert.deepEqual(await colourOffenders(page), [], "the closed bar has no colour");
    // The page you are on is ink and underlined, never coloured.
    const current = await page.locator('.rh-link[aria-current="page"]').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { color: cs.color, line: cs.textDecorationLine };
    });
    assert.equal(current.line, "underline");

    // Resources opens when the pointer rests on it, and closes when it leaves.
    const resources = page.locator(".ub-menu button");
    await resources.hover();
    await page.waitForTimeout(500);
    assert.equal((await state(page)).open, "open", "resources opens on hover");
    assert.ok(
      await page
        .locator('.uz-mp-pane[data-mp-pane="resources"] a', { hasText: "Blog" })
        .isVisible(),
    );
    // The open transition settles at full size (wait for it rather than a fixed time: a slow
    // runner can still be mid-transition after the hover delay).
    let scale = "";
    for (let tries = 0; tries < 20; tries += 1) {
      scale = await page
        .locator(".uz-mp-surface")
        .first()
        .evaluate((el) => getComputedStyle(el).scale);
      if (scale === "1" || scale === "none") break;
      await page.waitForTimeout(100);
    }
    assert.ok(scale === "1" || scale === "none", "full size once open (" + scale + ")");
    // The grey highlight finds the item under the pointer.
    const blog = page.locator('.uz-mp-pane[data-mp-pane="resources"] a', { hasText: "Blog" });
    const blogBox = await blog.boundingBox();
    await page.mouse.move(blogBox.x + 30, blogBox.y + blogBox.height / 2, { steps: 6 });
    await page.waitForTimeout(300);
    const hl = await page.locator(OPEN + " .uz-mp-hl").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        opacity: getComputedStyle(el).opacity,
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    });
    assert.equal(hl.opacity, "1", "highlight shows");
    assert.ok(
      Math.abs(hl.left - blogBox.x) < 3 &&
        Math.abs(hl.top - blogBox.y) < 3 &&
        Math.abs(hl.width - blogBox.width) < 3,
      "highlight sits on the item",
    );
    await page.screenshot({ path: resolve(out, engine + "-resources.png") });
    assert.deepEqual(await colourOffenders(page), [], "the resources menu has no colour");
    await page.mouse.move(640, 500, { steps: 8 });
    await page.waitForTimeout(500);
    assert.equal((await state(page)).open, "closed", "resources closes when the pointer leaves");

    // Clicking keeps a hover-opened menu open; clicking again closes it.
    await resources.hover();
    await page.waitForTimeout(400);
    await resources.click();
    await page.mouse.move(640, 500, { steps: 8 });
    await page.waitForTimeout(500);
    assert.equal((await state(page)).open, "open", "a click keeps it open");
    await resources.click();
    await page.waitForTimeout(400);
    assert.equal((await state(page)).open, "closed", "a second click closes it");

    // Credits opens by a click; then pointing at the other triggers switches the panel.
    await page.locator(".rh-credits-chip").click();
    await page.waitForTimeout(600);
    let now = await state(page);
    assert.equal(now.open, "open");
    assert.ok(now.panes.includes("credits*"));
    assert.equal((await surfaceBox(page)).width, 320, "credits is 320 wide");
    await page.screenshot({ path: resolve(out, engine + "-credits.png") });
    assert.deepEqual(await colourOffenders(page), [], "the credits menu has no colour");
    await page.locator(".uz-mp-group .rh-language-tool").hover();
    await page.waitForTimeout(900);
    now = await state(page);
    assert.deepEqual(now.panes, ["language*"], "only the language pane is left after the switch");
    assert.equal((await surfaceBox(page)).width, 288, "the panel resized to the language menu");
    await page.screenshot({ path: resolve(out, engine + "-language.png") });
    assert.deepEqual(await colourOffenders(page), [], "the language menu has no colour");
    await page.locator(".rh-avatar-btn").hover();
    await page.waitForTimeout(900);
    assert.deepEqual((await state(page)).panes, ["account*"]);
    const trigger = await page.locator(".rh-avatar-btn").boundingBox();
    const account = await surfaceBox(page);
    assert.ok(
      Math.abs(account.right - (trigger.x + trigger.width)) < 3,
      "hangs from the trigger's right edge",
    );
    await shot(page, "account");
    assert.deepEqual(await colourOffenders(page), [], "the account menu has no colour");
    const look = await accountLook(page);
    assert.equal(look.background, "rgb(12, 12, 16)", "the account menu is the books page's black");
    assert.equal(look.itemColour, "rgb(255, 255, 255)", "its words are white");
    assert.equal(look.name, "Hello, Sara Ahmad", "it greets the learner by name");
    assert.equal(look.role, "Admin", "and says whether they are an admin");
    assert.ok(look.emith, "the account picture is Emith");

    // Pressing outside closes it.
    await page.mouse.click(200, 600);
    await page.waitForTimeout(400);
    assert.equal((await state(page)).open, "closed", "a press outside closes");

    // Keys: ↓ opens and focuses the first item, ↓ ↑ Home End move, ← → switch, Esc closes.
    const avatarButton = page.locator(".rh-avatar-btn");
    await avatarButton.focus();
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(500);
    const active = () =>
      page.evaluate(
        () => document.activeElement?.textContent?.trim() || document.activeElement?.className,
      );
    assert.match(await active(), /Settings/, "first item focused");
    await page.keyboard.press("ArrowDown");
    assert.match(await active(), /Plans & pricing/);
    await page.keyboard.press("End");
    assert.match(await active(), /Log out/);
    await page.keyboard.press("Home");
    assert.match(await active(), /Settings/);
    await page.keyboard.press("ArrowUp");
    assert.match(await active(), /Log out/, "up from the first wraps to the last");
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(700);
    assert.deepEqual(
      (await state(page)).panes,
      ["language*"],
      "left switches to the menu on the left",
    );
    assert.equal(
      await page.evaluate(() => document.activeElement?.className.includes("rh-language-tool")),
      true,
      "focus follows to the trigger",
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    assert.equal((await state(page)).open, "closed");
    assert.equal(
      await page.evaluate(() => document.activeElement?.className.includes("rh-language-tool")),
      true,
      "focus returns to the trigger",
    );
    await context.close();
  }

  // ---- Right to left: the panel hangs from the other edge.
  {
    const { context, page } = await openPage({ width: 1280, height: 800 }, { lang: "ar" });
    assert.deepEqual(await colourOffenders(page), [], "the Arabic bar has no colour");
    await page.locator(".rh-avatar-btn").click();
    await page.waitForTimeout(700);
    const trigger = await page.locator(".rh-avatar-btn").boundingBox();
    const box = await surfaceBox(page);
    // The account button sits at the far left in right-to-left pages; the panel's left edge is under it.
    assert.ok(
      Math.abs(box.left - trigger.x) < 3 || box.left <= 9,
      "hangs from the trigger's left edge (or the margin)",
    );
    assert.ok(box.right <= 1280, "inside the screen");
    await shot(page, "rtl-account");
    assert.deepEqual(await colourOffenders(page), [], "the Arabic account menu has no colour");
    assert.equal((await accountLook(page)).name, "مرحبا، Sara Ahmad", "the Arabic greeting");
    await page.locator(".rh-credits-chip").hover();
    await page.waitForTimeout(900);
    assert.deepEqual((await state(page)).panes, ["credits*"]);
    await page.screenshot({ path: resolve(out, engine + "-rtl-credits.png") });
    await context.close();
  }

  // ---- A touch screen at laptop width: a tap opens, another tap switches.
  {
    const { context, page } = await openPage(
      { width: 1180, height: 820 },
      { touch: true, video: true },
    );
    await page.locator(".rh-avatar-btn").tap();
    await page.waitForTimeout(700);
    assert.deepEqual((await state(page)).panes, ["account*"]);
    await page.locator(".rh-credits-chip").tap();
    await page.waitForTimeout(900);
    assert.deepEqual((await state(page)).panes, ["credits*"], "a second tap switches");
    await page.screenshot({ path: resolve(out, engine + "-touch-credits.png") });
    await page.mouse.click(100, 500);
    await page.waitForTimeout(400);
    assert.equal((await state(page)).open, "closed");
    await context.close();
  }

  // ---- Reduced motion: still opens, with no travelling.
  {
    const { context, page } = await openPage({ width: 1280, height: 800 }, { reduced: true });
    await page.locator(".rh-credits-chip").click();
    await page.waitForTimeout(500);
    assert.equal((await state(page)).open, "open");
    const scale = await page
      .locator(".uz-mp-surface")
      .first()
      .evaluate((el) => getComputedStyle(el).scale);
    assert.ok(scale === "1" || scale === "none");
    await context.close();
  }

  // ---- Signed out: the bar has no menus apart from Resources, and no errors.
  {
    const { context, page } = await openPage({ width: 1280, height: 800 }, { anon: true });
    assert.equal(
      await page
        .locator(".rh-avatar-btn, .rh-credits-chip, .uz-mp-group .rh-language-tool")
        .count(),
      0,
    );
    assert.deepEqual(await colourOffenders(page), [], "the signed-out bar has no colour");
    await context.close();
  }

  // ---- Phone: the sheet is ink and grey too.
  {
    const { context, page } = await openPage(
      { width: 390, height: 844 },
      { touch: true, video: true },
    );
    await page.locator(".rh-burger").tap();
    await page.locator("dialog.rh-sheet-wrap[open]").waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: resolve(out, engine + "-phone-sheet.png") });
    assert.deepEqual(await colourOffenders(page), [], "the phone sheet has no colour");
    await context.close();
  }

  // ---- The usage card (Dec 20 2026): the plan's name, a meter each for calls and Emith requests,
  // top-ups only for those who may buy, an invitation on the free plan, and a chip that always says
  // something (never "—"). On a desktop and an iPad on its side it hangs from the chip; on an iPad
  // standing up and a phone it opens in the menu sheet.
  const USAGE = {
    uzywa: { plan: "Uzywa", chip: "2 h 21 min", emith: true, time: true, plans: false },
    low: { plan: "Uzywa", chip: "3 min", emith: true, time: true, plans: false },
    reader: { plan: "Books Reader", chip: "1,320", emith: true, time: false, plans: false },
    free: { plan: null, chip: "22", emith: false, time: false, plans: true },
    start: {
      ...{ plan: null, chip: "6 min", emith: false, time: false, plans: true },
      says: /Lessons, books and games are open[\s\S]*Free, once per account/,
      never: /Renews|Back on|used up/,
    },
    spent: {
      ...{ plan: null, chip: "0 min", emith: false, time: false, plans: true },
      says: /Your free start is used up[\s\S]*Books and lessons stay open/,
      never: /Renews|Back on|games are open/,
    },
  };
  const usageLook = (page) =>
    page.evaluate(() => {
      const card = [...document.querySelectorAll(".uz-usage")].find((el) => el.offsetParent);
      const chip = document.querySelector(".rh-credits-chip .rh-chip-time");
      return {
        chip: chip?.textContent?.trim() ?? null,
        plan: card?.querySelector(".uz-usage-plan")?.textContent ?? null,
        meters: card ? card.querySelectorAll(".uz-usage-meter").length : 0,
        // The top-up pills (the fixture's Link keeps only the path, so read their words).
        emith: [...(card?.querySelectorAll(".uz-usage-add") ?? [])].some((a) =>
          a.textContent.includes("Emith"),
        ),
        time: [...(card?.querySelectorAll(".uz-usage-add") ?? [])].some((a) =>
          a.textContent.includes("Call time"),
        ),
        plans: Boolean(card?.querySelector('a[href="/pricing"]')),
        background: card
          ? getComputedStyle(card.closest(".uz-mp-box, .uz-usage-inline, .uz-usage-card") ?? card)
              .backgroundColor
          : null,
        text: card?.innerText ?? "",
      };
    });
  /** A picture of the card for the log: around the open panel, or the whole phone screen. */
  async function usageShot(page, name, full) {
    await page.screenshot({ path: resolve(out, engine + "-usage-" + name + ".png") });
    if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
    const size = page.viewportSize();
    // Around the open panel and the chip above it, whatever the panel's place under the bar.
    const box = full ? null : await page.locator(`${OPEN} .uz-mp-surface`).boundingBox();
    const left = box ? Math.max(0, Math.min(box.x - 40, size.width - 520)) : 0;
    const clip = full
      ? { x: 0, y: 0, width: size.width, height: size.height }
      : {
          x: left,
          y: 0,
          width: Math.min(520, size.width - left),
          height: Math.min(size.height, Math.ceil((box?.y ?? 0) + (box?.height ?? 600) + 40)),
        };
    const jpg = await page.screenshot({ type: "jpeg", quality: 72, clip });
    console.log(`PREVIEW usage-${name} ${jpg.toString("base64")}`);
  }
  for (const [usage, want] of Object.entries(USAGE)) {
    for (const viewport of [
      { name: "desktop", width: 1280, height: 860 },
      { name: "ipad", width: 1180, height: 820, touch: true },
    ]) {
      const { context, page } = await openPage(
        { width: viewport.width, height: viewport.height },
        { usage, touch: Boolean(viewport.touch) },
      );
      const chip = page.locator(".rh-credits-chip");
      assert.equal((await usageLook(page)).chip, want.chip, `${usage}: the chip says ${want.chip}`);
      if (viewport.touch) await chip.tap();
      else await chip.click();
      await page.waitForTimeout(700);
      const look = await usageLook(page);
      assert.equal(
        look.background,
        "rgb(12, 12, 16)",
        `${usage}: the card is the books page's black`,
      );
      if (want.plan) assert.equal(look.plan, want.plan, `${usage}: the plan's name`);
      assert.equal(look.emith, want.emith, `${usage}: an Emith top-up only for subscribers`);
      assert.equal(look.time, want.time, `${usage}: call time only for plans with calls`);
      assert.equal(look.plans, want.plans, `${usage}: the free plan is shown the plans`);
      assert.ok(look.meters >= 1, `${usage}: at least one meter`);
      if (want.says) assert.match(look.text, want.says, `${usage}: what the free card says`);
      if (want.never) assert.doesNotMatch(look.text, want.never, `${usage}: nothing comes back`);
      assert.ok(!look.text.includes("—"), `${usage}: no bare dash`);
      assert.equal((await surfaceBox(page)).width, 320, "the card is 320 wide");
      assert.deepEqual(await colourOffenders(page), [], `${usage}: the card has no colour`);
      await usageShot(page, `${viewport.name}-${usage}`, false);
      await context.close();
    }
    for (const viewport of [
      { name: "ipad-tall", width: 820, height: 1180 },
      { name: "phone", width: 390, height: 844 },
    ]) {
      const { context, page } = await openPage(
        { width: viewport.width, height: viewport.height },
        { usage, touch: true },
      );
      await page.locator(".rh-burger").tap();
      await page.locator("dialog.rh-sheet-wrap[open]").waitFor();
      await page.locator("dialog.rh-sheet-wrap .uz-usage-row").tap();
      await page.locator(".uz-usage-inline .uz-usage").waitFor();
      await page.waitForTimeout(400);
      const look = await usageLook(page);
      assert.equal(look.background, "rgb(12, 12, 16)", `${usage}: black in the sheet too`);
      assert.equal(look.emith, want.emith, `${usage}: the sheet's Emith top-up`);
      assert.equal(look.plans, want.plans, `${usage}: the sheet's way to the plans`);
      assert.ok(!look.text.includes("—"), `${usage}: no bare dash in the sheet`);
      assert.deepEqual(await colourOffenders(page), [], `${usage}: the sheet's card has no colour`);
      await usageShot(page, `${viewport.name}-${usage}`, true);
      await context.close();
    }
  }

  // ---- An admin's switch (Dec 24 2026): ∞ or 500 beside the counter, one press each way; the
  // counter's own press still opens the card. Learners (and an admin seeing the site as a learner)
  // have no such button.
  for (const usage of ["", "uzywa", "low", "reader", "free", "start", "spent", "learnerview"]) {
    for (const width of [1180, 390]) {
      const { context, page } = await openPage({ width, height: 844 }, { usage, touch: true });
      if (width < 1024) {
        await page.locator(".rh-burger").tap();
        await page.locator("dialog.rh-sheet-wrap[open]").waitFor();
      }
      assert.equal(
        await page.locator(".uz-admin-test").count(),
        0,
        `${usage || "plain"}: no switch`,
      );
      await context.close();
    }
  }
  const adminLook = (page) =>
    page.evaluate(() => {
      const shown = (sel) => [...document.querySelectorAll(sel)].find((el) => el.offsetParent);
      const card = shown(".uz-usage");
      return {
        chip: shown(".rh-credits-chip .rh-chip-time, .uz-usage-row .rh-item-dim")
          ?.textContent.replace("·", "")
          .trim(),
        side: shown(".uz-admin-test")?.querySelector('[data-on="true"]')?.textContent,
        card: card?.innerText ?? null,
        level: card?.querySelectorAll(".uz-usage-meter")[1]?.dataset.level ?? null,
      };
    });
  /** No sideways scroll, and nothing in the bar on top of something else. */
  const barFits = (page) =>
    page.evaluate(() => {
      const boxes = [
        ...document.querySelectorAll(".rh-bar :is(.rh-logo, .rh-nav > *, .rh-actions > *)"),
      ]
        .filter((el) => el.offsetParent)
        .map((el) => ({ name: el.className || el.tagName, r: el.getBoundingClientRect() }))
        .filter((b) => b.r.width > 0);
      const bad = [];
      if (document.documentElement.scrollWidth > innerWidth) bad.push("sideways scroll");
      for (const b of boxes)
        if (b.r.left < -1 || b.r.right > innerWidth + 1) bad.push(`${b.name} leaves the screen`);
      for (let i = 0; i < boxes.length; i += 1)
        for (let j = i + 1; j < boxes.length; j += 1) {
          const [a, b] = [boxes[i].r, boxes[j].r];
          const over = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const tall = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (over > 2 && tall > 2) bad.push(`${boxes[i].name} over ${boxes[j].name} by ${over}`);
        }
      return bad;
    });
  for (const lang of ["en", "ar"]) {
    for (const viewport of [
      { name: "ipad", width: 1180, height: 820 },
      { name: "ipad-small", width: 1024, height: 768 },
      { name: "ipad-tall", width: 820, height: 1180, sheet: true },
      { name: "phone", width: 390, height: 844, sheet: true },
    ]) {
      const { context, page } = await openPage(
        { width: viewport.width, height: viewport.height },
        { usage: "admin", touch: true, lang },
      );
      const where = `${viewport.name} ${lang}`;
      const name = `${viewport.name}${lang === "ar" ? "-ar" : ""}`;
      if (viewport.sheet) {
        await page.locator(".rh-burger").tap();
        await page.locator("dialog.rh-sheet-wrap[open]").waitFor();
        await page.waitForTimeout(300);
      }
      const toggle = page.locator(".uz-admin-test:visible");
      const cards = page.locator(".uz-usage:visible");
      const open = page.locator(".rh-credits-chip:visible, .uz-usage-row:visible");
      assert.deepEqual(await barFits(page), [], `${where}: the bar fits`);
      const size = await toggle.boundingBox();
      assert.ok(size.height >= 44 && size.width >= 60, `${where}: easy to press`);
      let look = await adminLook(page);
      assert.deepEqual([look.chip, look.side], ["∞", "∞"], `${where}: no limit first`);
      await open.tap();
      await page.waitForTimeout(700);
      await usageShot(page, `admin-${name}-unlimited`, true);
      await open.tap();
      await page.waitForTimeout(500);
      assert.equal(await cards.count(), 0, `${where}: the counter closes its card`);
      // One press: 500, and the card did not open by itself.
      await toggle.tap();
      await page.waitForTimeout(300);
      look = await adminLook(page);
      assert.equal(look.side, "500", `${where}: a press turns to 500`);
      assert.equal(look.chip, lang === "ar" ? "٥٠٠" : "500", `${where}: the counter counts 500`);
      assert.equal(await cards.count(), 0, `${where}: the switch does not open the card`);
      // An answer takes its real amount; the card says what it took and cost.
      await page.evaluate(() => window.__ask(477, 0.00047693));
      await page.evaluate(() => window.__ask(3675, 0.00367404));
      await open.tap();
      await page.waitForTimeout(700);
      look = await adminLook(page);
      if (lang === "en") {
        assert.equal(look.chip, "495.8", `${where}: the counter went down`);
        for (const words of [
          "3.675 requests",
          "$0.00367",
          "4.152 requests",
          "2 answers",
          "$0.00415",
        ])
          assert.ok(look.card.includes(words), `${where}: the card says ${words}: ${look.card}`);
      }
      assert.deepEqual(await colourOffenders(page), [], `${where}: no colour`);
      assert.deepEqual(await barFits(page), [], `${where}: the bar still fits`);
      await usageShot(page, `admin-${name}-500`, true);
      // With the card open, the switch still answers, and the card follows it.
      await toggle.tap();
      await page.waitForTimeout(400);
      look = await adminLook(page);
      assert.deepEqual([look.chip, look.side], ["∞", "∞"], `${where}: back to no limit`);
      assert.ok(look.card && !look.card.includes("3.675"), `${where}: the card followed`);
      // A fresh 500; then to the very end: what a learner sees at 0, and the way back.
      await toggle.tap();
      await page.evaluate(() => window.__ask(500000, 0.5));
      await page.waitForTimeout(400);
      look = await adminLook(page);
      assert.equal(look.chip, lang === "ar" ? "٠" : "0", `${where}: nothing left`);
      assert.equal(look.level, "out", `${where}: the meter says it is used up`);
      if (viewport.name === "ipad") await usageShot(page, `admin-${name}-zero`, true);
      await toggle.tap();
      await page.waitForTimeout(200);
      assert.equal((await adminLook(page)).chip, "∞", `${where}: out of 0 with one press`);
      assert.equal(await page.evaluate(() => window.__presses), 4, `${where}: one change a press`);
      await context.close();
    }
  }

  results.push({ engine, acceptance: "passed", errors });
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify(results, null, 2));
