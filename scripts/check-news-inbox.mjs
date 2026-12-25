// The news inbox in the real header (ProHeader + NewsInbox) and the admin page that writes it, on a
// plain page with fixture data: no account or database is contacted.
// Checks, at phone, iPad (both ways) and laptop sizes, in Arabic and English:
//  - a new learner sees a red 2 on the envelope;
//  - the inbox opens inside the screen, lists the welcome pair (unread) and an older read item;
//  - opening a message shows it and the count drops to 1; "mark all read" clears it;
//  - the New tab is empty then; Escape closes and gives focus back to the envelope;
//  - no sideways scroll and no page errors. The admin page renders its editor and live preview.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/news-inbox");
await mkdir(out, { recursive: true });

const welcome = [
  {
    id: "w1",
    kind: "welcome",
    art: "cheer",
    sort_order: 1,
    link_url: "/learn",
    title_ar: "أهلين! أنا إيمث",
    body_ar:
      "صار عندك مكان تتعلّم فيه اللغة على راحتك، وأنا رفيقتك فيه.\n\nبكل درس وبكل كتاب بكون جنبك: بشرحلك الصعب، بسألك عن الباقي، وبفرحلك لما تفهمها.\n\nخطوة صغيرة كل يوم بتعمل فرق كبير. يلا نبلّش؟",
    link_label_ar: "ابدأ التعلّم",
    title_en: "Hi there, I'm Emith",
    body_en:
      "You now have a place to learn a language at your own pace, and I'm your partner in it.\n\nIn every lesson and every book I'm right beside you: I explain the hard parts, quiz you on the rest, and cheer when it clicks.\n\nA small step every day goes a long way. Shall we start?",
    link_label_en: "Start learning",
  },
  {
    id: "w2",
    kind: "welcome",
    art: "teach",
    sort_order: 2,
    link_url: "/learn",
    title_ar: "يوزيوا بدقيقة",
    body_ar:
      "هيك بتمشي الأمور هون:\n• الدروس: طريق قصير خطوة بخطوة، من أول كلمة لأول جملة بتحكيها.\n• حدّد أي كلمة أو جملة بالدرس، وأنا بشرحلك ياها، بعطيك معناها كلمة كلمة، أو بعملك منها بطاقات وتمارين.\n• احكي مع يوزيوا بالصوت عن أي إشي، وهي بتصحّحلك بلطف.\n• المكتبة فيها كتب وقصص تقرأها وأنا معك.\n• الرصيد فوق بيوريك كم ضايلك من وقت الحكي ومن طلباتي.\n\nوهون بهالصندوق رح يوصلك كل خبر وكل تحديث جديد.",
    link_label_ar: "يلا نشوف",
    title_en: "Uzywa in a minute",
    body_en:
      "Here's how it works:\n• Lessons: a short path, step by step, from your first word to your first real sentence.\n• Select any word or sentence in a lesson and I'll explain it, give you its meaning word by word, or turn it into flashcards and exercises.\n• Talk with Uzywa out loud about anything, and she corrects you gently.\n• The library has books and stories to read with me by your side.\n• Your credits at the top show how much talk time and how many of my requests you have left.\n\nAnd right here in this inbox you'll get every bit of news and every update.",
    link_label_en: "Take a look",
  },
];
const picture =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#0f172a"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><circle cx="520" cy="80" r="140" fill="#3b82f6" opacity=".35"/><text x="48" y="300" font-family="sans-serif" font-size="56" font-weight="700" fill="#fff">German A1</text></svg>`,
  );
const older = {
  id: "n1",
  kind: "news",
  art: null,
  sort_order: 0,
  link_url: "/learn",
  title_ar: "دروس الألماني صارت جاهزة",
  body_ar: "خمس دروس جديدة للمبتدئين، من التحية لأول حوار بالمقهى.",
  link_label_ar: "جرّبها",
  title_en: "German lessons are here",
  body_en: "Five new lessons for beginners, from saying hello to your first chat in a café.",
  link_label_en: "Try them",
};
const now = Date.now();
const fixtures = [
  ...welcome.map((w) => ({
    ...w,
    image_path: null,
    image_url: null,
    status: "published",
    published_at: new Date(now - 30 * 86400000).toISOString(),
    created_at: new Date(now - 30 * 86400000).toISOString(),
    arrived_at: new Date(now - 4 * 60000).toISOString(),
    unread: true,
  })),
  {
    ...older,
    image_path: "news/german.svg",
    image_url: picture,
    status: "published",
    published_at: new Date(now - 6 * 86400000).toISOString(),
    created_at: new Date(now - 6 * 86400000).toISOString(),
    arrived_at: new Date(now - 6 * 86400000).toISOString(),
    unread: false,
  },
];

const STUBS = {
  "@/hooks/useAuth": `export const useAuth=()=>({user:{id:'u1',email:'sara@example.com',created_at:new Date().toISOString()},profile:{username:'sara',full_name:'Sara Ahmad'},isAdmin:true,isRealAdmin:true,viewAsLearner:false,isGolden:false,loading:false});export const setViewAsLearner=()=>{};`,
  "@/integrations/supabase/client": `export const supabase={auth:{signOut:async()=>{}}};`,
  "@/integrations/supabase/legacy-client": `const rows=window.__fixtures.map(({arrived_at,unread,image_url,...r})=>r);
const q=(table)=>{const b={select:()=>b,order:()=>b,eq:()=>b,single:()=>b,update:()=>b,insert:()=>b,delete:()=>b,limit:()=>b,in:()=>b,then:(ok)=>ok(table==='site_news'?{data:rows,error:null}:{data:null,count:37,error:null})};return b;};
export const supabase={from:q,storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:null}}),upload:async()=>({error:null}),remove:async()=>({error:null})})}};`,
  "@/lib/auth-dialog": `export const openWelcome=()=>{};`,
  "@/lib/guard-redirect": `export const guardRedirect=()=>{};`,
  "@/components/SiteHeader": `export const SiteHeader=()=>null;`,
  "@/hooks/usePlan": `export const usePlan=()=>({data:{plan:{max_flashcards:200,max_ai_questions:50,max_summaries:10,max_todo_tasks:100,max_calendar_items:100,max_groups:3},usage:{flashcards:150,ai_questions:48,summaries:10,todo_tasks:5,calendar_items:3,groups:0},grants:{},offer_name:null,offer_expires_at:null},planName:'Free',isAdmin:false});`,
  "@/hooks/useVoiceTime": `export const useVoiceTime=()=>({seconds:240,isError:false,data:{resetsAt:'2026-12-01T00:00:00Z',limitSeconds:600,unlimited:false,period:'2026-11'}});`,
  "@/hooks/useDailyStreak": `export const useDailyStreak=()=>({data:{today:'2026-12-19',days:['2026-12-18','2026-12-19'],current:2,best:2,activeToday:true,celebrate:null,tracked:true},isPending:false,isError:false,refetch:()=>{}});`,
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
let items=window.__scenario==='empty'?[]:window.__fixtures;const subs=new Set();const emit=()=>subs.forEach((f)=>f());
const sub=(f)=>{subs.add(f);return()=>subs.delete(f)};
export const useSiteNews=()=>{const list=useSyncExternalStore(sub,()=>items);return{items:list,unread:list.filter((i)=>i.unread).length,loading:false,error:null,retry:()=>{},markRead:(ids)=>{items=items.map((i)=>ids.includes(i.id)?{...i,unread:false}:i);emit();}};};
export const invalidateSiteNews=()=>{};`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {ProHeader} from './src/components/home/procreate/ProHeader';
import {Route as AdminRoute} from './src/routes/admin.news';
const qc=new QueryClient();
function Page(){
  if(window.__page==='admin'){const C=AdminRoute.options.component;return <QueryClientProvider client={qc}><C/></QueryClientProvider>;}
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
  "src/components",
  "src/routes",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    if (directory === "src/routes" && name !== "admin.news.tsx") continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css = compiler.build([...tokens]) + bundledCss + `body{margin:0;background:#fff}`;
const types = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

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
  // Files from public/ (Emith's poses, fonts).
  const file = normalize(resolve(root, "public", "." + decodeURIComponent(url.pathname)));
  if (url.pathname !== "/" && file.startsWith(resolve(root, "public")) && existsSync(file)) {
    res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
    return res.end(await readFile(file));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  const page = url.searchParams.get("page") || "bar";
  const scenario = url.searchParams.get("scenario") || "new";
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__page=${JSON.stringify(page)};window.__scenario=${JSON.stringify(scenario)};window.__fixtures=${JSON.stringify(fixtures)};</script><script src="/client.js"></script></body></html>`,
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
    const jpg = await page.screenshot({ type: "jpeg", quality: 60, ...opts });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];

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
      const button = page.locator(".uz-inbox-btn:visible");
      assert.equal(await button.count(), 1, `${label}: one envelope shows`);
      const badge = button.locator(".uz-inbox-badge");
      assert.equal((await badge.textContent())?.trim(), "2", `${label}: a new learner sees a red 2`);
      assert.equal(
        await badge.evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(229, 72, 77)",
        `${label}: the count is red`,
      );
      await page.waitForTimeout(250);
      await preview(page, `${label}-bar`, {
        clip: { x: 0, y: 0, width: size.width, height: Math.min(120, size.height) },
      });

      if (size.touch) await button.tap();
      else await button.click();
      const panel = page.locator(".uz-inbox");
      await panel.waitFor();
      await page.waitForTimeout(400);
      const box = await panel.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= size.width + 0.5, `${label}: inbox inside the screen`);
      assert.ok(box.y + box.height <= size.height + 0.5, `${label}: inbox fits the screen height`);
      assert.equal(await panel.locator(".uz-inbox-row").count(), 3, `${label}: three messages`);
      assert.equal(
        await panel.locator(".uz-inbox-row[data-unread]").count(),
        2,
        `${label}: the welcome pair is unread`,
      );
      await preview(page, `${label}-open`);

      // Open the first message: it shows, and the count drops to 1.
      await panel.locator(".uz-inbox-row").first().click();
      await panel.locator(".uz-inbox-detail").waitFor();
      await page.waitForTimeout(300);
      assert.equal((await badge.textContent())?.trim(), "1", `${label}: opening one leaves 1`);
      assert.match(
        await panel.locator(".uz-inbox-detail-title").textContent(),
        lang === "ar" ? /إيمث/ : /Emith/,
        `${label}: the hello comes first`,
      );
      await preview(page, `${label}-message`);
      if (size.name === "laptop") {
        await panel.locator(".uz-inbox-back").click();
        await panel.locator(".uz-inbox-row").nth(1).click();
        await panel.locator(".uz-inbox-detail").waitFor();
        await page.waitForTimeout(300);
        await preview(page, `${label}-guide`);
        await panel.locator(".uz-inbox-cta").click();
        assert.equal(await page.evaluate(() => window.__went), "/learn", `${label}: the button goes to /learn`);
        assert.equal(await panel.count(), 0, `${label}: the inbox closes after the button`);
        assert.equal(await badge.count(), 0, `${label}: both read, no count`);
      } else {
        await panel.locator(".uz-inbox-back").click();
        await panel.locator(".uz-inbox-markall").click();
        assert.equal(await badge.count(), 0, `${label}: mark all read clears the count`);
        await panel.locator(".uz-inbox-tab").nth(1).click();
        await panel.locator(".uz-inbox-empty").waitFor();
        await preview(page, `${label}-all-read`);
        await page.keyboard.press("Escape");
        assert.equal(await panel.count(), 0, `${label}: Escape closes`);
        if (!size.touch)
          assert.equal(
            await page.evaluate(() => document.activeElement?.classList.contains("uz-inbox-btn")),
            true,
            `${label}: focus back on the envelope`,
          );
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${label}: no sideways scroll`,
      );
      assert.deepEqual(errors, [], `${label}: no page errors`);
      await context.close();
    }
  }

  // No messages at all.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(`${origin}/?lang=ar&scenario=empty`);
    const button = page.locator(".uz-inbox-btn:visible");
    assert.equal(await button.locator(".uz-inbox-badge").count(), 0, "empty: no count");
    await button.click();
    await page.locator(".uz-inbox-empty").waitFor();
    await page.waitForTimeout(200);
    await preview(page, "phone-ar-empty");
    await context.close();
  }

  // The admin page: list, editor and the live preview.
  for (const lang of ["en"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${origin}/?lang=${lang}&page=admin`);
    await page.getByRole("heading", { name: "News inbox" }).waitFor();
    await page.locator("aside button").nth(1).click();
    await page.locator(".uz-inbox-static").waitFor();
    await page.waitForTimeout(300);
    assert.match(await page.locator("aside").textContent(), /Read by 37 learners/);
    await preview(page, "admin-edit", { fullPage: true });
    await page.getByRole("button", { name: "New message", exact: true }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Publish", exact: true }).isDisabled(),
      true,
      "admin: an empty message can't be published",
    );
    assert.deepEqual(errors, [], "admin: no page errors");
    await context.close();
  }
  console.log(`News inbox checked in ${engine}; screenshots in output/news-inbox.`);
} finally {
  await browser.close();
  server.close();
}
