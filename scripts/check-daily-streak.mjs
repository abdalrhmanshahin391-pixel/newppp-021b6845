// The daily streak (السلسلة اليومية) in the real header (ProHeader + StreakBadge), its sheet and the
// "your streak went up" pop-up, on a plain page with fixture data: no account or database is
// contacted. Checks, at phone, iPad and laptop sizes, in Arabic and English:
//  - the pop-up opens by itself on the day's first visit, says "2 days in a row", fits the
//    screen, closes with its button and does not come back on a reload the same day;
//  - the flame and its count show in the bar (lit, 2); tapping it opens the sheet with the
//    personal best and the month calendar: December has its two learning days joined as one
//    pill, today is ringed, the next month is off and the one before shows November's days;
//  - Escape closes the sheet; an unlit streak (0) shows a grey flame;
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
const out = resolve(root, "output/daily-streak");
await mkdir(out, { recursive: true });

const days = ["2026-11-11", "2026-11-13", "2026-11-14", "2026-12-18", "2026-12-19"];
const SCENARIOS = {
  party: {
    today: "2026-12-19",
    days,
    current: 2,
    best: 2,
    activeToday: true,
    celebrate: { kind: "up", previous: 1, current: 2, record: false, lost: 0 },
    tracked: true,
  },
  record: {
    today: "2026-12-19",
    days: [
      ...days.slice(0, 3),
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      ...days.slice(3),
    ],
    current: 7,
    best: 7,
    activeToday: true,
    celebrate: { kind: "up", previous: 6, current: 7, record: true, lost: 0 },
    tracked: true,
  },
  back: {
    today: "2026-12-19",
    days: [...days.slice(0, 3), "2026-12-19"],
    current: 1,
    best: 2,
    activeToday: true,
    celebrate: { kind: "restart", previous: 0, current: 1, record: false, lost: 2 },
    tracked: true,
  },
  out: {
    today: "2026-12-21",
    days,
    current: 0,
    best: 2,
    activeToday: false,
    celebrate: null,
    tracked: true,
  },
};

const STUBS = {
  "@/hooks/useAuth": `export const useAuth=()=>({user:{id:'u1',email:'sara@example.com',created_at:new Date().toISOString()},profile:{username:'sara',full_name:'Sara Ahmad'},isAdmin:true,isRealAdmin:true,viewAsLearner:false,isGolden:false,loading:false});export const setViewAsLearner=()=>{};`,
  "@/integrations/supabase/client": `export const supabase={auth:{signOut:async()=>{}}};`,
  "@/integrations/supabase/legacy-client": `const rows=[];
const q=(table)=>{const b={select:()=>b,order:()=>b,eq:()=>b,single:()=>b,update:()=>b,insert:()=>b,delete:()=>b,limit:()=>b,in:()=>b,then:(ok)=>ok(table==='site_news'?{data:rows,error:null}:{data:null,count:37,error:null})};return b;};
export const supabase={from:q,storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:null}}),upload:async()=>({error:null}),remove:async()=>({error:null})})}};`,
  "@/lib/auth-dialog": `export const openWelcome=()=>{};`,
  "@/lib/guard-redirect": `export const guardRedirect=()=>{};`,
  "@/components/SiteHeader": `export const SiteHeader=()=>null;`,
  "@/hooks/usePlan": `export const usePlan=()=>({data:{plan:{max_flashcards:200,max_ai_questions:50,max_summaries:10,max_todo_tasks:100,max_calendar_items:100,max_groups:3},usage:{flashcards:150,ai_questions:48,summaries:10,todo_tasks:5,calendar_items:3,groups:0},grants:{},offer_name:null,offer_expires_at:null},planName:'Free',isAdmin:false});`,
  "@/hooks/useVoiceTime": `export const useVoiceTime=()=>({seconds:240,isError:false,data:{resetsAt:'2026-12-01T00:00:00Z',limitSeconds:600,unlimited:false,period:'2026-11'}});`,
  "@/hooks/useDailyStreak": `import {useSyncExternalStore} from 'react';
const subs=new Set();const sub=(f)=>{subs.add(f);return()=>subs.delete(f)};
export const useDailyStreak=()=>{const data=useSyncExternalStore(sub,()=>window.__streak);return{data,isPending:!data,isError:false,refetch:()=>{}}};`,
  "@/hooks/useGroqRequests": `export const useGroqRequests=()=>({isError:false,data:{unlimited:false,plan:'uzyra',used:120,limit:1000,left:880,period:'2026-11',resetsAt:'2026-12-01T00:00:00Z'}});`,
  "@/hooks/useEmithPack": `export const useEmithPack=()=>({pack:{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD'},href:'/checkout?pack=emith_250'});`,
  "@/hooks/useEmithAdminTest": `export const useEmithAdminTest=()=>({show:false,on:false,pending:false,toggle:()=>{}});`,
  "@/hooks/useUsageOffers": `export const useEmithTopUp=()=>({canBuy:false,pack:null,href:null});export const useCallTimeTopUp=()=>({canBuy:false,pack:null,href:null});export const useStartingPrice=()=>'$17';`,
  "@/hooks/useLearningLanguage": `export const VOICE_SESSION_ERROR='voice-session';
const languages=[{code:'en',name_native:'English',name_ar:'الإنجليزية'},{code:'de',name_native:'Deutsch',name_ar:'الألمانية'}];
export const useLearningLanguage=()=>({code:'en',language:languages[0],languages,ready:true,pending:null,error:null,setLanguage:async()=>true});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@/lib/avatars": `export const avatarTone=()=>'#5b6b8c';export const useAvatarUrl=()=>null;`,
  "react-i18next": `export const useTranslation=()=>({t:(k)=>({'nav.settings':'Settings','cms.header.logout':'Log out','cms.header.roleAdmin':'Admin','cms.header.roleUser':'Member'}[k]||k),i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,search,onClick,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>{e.preventDefault();onClick&&onClick(e)},...r},children);export const useNavigate=()=>()=>{};export const useRouter=()=>({history:{push:(p)=>{window.__went=p}}});export const useRouterState=({select})=>select({location:{pathname:'/learn'}});export const createFileRoute=()=>(o)=>({options:o});`,
  "@/components/StartLearningLink": `import {createElement} from 'react';export const StartLearningLink=({children,...r})=>createElement('a',{href:'/start',...r},children);`,
  "@/components/InstallAppButton": `export const InstallAppButton=()=>null;`,
  "@/hooks/useSiteNews": `import {useSyncExternalStore} from 'react';
let items=[];const subs=new Set();const emit=()=>subs.forEach((f)=>f());
const sub=(f)=>{subs.add(f);return()=>subs.delete(f)};
export const useSiteNews=()=>{const list=useSyncExternalStore(sub,()=>items);return{items:list,unread:0,loading:false,error:null,retry:()=>{},markRead:()=>{}};};
export const invalidateSiteNews=()=>{};`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {ProHeader} from './src/components/home/procreate/ProHeader';
function Page(){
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
  "src/components/streak",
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
  const file = normalize(resolve(root, "public", "." + decodeURIComponent(url.pathname)));
  if (url.pathname !== "/" && file.startsWith(resolve(root, "public")) && existsSync(file)) {
    res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
    return res.end(await readFile(file));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  const streak = SCENARIOS[url.searchParams.get("scenario") || "party"];
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__streak=${JSON.stringify(streak)};</script><script src="/client.js"></script></body></html>`,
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
    const jpg = await page.screenshot({ type: "jpeg", quality: 62, ...opts });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "small-phone", width: 360, height: 700, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];
const inside = (box, size, label) => {
  assert.ok(box, `${label}: has a box`);
  assert.ok(box.x >= -0.5 && box.x + box.width <= size.width + 0.5, `${label}: inside the width`);
  assert.ok(
    box.y >= -0.5 && box.y + box.height <= size.height + 0.5,
    `${label}: inside the height`,
  );
};

try {
  for (const size of SIZES) {
    for (const lang of ["ar", "en"]) {
      const label = `${size.name}-${lang}`;
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch && size.width < 800,
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const press = (locator) => (size.touch ? locator.tap() : locator.click());

      // 1. The day's first visit: the pop-up opens by itself.
      await page.goto(`${origin}/?lang=${lang}&scenario=party`);
      const party = page.locator("dialog.uz-streak-cel[open]");
      await party.waitFor({ timeout: 8000 });
      await page.waitForTimeout(2000); // the flame, the number and the week have played
      const card = party.locator(".uzc-card");
      inside(await card.boundingBox(), size, `${label} pop-up`);
      assert.match(
        await party.locator(".uzc-title").textContent(),
        lang === "ar" ? /يومين على التوالي/ : /2 days in a row/,
        `${label}: the pop-up says two days in a row`,
      );
      assert.equal(
        (await party.locator(".uzc-roll").getAttribute("data-rolled")) !== null,
        true,
        `${label}: the number has rolled to today's`,
      );
      assert.equal(
        await party.locator(".uzc-week li[data-active]").count(),
        2,
        `${label}: yesterday and today are lit in the week`,
      );
      await preview(page, `${label}-popup`);
      await press(party.locator(".uzc-go"));
      await page.waitForTimeout(400);
      assert.equal(
        await page.locator("dialog.uz-streak-cel").count(),
        0,
        `${label}: the button closes it`,
      );

      // The same day again: no second pop-up.
      await page.reload();
      await page.locator(".rh-bar").waitFor();
      await page.waitForTimeout(2200);
      assert.equal(await page.locator("dialog.uz-streak-cel").count(), 0, `${label}: once a day`);

      // 2. The flame in the bar.
      const badge = page.locator(".uz-streak-btn:visible");
      assert.equal(await badge.count(), 1, `${label}: one flame shows`);
      assert.equal((await badge.textContent())?.trim(), "2", `${label}: the count is 2`);
      assert.equal(await badge.getAttribute("data-lit"), "true", `${label}: the flame is lit`);
      await preview(page, `${label}-bar`, {
        clip: { x: 0, y: 0, width: size.width, height: Math.min(110, size.height) },
      });

      // Everything in the bar stays on screen (the flame makes the phone bar fuller).
      const spill = await page.evaluate(() =>
        [...document.querySelectorAll(".rh-bar .rh-logo, .rh-bar .rh-actions > *")]
          .filter((el) => el.getBoundingClientRect().width > 0)
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < -0.5 || r.right > innerWidth + 0.5;
          })
          .map((el) => el.className || el.tagName),
      );
      assert.deepEqual(spill, [], `${label}: the whole bar fits the screen`);

      // 3. Tapping it opens the sheet.
      await press(badge);
      const sheet = page.locator("dialog.uz-streak-sheet[open]");
      await sheet.waitFor();
      await page.waitForTimeout(700);
      inside(await sheet.locator(".uzs-panel").boundingBox(), size, `${label} sheet`);
      assert.equal(
        (await sheet.locator(".uzs-now-num").textContent())?.trim(),
        "2",
        `${label}: streak 2`,
      );
      assert.equal(
        (await sheet.locator(".uzs-best-num").textContent())?.trim(),
        "2",
        `${label}: best 2`,
      );
      assert.match(
        await sheet.locator(".uzs-month-name").textContent(),
        lang === "ar" ? /ديسمبر 2026/ : /December 2026/,
        `${label}: this month`,
      );
      assert.equal(
        await sheet.locator("td[data-active]").count(),
        2,
        `${label}: two days in December`,
      );
      assert.equal(
        await sheet.locator("td[data-join-after]").count(),
        1,
        `${label}: joined as a pill`,
      );
      assert.equal(await sheet.locator("td[data-today]").count(), 1, `${label}: today ringed`);
      const [prev, next] = await sheet.locator(".uzs-nav button").all();
      assert.equal(await next.isDisabled(), true, `${label}: no next month`);
      await preview(page, `${label}-sheet`);
      await press(prev);
      await page.waitForTimeout(400);
      assert.match(
        await sheet.locator(".uzs-month-name").textContent(),
        lang === "ar" ? /نوفمبر 2026/ : /November 2026/,
        `${label}: last month`,
      );
      assert.equal(
        await sheet.locator("td[data-active]").count(),
        3,
        `${label}: three days in November`,
      );
      assert.equal(
        await prev.isDisabled(),
        true,
        `${label}: nothing before the first learning day`,
      );
      if (size.name === "phone" || size.name === "laptop") await preview(page, `${label}-november`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      assert.equal(
        await page.locator("dialog.uz-streak-sheet").count(),
        0,
        `${label}: Escape closes`,
      );
      if (!size.touch)
        assert.equal(
          await page.evaluate(() => document.activeElement?.classList.contains("uz-streak-btn")),
          true,
          `${label}: focus back on the flame`,
        );

      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${label}: no sideways scroll`,
      );
      assert.deepEqual(errors, [], `${label}: no page errors`);
      await context.close();
    }
  }

  // An unlit streak: grey flame and 0, no pop-up.
  for (const lang of ["ar", "en"]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto(`${origin}/?lang=${lang}&scenario=out`);
    const badge = page.locator(".uz-streak-btn:visible");
    await badge.waitFor();
    assert.equal((await badge.textContent())?.trim(), "0", `out-${lang}: 0`);
    assert.equal(await badge.getAttribute("data-lit"), null, `out-${lang}: not lit`);
    assert.equal(await badge.locator(".uz-flame.is-out").count(), 1, `out-${lang}: grey flame`);
    await badge.tap();
    await page.locator("dialog.uz-streak-sheet[open]").waitFor();
    await page.waitForTimeout(700);
    await preview(page, `out-phone-${lang}-sheet`);
    assert.equal(await page.locator("dialog.uz-streak-cel").count(), 0, `out-${lang}: no pop-up`);
    await context.close();
  }

  // The other pop-ups: a week and a new personal best, and coming back after a gap.
  for (const [scenario, lang, pattern] of [
    ["record", "ar", /7 أيام على التوالي/],
    ["record", "en", /7 days in a row/],
    ["back", "ar", /سلسلة جديدة/],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto(`${origin}/?lang=${lang}&scenario=${scenario}`);
    const party = page.locator("dialog.uz-streak-cel[open]");
    await party.waitFor({ timeout: 8000 });
    await page.waitForTimeout(2200);
    assert.match(
      await party.locator(".uzc-title").textContent(),
      pattern,
      `${scenario}-${lang}: title`,
    );
    if (scenario === "record")
      assert.equal(
        await party.locator(".uzc-record").count(),
        1,
        `${scenario}-${lang}: new best badge`,
      );
    await preview(page, `phone-${lang}-popup-${scenario}`);
    await context.close();
  }

  // Reduced motion: the pop-up shows its last frame at once.
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(`${origin}/?lang=ar&scenario=party`);
    const party = page.locator("dialog.uz-streak-cel[open]");
    await party.waitFor({ timeout: 8000 });
    await page.waitForTimeout(200);
    assert.notEqual(
      await party.locator(".uzc-roll").getAttribute("data-rolled"),
      null,
      "reduced: rolled at once",
    );
    await preview(page, "phone-ar-popup-reduced");
    await context.close();
  }
  console.log(`Daily streak checked in ${engine}; screenshots in output/daily-streak.`);
} finally {
  await browser.close();
  server.close();
}
