// The real learning home (/learn: LearnHome with the site's real top bar) on a plain page. The
// account, plan, lessons, cards and exams are fixtures: no account or database is contacted.
// Checks: every place to learn is in the menu once and opens its own page; the sheets come forward,
// one at a time, by finger and keyboard, and each opens the right page; from a tablet up everything is
// on the first screen; nothing overlaps or runs off the page from 320 to 1920 wide, in Arabic and
// English, with very long words.
//
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/check-learn-navigation.mjs [--serve]
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, relative, extname } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/learn-preview");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/hooks/useAuth": `const member={user:{id:'u1',email:'sara@example.com'},profile:{username:'sara',full_name:window.__name},loading:false};const guest={user:null,profile:null,loading:window.__who==='loading'};const extra={isAdmin:window.__who==='admin',isRealAdmin:window.__who==='admin',viewAsLearner:false,isGolden:false};export const useAuth=()=>({...(['guest','loading'].includes(window.__who)?guest:member),...extra});export const setViewAsLearner=()=>{};`,
  "@/integrations/supabase/lazy": `export const getSupabase=async()=>({auth:{signOut:async()=>{window.__loggedOut=true}}});export const getLegacySupabase=async()=>({});`,
  "@/lib/auth-dialog": `export const openWelcome=(to)=>{window.__welcome=to||true};`,
  "@/hooks/useEmithAdminTest": `export const useEmithAdminTest=()=>({show:window.__who==='admin',on:true,pending:false,toggle:()=>{}});`,
  "@/hooks/usePlan": `export const usePlan=()=>({data:{plan:{slug:'uzywa',name:'Uzywa',price_cents:1700,billing_months:1,free_talk_seconds:1800,free_talk_period:'daily'},usage:{},grants:{},offer_name:null,offer_expires_at:null},planName:'Uzywa',isAdmin:window.__who==='admin'});`,
  "@/hooks/useVoiceTime": `export const useVoiceTime=()=>({seconds:1260,isError:false,isLoading:false,data:{resetsAt:'2027-01-03T00:00:00+03:00',limitSeconds:1800,boughtSeconds:0,boughtUsable:false,unlimited:false,period:'2027-01-02'}});`,
  "@/hooks/useDailyStreak": `export const useDailyStreak=()=>({data:{today:'2027-01-02',days:['2027-01-01','2027-01-02'],current:window.__stress?1284:7,best:7,activeToday:true,celebrate:null,tracked:true},isPending:false,isError:false,refetch:()=>{}});`,
  "@/hooks/useGroqRequests": `export const useGroqRequests=()=>({isError:false,isLoading:false,data:window.__who==='admin'?{unlimited:false,plan:'admin',used:0.1,usedMilli:100,limit:500,left:499.9,bought:0,period:'test-1',resetsAt:null,test:{answers:1,costUsd:0.01,last:null}}:{unlimited:false,plan:'uzywa',used:238,limit:750,left:512,bought:0,period:'2027-01',resetsAt:'2027-02-01T00:00:00+03:00'}});`,
  "@/hooks/useUsageOffers": `export const useEmithTopUp=()=>({canBuy:false,pack:null,href:null});export const useCallTimeTopUp=()=>({canBuy:false,pack:null,href:null});export const useStartingPrice=()=>'$17';`,
  "@/hooks/useLearningLanguage": `export const VOICE_SESSION_ERROR='voice-session';const languages=[{code:'de',name_native:'Deutsch',name_ar:'الألمانية'},{code:'en',name_native:'English',name_ar:'الإنجليزية'}];export const useLearningLanguage=()=>({code:'de',language:languages[0],languages,ready:true,pending:null,error:null,setLanguage:async()=>true});`,
  "@/hooks/useLearnerLanguage": `export const useLearnerLanguage=()=>({code:window.__lang});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@/components/language/LanguageRows": `export const LanguageChooserCard=()=>null;`,
  "@/components/language/FirstLanguage": `export const FirstLanguage=()=>null;`,
  "@/components/language/AutoLearningLanguage": `export const useAutoLanguageFailed=()=>false;`,
  "@/lib/language-scope": `export const useActiveLanguage=()=>'de';export const langKey=(k)=>k;`,
  "@/components/learn/useLessonPath": `const LONG='Die Steigerung der Adjektive und der Vergleich mit Donaudampfschifffahrtsgesellschaften';const lesson=(id,state,title,in_progress=false)=>({id:String(id),state,title,title_ar:title,in_progress,level:['A1','A2','B1','B2','C1'][Math.min(4,Math.floor(id/80))]});const path=[...Array(12)].map((_,i)=>lesson(i,'done','x')).concat([lesson(12,'current',window.__stress?LONG:window.__lang==='ar'?'المفعول به مع الأكل والشرب':'Ordering food and drinks',true)],[...Array(383)].map((_,i)=>lesson(13+i,'locked','y')));const fresh=path.map((l,i)=>({...l,state:i?'locked':'current',in_progress:false,title:i?l.title:window.__lang==='ar'?'التحية والتعارف':'Hello and goodbye'}));export const useLessonPath=(on)=>on&&window.__who!=='empty'?{status:'ready',lessons:window.__who==='new'?fresh:path}:{status:'idle',lessons:null};`,
  "@/lib/use-review": `export const useStudyOverview=()=>({data:['guest','loading','new','empty'].includes(window.__who)?undefined:{due:window.__stress?100000:23}});`,
  "@tanstack/react-query": `const exams=[{id:'1',title:window.__stress?'Donaudampfschifffahrtselektrizitätenhauptbetriebswerk Pathologie':window.__lang==='ar'?'التشريح':'Anatomy',starts_at:'2027-01-06T09:00:00+03:00'}];export const useQuery=({queryKey})=>({data:queryKey[0]==='study-exams'&&!['guest','loading','new','empty'].includes(window.__who)?exams:undefined});export const useQueryClient=()=>({});export const useMutation=()=>({});`,
  "react-i18next": `export const useTranslation=()=>({t:(k)=>({'nav.settings':'Settings','cms.header.logout':'Log out','cms.header.roleAdmin':'Admin','cms.header.roleUser':'Member'}[k]||k),i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,search,params,activeOptions,onClick,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>{e.preventDefault();window.__went=to;onClick&&onClick(e)},...r},children);export const useNavigate=()=>({to})=>{window.__went=to};export const useRouter=()=>({history:{push:()=>{}}});export const useRouterState=({select})=>select({location:{pathname:'/learn'}});`,
  "@/components/StartLearningLink": `import {createElement} from 'react';export const StartLearningLink=({children,onOpen,...r})=>createElement('a',{href:'/learn','aria-current':'page',onClick:(e)=>{e.preventDefault();onOpen&&onOpen()},...r},children);`,
  "@/hooks/useSiteNews": `export const useSiteNews=()=>({items:[],unread:0,loading:false,error:null,retry:()=>{},markRead:()=>{}});export const invalidateSiteNews=()=>{};`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {LearnHome} from './src/components/learn/LearnHome';
createRoot(document.getElementById('app')).render(<LearnHome/>);
`;
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  loader: {
    ".webp": "file",
    ".jpg": "file",
    ".png": "file",
    ".svg": "file",
    ".mp4": "file",
    ".woff2": "file",
  },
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
  "src/components/learn",
  "src/components/brand",
  "src/components",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css =
  compiler.build([...tokens]).replaceAll("./assets/fonts/", "/fonts-src/") +
  bundledCss +
  `body{margin:0;background:#fff}`;

const TYPES = {
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const send = (type, body) => {
    res.setHeader("Content-Type", type);
    res.end(body);
  };
  if (url.pathname === "/client.css") return send("text/css", css);
  if (url.pathname === "/client.js")
    return send("text/javascript", result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  const asset = result.outputFiles.find(
    (f) => "/" + relative(resolve(out, "bundle"), f.path).replaceAll("\\", "/") === url.pathname,
  );
  if (asset) return send(TYPES[extname(asset.path)] ?? "application/octet-stream", asset.contents);
  // The site's public pictures and its fonts are files, not part of the bundle.
  const file = url.pathname.startsWith("/fonts-src/")
    ? "src/assets/fonts/" + url.pathname.slice(11)
    : /^\/(media|flags)\//.test(url.pathname)
      ? "public" + url.pathname
      : null;
  if (file && !file.includes("..")) {
    try {
      return send(TYPES[extname(file)] ?? "image/jpeg", await readFile(resolve(root, file)));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  const ar = url.searchParams.get("lang") === "ar";
  const who = url.searchParams.get("who") ?? "member";
  const stress = url.searchParams.has("stress");
  const name = stress ? "Maximiliane-Theodora Ahmad" : ar ? "سارة أحمد" : "Sara Ahmad";
  const tasks = ["guest", "loading", "new", "empty"].includes(who)
    ? []
    : ["2027-01-02", "2027-01-01", "2027-01-02", "2027-01-09"].map((due, i) => ({
        id: "t" + i,
        title: "Task " + i,
        due,
      }));
  send(
    "text/html; charset=utf-8",
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__who=${JSON.stringify(who)};window.__stress=${stress};window.__name=${JSON.stringify(name)};localStorage.setItem("uz-tour-strip-closed-v1","1");localStorage.setItem("rita_todo_tasks",${JSON.stringify(JSON.stringify(tasks))});</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log("Learning preview: " + origin + "/learn");
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

const PLACES = {
  "rita-conversations": "/rita-conversations",
  "rita-lessons": "/rita-lessons",
  flashcards: "/study",
  shadowing: "/shadowing",
  "lecture-lab": "/study/lectures",
  todo: "/study/todo",
  exams: "/study/exams",
  "shared-decks": "/share",
  spaces: "/spaces",
  games: "/games",
};

/** A page at a known hour (or another one), on a screen as sharp as an iPad's. */
async function open(query, width, height, hour = "14:20") {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    timezoneId: "Asia/Amman",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date(`2027-01-02T${hour}:00+03:00`));
  await page.goto(`${origin}/learn?${query}`);
  await page
    .locator('[data-learn-row="spaces"]')
    .waitFor({ timeout: 15000 })
    .catch(() => assert.fail("the page did not come up: " + errors.join("; ")));
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
  });
  return { page, errors, done: () => context.close() };
}

/** What is wrong with the page as it stands: each finding in words. */
function findings(page) {
  return page.evaluate(() => {
    const bad = [];
    const seen = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };
    const hit = (a, b) =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    if (document.documentElement.scrollWidth > innerWidth)
      bad.push("the page is wider than the screen");
    for (const el of document.querySelectorAll(".lh-menu a, .lh-edge, .lh-go"))
      if (seen(el) && el.getBoundingClientRect().height < 44)
        bad.push("too small to touch: " + el.textContent);
    for (const el of document.querySelectorAll(".lh-name, .lh-count, .lh-go"))
      if (
        seen(el) &&
        el.scrollWidth > el.clientWidth + 1 &&
        getComputedStyle(el).display !== "inline"
      )
        bad.push("cut: " + el.textContent);
    const words = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].filter((r) => r.width > 0);
    };
    // In the menu, no two words touch and none leaves its row.
    for (const row of document.querySelectorAll(".lh-menu a")) {
      const edge = row.getBoundingClientRect();
      const rects = [...row.children].map(words);
      if (rects.flat().some((r) => r.left < edge.left || r.right > edge.right))
        bad.push("runs out of the menu: " + row.textContent);
      if (rects.length > 1 && rects[0].some((a) => rects[1].some((b) => hit(a, b))))
        bad.push("touches its number: " + row.textContent);
    }
    // On the sheet in front: its top line, its title and its button keep clear of each other.
    const front = document.querySelector(".lh-sheet[data-front]");
    const edge = front.getBoundingClientRect();
    const parts = [".lh-h1, .lh-head", ".lh-title", ".lh-go", ".lh-note"]
      .map((q) => front.querySelector(q))
      .filter(Boolean)
      .map((el) => ({
        el,
        rects: el.matches(".lh-go") ? [el.getBoundingClientRect()] : words(el),
      }));
    for (const { el, rects } of parts)
      if (
        rects.some(
          (r) =>
            r.left < edge.left + 8 ||
            r.right > edge.right - 8 ||
            r.top < edge.top + 4 ||
            r.bottom > edge.bottom - 8,
        )
      )
        bad.push("runs off its sheet: " + el.textContent);
    parts.forEach((one, i) =>
      parts.slice(i + 1).forEach((two) => {
        if (one.rects.some((a) => two.rects.some((b) => hit(a, b))))
          bad.push(`"${one.el.textContent}" touches "${two.el.textContent}"`);
      }),
    );
    if (!document.querySelector("canvas.lh-lines").width) bad.push("the voice is not drawn");
    return bad;
  });
}

/** A screenshot; with PRINT_PREVIEW=1 it is also printed into the log (no artifact download). */
async function shot(page, name, options = {}) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), ...options });
  if (!process.env.PRINT_PREVIEW) return;
  const jpg = await page.screenshot({ type: "jpeg", quality: 82, ...options });
  console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
}

/** Bring a sheet to the front the way a learner does, and wait until it stands still. */
async function bring(page, id) {
  await page.locator(`[data-sheet="${id}"] .lh-edge`).click({ position: { x: 60, y: 24 } });
  await page.locator(`[data-sheet="${id}"][data-front]`).waitFor();
  await page.waitForTimeout(800);
}

const problems = [];
const expect = (name, list) => list.forEach((text) => problems.push(`${name}: ${text}`));

try {
  // The pictures: an iPad on its side (with Safari's bars, and with its tabs open), upright, a phone, a computer.
  for (const lang of ["en", "ar"])
    for (const [name, width, height, who] of [
      ["ipad", 1194, 777, "member"],
      ["ipad-tabs", 1194, 704, "admin"],
      ["ipad-upright", 834, 1100, "member"],
      ["phone", 390, 760, "member"],
      ["computer", 1440, 820, "member"],
      ["ipad-new", 1194, 777, "new"],
      ["ipad-guest", 1194, 777, "guest"],
      ["phone-guest", 390, 760, "guest"],
    ]) {
      const { page, errors, done } = await open(`lang=${lang}&who=${who}`, width, height);
      expect(`${lang} ${name}`, [...(await findings(page)), ...errors]);
      await shot(page, `${lang}-${name}`, { fullPage: width < 740 });
      const places = await page
        .locator("[data-learn-row]")
        .evaluateAll((links) =>
          Object.fromEntries(links.map((a) => [a.dataset.learnRow, a.getAttribute("href")])),
        );
      assert.deepEqual(places, PLACES, "every place, once, with its own page");
      const bottom = await page
        .locator(width < 740 ? ".lh-stack" : ".lh-menu a, .lh-stack")
        .evaluateAll((els) => Math.max(...els.map((el) => el.getBoundingClientRect().bottom)));
      if (bottom > height)
        expect(`${lang} ${name}`, [`the first screen ends at ${bottom}, below ${height}`]);
      const sheets = { member: 3, admin: 3, new: 2, guest: 2 }[who];
      assert.equal(await page.locator(".lh-sheet").count(), sheets);
      if (who === "member") {
        for (const id of ["lesson", "today"]) {
          await bring(page, id);
          expect(`${lang} ${name} ${id}`, await findings(page));
          if (name === "ipad" || (name === "phone" && lang === "en"))
            await shot(page, `${lang}-${name}-${id}`);
        }
      }
      await done();
    }

  // Long words, a long name and big numbers, from the narrowest phone to a wide computer.
  for (const lang of ["en", "ar"])
    for (const width of [320, 360, 390, 640, 744, 768, 834, 1024, 1080, 1180, 1280, 1440, 1920]) {
      const { page, errors, done } = await open(`lang=${lang}&who=admin&stress=1`, width, 800);
      for (const id of ["talk", "lesson", "today"]) {
        if (id !== "talk") await bring(page, id);
        expect(`${lang} stress ${width} ${id}`, await findings(page));
        if ([320, 744].includes(width) && id === "lesson")
          await shot(page, `${lang}-stress-${width}`, { fullPage: true });
      }
      expect(`${lang} stress ${width}`, errors);
      await done();
    }

  // What each sheet says and opens, and that only the one in front can be reached.
  {
    const { page, done } = await open("lang=en&who=member", 1194, 777, "20:10");
    assert.equal(await page.locator(".lh-h1").innerText(), "Good evening, Sara.");
    assert.equal(await page.locator("h1").count(), 1);
    const counts = await page
      .locator(".lh-count")
      .evaluateAll((els) => els.map((el) => [el.textContent, el.getAttribute("aria-label")]));
    assert.deepEqual(counts, [
      ["23", "23 due"],
      ["3", "3 for today"],
      ["4 days", "Anatomy, 4 days"],
    ]);
    for (const [id, title, to] of [
      ["talk", "Talk with\nUzywa.", "/rita-conversations"],
      ["lesson", "Ordering food and drinks", "/rita-lessons"],
      ["today", "23 cards\nto review.", "/study"],
    ]) {
      if (id !== "talk") await bring(page, id);
      const sheet = page.locator(`[data-sheet="${id}"]`);
      assert.equal(await sheet.locator(".lh-title").innerText(), title);
      assert.equal(await page.locator(".lh-body:not([inert])").count(), 1);
      // Anywhere on the sheet, not only on its button.
      const box = await sheet.boundingBox();
      await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.6);
      assert.equal(await page.evaluate(() => window.__went), to);
    }
    await bring(page, "talk");
    await page.locator('[data-sheet="today"] .lh-edge').focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-sheet="today"][data-front]').waitFor();
    await done();
  }
  // The voice moves while its sheet is in front, and rests when it is not.
  {
    const { page, done } = await open("lang=en", 1194, 777);
    const look = () =>
      page.locator("canvas.lh-lines").evaluate((el) => el.toDataURL().slice(-4000));
    await page.clock.resume();
    const first = await look();
    await page.waitForTimeout(400);
    assert.notEqual(await look(), first, "the voice moves");
    await bring(page, "lesson");
    const rest = await look();
    await page.waitForTimeout(300);
    assert.equal(await look(), rest, "the voice rests behind another sheet");
    await done();
  }
  {
    const { page, done } = await open("lang=en&who=admin", 1194, 777);
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.waitForTimeout(500);
    const panel = await page.locator(".uz-mp-box:visible").first().boundingBox();
    assert.ok(panel && panel.x >= 0 && panel.x + panel.width <= 1194, "the account menu fits");
    await shot(page, "account-menu");
    await done();
  }
  {
    const { page, done } = await open("lang=en&who=guest", 1194, 777);
    assert.equal(await page.locator(".lh-h1").innerText(), "Talk, learn and practise.");
    await done();
  }
  {
    // Until the sign-in is known nothing is said, so the heading never changes before your eyes.
    const { page, done } = await open("lang=en&who=loading", 1194, 777);
    assert.equal(await page.locator(".lh-h1").evaluate((el) => getComputedStyle(el).opacity), "0");
    await done();
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length) console.log("PROBLEMS\n" + problems.join("\n"));
assert.equal(problems.length, 0, `${problems.length} problems on the learning home`);
console.log(`Learning home: all checks pass (${engine})`);
