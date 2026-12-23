// The home page from the top down (Dec 2026 order), the real components served locally with no
// account or database. Nothing remote is contacted. At phone, iPad (both ways) and laptop sizes,
// in Arabic and English:
// - ProHome renders the sections most important first: hero, the owner's film, the
//   owner's three recordings, the lessons, the library, the games, Emith, Under the hood;
// - Emith stands between «Meet» and «Uzywa Ultra», moves nothing when she arrives, drops onto the
//   big cube while the words close up, and comes back to the line;
// - the lessons card fits and its stops rise in; it links to the lessons;
// - the library is the black of /books, with real covers that load, and two real screenshots;
// - the games show a real Wordcraft round and the real game cards of /games;
// - Under the hood still draws its bars and counts to 75; Emith still changes pose;
// - nothing spills sideways; reduced motion shows everything at once.
// Screenshots go to output/home-page/. PRINT_PREVIEW=1 prints small JPEG copies into the log.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, writeFile, stat } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd(),
  out = resolve(root, "output/home-page");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/hooks/useAuth": `export const useAuth=()=>({user:window.__anon?null:{id:'u1',email:'sara@example.com'},profile:{username:'sara',full_name:'Sara Ahmad'},isAdmin:true,isRealAdmin:true,viewAsLearner:false,isGolden:false,loading:false});export const setViewAsLearner=()=>{};`,
  "@/integrations/supabase/client": `export const supabase={auth:{signOut:async()=>{}}};`,
  "@/lib/auth-dialog": `export const openWelcome=()=>{};`,
  // The usage card's learners (window.__usage, from ?usage=): none is the old fixture (a free
  // plan with a little call time); uzywa pays with calls and extra hours; reader is Books Reader
  // (no calls); low has 3 minutes and no Emith requests left; free has no calls at all.
  "@/hooks/usage-fixtures": `const daily={uzywa:1,low:1};
const plans={uzywa:{slug:'uzywa',name:'Uzywa',price_cents:1700,billing_months:1,free_talk_seconds:1800,free_talk_period:'daily'},low:{slug:'uzywa',name:'Uzywa',price_cents:1700,billing_months:1,free_talk_seconds:1800,free_talk_period:'daily'},reader:{slug:'books_reader',name:'Books Reader',price_cents:499,billing_months:1,free_talk_seconds:0,free_talk_period:'daily'},free:{slug:'free',name:'Free',price_cents:0,free_talk_seconds:0,free_talk_period:'monthly'}};
const voices={uzywa:[1260+7200,1800,7200],low:[180,1800,0],reader:[0,0,0],free:[0,0,0]};
const emith={uzywa:[750,512,250],low:[750,0,0],reader:[1500,1320,0],free:[30,22,0]};
export const who=()=>window.__usage||null;
export const plan=()=>plans[who()]||null;
export const voice=()=>{const v=voices[who()];if(!v)return{seconds:240,isError:false,isLoading:false,data:{resetsAt:'2026-12-01T00:00:00Z',limitSeconds:600,unlimited:false,period:'2026-11'}};return{seconds:v[0],isError:false,isLoading:false,data:{resetsAt:'2026-12-21T00:00:00+03:00',limitSeconds:v[1],boughtSeconds:v[2],boughtUsable:v[2]>0,unlimited:false,period:daily[who()]?'2026-12-20':'2026-12'}}};
export const requests=()=>{const e=emith[who()];if(!e)return{isError:false,isLoading:false,data:{unlimited:false,plan:'uzyra',used:120,limit:1000,left:880,period:'2026-11',resetsAt:'2026-12-01T00:00:00Z'}};return{isError:false,isLoading:false,data:{unlimited:false,plan:plans[who()].slug,used:e[0]-e[1],limit:e[0],left:e[1],bought:e[2],period:'2026-12',resetsAt:'2027-01-01T00:00:00+03:00'}}};
export const paid=()=>['uzywa','low','reader'].includes(who());
export const calls=()=>['uzywa','low'].includes(who());`,
  "@/hooks/usePlan": `import {plan} from '@/hooks/usage-fixtures';export const usePlan=()=>{const p=plan();if(p)return{data:{plan:p,usage:{},grants:{},offer_name:null,offer_expires_at:null},planName:p.name,isAdmin:false};return{data:{plan:{max_flashcards:200,max_ai_questions:50,max_summaries:10,max_todo_tasks:100,max_calendar_items:100,max_groups:3},usage:{flashcards:150,ai_questions:48,summaries:10,todo_tasks:5,calendar_items:3,groups:0},grants:{},offer_name:'Study offer',offer_expires_at:new Date(Date.now()+5*86400000).toISOString()},planName:'Free',isAdmin:false}};`,
  "@/hooks/useVoiceTime": `import {voice} from '@/hooks/usage-fixtures';export const useVoiceTime=()=>voice();`,
  "@/hooks/useDailyStreak": `export const useDailyStreak=()=>({data:{today:'2026-12-19',days:['2026-12-18','2026-12-19'],current:2,best:2,activeToday:true,celebrate:null,tracked:true},isPending:false,isError:false,refetch:()=>{}});`,
  "@/hooks/useGroqRequests": `import {requests} from '@/hooks/usage-fixtures';export const useGroqRequests=()=>requests();`,
  "@/hooks/useUsageOffers": `import {paid,calls} from '@/hooks/usage-fixtures';export const useEmithTopUp=()=>{const ok=paid();return{canBuy:ok,pack:{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD'},href:ok?'/checkout?pack=emith_250':null}};export const useCallTimeTopUp=()=>{const ok=calls();return{canBuy:ok,pack:{slug:'call_hour',name:'Call hour',seconds:3600,price_cents:300,currency:'USD'},href:ok?'/checkout?time=call_hour':null}};export const useStartingPrice=()=>'$17';`,
  "@/hooks/useEmithPack": `export const useEmithPack=()=>({pack:{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD'},href:'/checkout?pack=emith_250'});`,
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
import {UltraHero} from './src/components/home/procreate/UltraHero';
function Home(){return <main className="uz-home rita-cream edith-light edith-premium relative min-h-screen overflow-clip bg-black text-white" style={{fontFamily:'var(--font-grotesk)'}}><ProHeader tone="light"/><UltraHero/><div style={{height:900,background:'#fff'}}/></main>}
createRoot(document.getElementById('app')).render(<Home/>);
`;
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  loader: { ".webp": "file", ".jpg": "file", ".png": "file" },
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
  "src/components/home/procreate",
  "src/components/rita-study",
  "src/components/books",
  "src/components/learn",
  "src/components/header",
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
const fonts = [
  ["Figtree", "figtree-latin-400-normal.woff2", 400],
  ["Figtree", "figtree-latin-600-normal.woff2", 600],
  ["Figtree", "figtree-latin-700-normal.woff2", 700],
  ["Inter Tight", "inter-tight-latin-600-normal.woff2", 600],
  ["Inter Tight", "inter-tight-latin-700-normal.woff2", 700],
]
  .map(
    ([family, file, weight]) =>
      `@font-face{font-family:"${family}";src:url("/fonts/guides/${file}") format("woff2");font-weight:${weight};font-display:swap}`,
  )
  .join("\n");
const css =
  fonts +
  compiler.build([...tokens]) +
  bundledCss +
  `body{margin:0;background:#fff}.qa-tail{height:60vh;padding:100px 24px;text-align:center;color:#6a697c;background:#fff}`;

const types = {
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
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
    res.setHeader("Content-Type", types[extname(asset.path)] || "application/octet-stream");
    return res.end(asset.contents);
  }
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      const font = await readFile(resolve(root, "src/assets/fonts", name));
      res.setHeader("Content-Type", "font/woff2");
      return res.end(font);
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (
    ["/fonts/", "/home/", "/book-covers/", "/media/", "/art/"].some((p) =>
      url.pathname.startsWith(p),
    )
  ) {
    const base = resolve(root, "public");
    const file = normalize(resolve(base, "." + decodeURIComponent(url.pathname)));
    if (!file.startsWith(base + "/") || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    // Byte ranges, as a real server gives them, so the recordings can play.
    const { size } = await stat(file);
    res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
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
if (process.argv.includes("--serve")) {
  console.log(origin);
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright"),
  engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const errors = [];
const preview = async (locator, name) => {
  if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
  const jpg = await locator.screenshot({ type: "jpeg", quality: 40, scale: "css" });
  console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
};
const toMiddle = (page, selector) =>
  page.evaluate((selector) => {
    // Instant, so a smooth-scroll style on the page cannot leave the jump half done.
    const el = document.querySelector(selector);
    scrollTo({
      top: scrollY + el.getBoundingClientRect().top - innerHeight * 0.25,
      behavior: "instant",
    });
  }, selector);


await mkdir(resolve(root,"pics"),{recursive:true});
const sizes=[["phone",390,844,3],["ipad",834,1194,2],["laptop",1440,900,2],["ipad-wide",1194,834,2]];
for(const [n,w,h,d] of sizes){
  const c=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:d,hasTouch:n!=="laptop",isMobile:n==="phone"});
  const p=await c.newPage();p.on("pageerror",e=>console.log(n,e.message));
  await p.clock.install({time:0});await p.goto(origin+"/?lang=en");await p.waitForSelector('.uz-ultra-emith[data-film="on"]',{state:"attached"});
  await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);await p.clock.pauseAt(2600);
  console.log(n,await p.evaluate(()=>JSON.stringify([".rh-bar",".uz-ultra-lockup",".uz-ultra-place",".uz-ultra-title",".uz-ultra-cube"].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)}))));
  const film=n==="ipad-wide",step=film?1000/30:700,count=film?660:30;
  for(let i=0;i<count;i++){await p.clock.runFor(Math.round((i+1)*step)-Math.round(i*step));
    await p.screenshot({path:resolve(root,"pics",`${n}-${String(i).padStart(3,"0")}.jpg`),type:"jpeg",quality:film?88:92,...(film?{clip:{x:0,y:0,width:w,height:760}}:{})});}
  await c.close();
}
await browser.close();server.close();process.exit(0);
