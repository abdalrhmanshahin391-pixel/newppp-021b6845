// «Your language» for a learner who speaks neither Arabic nor English, with the real pages in a real
// browser at phone and iPad sizes: Hindi and then Mexican Spanish are picked in Settings (search,
// keyboard, kept after a reload), a words stop and a study lesson then read in that language with
// the taught German as it was, nothing in Arabic is ever on the page, the place shows as loading
// while the first group is on its way, and the rest is asked for at the third word. An Arabic
// learner asks for no translation at all; Urdu reads from the right. The translations are made up
// here (units.ts decides which texts they are); no account, database or AI is contacted.
// PRINT_PREVIEW=1 prints small JPEG copies into the log.
//   node scripts/check-learner-languages.mjs
import assert from "node:assert/strict";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";

const root = process.cwd();
const out = resolve(root, "output/learner-languages");
await mkdir(out, { recursive: true });

// The first German lesson and the first words stop, as they are on the site.
const sql = await readFile(
  resolve(root, "supabase/migrations/20261212200000_german_a1_lessons_stops_study.sql"),
  "utf8",
);
const [lessons, stops, guides] = [...sql.matchAll(/\$json\$([\s\S]*?)\$json\$/g)].map((part) =>
  JSON.parse(part[1]),
);
const taught = lessons.find(({ lesson }) => lesson.title.startsWith("A1-U01-S1 "));
const guide = guides.find((item) => item.code === "a1-u01-s1");
const stop = stops.find((item) => item.type === "words" && item.title.startsWith("A1-U01-W1 "));
assert.ok(taught && guide && stop?.words.length > 5, "the lesson and the words stop");
const WORDS = stop.words;

const DATA = {
  words: { words: WORDS, sentences: stop.sentences, title: stop.title },
  study: {
    content: taught.content,
    study: {
      lesson: {
        id: "study-lesson",
        title: taught.lesson.title,
        title_ar: taught.lesson.title_ar,
        topic: taught.lesson.topic,
        taught: "de",
        objectives: [],
      },
      guide: {
        id: "study-guide",
        title: guide.title,
        version: 1,
        content: guide.content,
        content_en: null,
        learner_path: "",
        allow_download: false,
      },
      preview: false,
    },
  },
  settings: {},
  first: {},
  path: {},
  control: {},
  admin: {},
};

const language = (code, name_en, name_native, name_ar, sort) => ({
  code,
  name_en,
  name_native,
  name_ar,
  sort,
  direction: "ltr",
  speech_code: code,
  flag_country: code === "en" ? "gb" : code,
  voice_enabled: false,
  enabled: true,
});
const LANGUAGES = [
  language("en", "English", "English", "الإنجليزية", 10),
  language("de", "German", "Deutsch", "الألمانية", 20),
  language("es", "Spanish", "Español", "الإسبانية", 30),
];

/** What a made-up translation says; the taught words of the text stay in it, as in a real one. */
const SAYS = { hi: "अनुवाद", "es-mx": "Traducción", ur: "ترجمہ" };

const FIXTURES = {
  "@tanstack/react-start": `export const useServerFn=f=>f;export const createServerFn=()=>{const c={middleware:()=>c,inputValidator:()=>c,validator:()=>c,handler:()=>async()=>null};return c;};export const createMiddleware=()=>{const c={server:()=>c,client:()=>c,middleware:()=>c};return c;};export const createIsomorphicFn=()=>({client:f=>({server:()=>f}),server:()=>({client:f=>f})});`,
  // The translation endpoint: the same choice of texts as the server's, words made up, 1.2 seconds.
  "translate.functions": `
import {exerciseUnits,guideDoc,questionsDoc,wordsDoc} from '@/lib/translate/units';
import {taughtWords} from '@/lib/translate/prompt';
const SAYS=${JSON.stringify(SAYS)};
const numbers=new Map();
window.__asked=[];
export const translateSite=async({data})=>{
 window.__asked.push({kind:data.kind,step:data.step,lang:data.lang});
 await new Promise(done=>setTimeout(done,1200));
 const d=window.__data;
 const doc=data.kind==='guide'?guideDoc(d.study.guide.content,d.study.guide.content_en)
  :data.kind==='words'?wordsDoc(d.words,d.sentences)
  :data.kind==='exercises'?questionsDoc(exerciseUnits(d.content)):{first:[],rest:[]};
 const seen=data.seen?new Set(data.seen):null;
 if(data.kind==='exercises'&&!seen)return {texts:{},missing:0};
 const units=(data.step==='first'?doc.first:[...doc.first,...doc.rest]).filter(unit=>!seen||seen.has(unit.ar));
 const texts={};
 for(const unit of units){
  if(!numbers.has(unit.id))numbers.set(unit.id,numbers.size+1);
  texts[unit.id]=[SAYS[data.lang],numbers.get(unit.id),...taughtWords(unit.ar)].join(' ');
 }
 return {texts,missing:0};
};`,
  "@/integrations/supabase/legacy-client": `
const rows=()=>({rita_path_items:{title:window.__data.title,language:'de'},
 rita_path_words:{words:window.__data.words,sentences:window.__data.sentences,exercises:['meaning','reverse'],version:'v1'}});
const chain=table=>{const c=new Proxy({},{get:(_,k)=>k==='then'?undefined:k==='maybeSingle'||k==='single'?async()=>({data:rows()[table]??null,error:null}):()=>c});return c;};
export const supabase={from:chain,rpc:async()=>({data:null,error:null}),
 auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};`,
  "@/lib/study/study-time.functions": `export const saveStudyTime=async()=>({seconds:0,done:false});`,
  // The server's lesson engine, run in the page on the real content.
  "@/lib/rita-lesson-run.functions": `
import {parseLessonContent,lessonForLearner,findItem} from '@/lib/rita-lesson-content';
import {initialState,stepOf} from '@/lib/rita-lesson-engine';
import {applyAnswer,applyClientEvent,newSeed,runStatusOf} from '@/lib/rita-lesson-run';
let content,state,id=0;
const wait=()=>new Promise(done=>setTimeout(done,40));
const view=()=>({run_id:'run-'+id,step:stepOf(content,state),status:runStatusOf(state),title:'',title_ar:'',estimated_minutes:5,section_count:content.sections.length,intro_ar:'',intro_en:'',language:content.language});
window.__answer=()=>{const item=stepOf(content,state).item;return item&&findItem(content,item.id).item.answer;};
export const startLessonRun=async({data})=>{await wait();
 if(!state||data.restart||runStatusOf(state)!=='active'){id++;content=lessonForLearner(parseLessonContent(window.__data.content),data.learner);state=initialState(content,newSeed());}
 return {available:true,...view()};};
export const sendLessonEvent=async({data})=>{await wait();const next=applyClientEvent(content,state,data.event,data.revision);
 state=next.state;(window.__events??=[]).push(data.event.type+(next.ok?'':'!'+next.reason));return {...view(),accepted:next.ok};};
export const answerLessonItem=async({data})=>{await wait();const next=applyAnswer(content,state,{item_id:data.itemId,revision:data.revision,response:data.response,channel:data.channel});
 state=next.state;return {...view(),accepted:next.ok};};`,
  "@/integrations/supabase/lazy": `import {supabase} from '@/integrations/supabase/legacy-client';export const getLegacySupabase=async()=>supabase;export const getSupabase=async()=>supabase;export const preloadSupabase=()=>{};`,
  "@/hooks/useAuth": `const user=window.__made?{id:'u1',created_at:new Date(Date.now()-window.__made*36e5).toISOString()}:null;
export const useAuth=()=>({user,profile:null,session:null,loading:false,isAdmin:false,signOut:async()=>{}});
export const refreshAuthProfile=async()=>{},setViewAsLearner=()=>{};`,
  "@/hooks/useServiceAccess": `export const useServiceAccess=()=>({loading:false,locked:false,data:null});`,
  "@/hooks/useLearningLanguage": `
const all=${JSON.stringify(LANGUAGES)};
export const LANGUAGES_QUERY_KEY=['learning-languages'];export const VOICE_SESSION_ERROR='voice-session-active';
export const useLanguageRegistry=()=>({all,enabled:all,fromDb:true,isLoading:false,refetch(){}});
export const useLearningLanguage=()=>({code:'de',language:all[1],languages:all,pending:null,error:null,ready:true,needsChoice:false,setLanguage:async()=>true});`,
  "word-voice": `export const freeVoiceOf=()=>null,prepareWord=()=>{},sayWord=async()=>{},stopWordVoice=()=>{};`,
  "@/components/rita-lessons/LessonCardSave": `export const LessonCardSave=()=>null;`,
};

const entry = `
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {setLanguageScope} from '@/lib/language-scope';
import {StudyPage} from '@/components/rita-study/StudyPage';
import {PathWordsPage} from '@/components/rita-lessons/words-page/PathWordsPage';
import {LanguageSettings} from '@/components/settings/LanguageSettings';
import {LanguageMenu} from '@/components/language/LanguageMenu';
import {FirstLanguage} from '@/components/language/FirstLanguage';
import {OwnLanguageHint} from '@/components/language/OwnLanguageHint';
import {ExplanationLanguageControl} from '@/components/rita/ExplanationLanguageControl';
import {LessonTranslations} from '@/components/admin/LessonTranslations';
import {lessonTranslationsProblem,readLessonTranslations} from '@/lib/lesson-translations-admin';
import '@/components/settings/settings.css';
import '@/components/rita/free-talk.css';
setLanguageScope({active:'de',legacy:'en'});
// The site itself is always in English.
i18n.use(initReactI18next).init({lng:window.__ui||'en',fallbackLng:'en',resources:{en:{translation:{}}},interpolation:{escapeValue:false}});
const kind=window.__kind,d=window.__data;
const Settings=()=>{const [open,setOpen]=useState(false);return <div className="settings-page rita-app"><div className="settings-wrap" style={{paddingTop:24}}>
 <div id="bar" style={{display:'flex',justifyContent:'flex-end'}}><LanguageMenu open={open} onOpenChange={setOpen}/></div>
 <main className="settings-content"><h1>Languages</h1><LanguageSettings lang="en"/></main></div></div>;};
const Control=()=><div style={{padding:16,maxWidth:420}}><ExplanationLanguageControl live={false}/><div style={{height:24}}/><ExplanationLanguageControl live={false} variant="segmented"/></div>;
let settings={enabled:true,dailyUsd:2,todayUsd:0.0312,monthUsd:1.27,languages:[{code:'hi',texts:1240},{code:'es-mx',texts:310}]};
const answer=async()=>window.__noTables?{ok:false,message:lessonTranslationsProblem({message:'Could not find the function public.translation_admin_read without parameters in the schema cache'})}:{ok:true,view:readLessonTranslations(settings)};
const saveSettings=async next=>{window.__saved=next;settings={...settings,...next};return answer();};
const PAGES={words:()=><PathWordsPage itemId="stop"/>,study:()=><StudyPage data={d.study}/>,settings:Settings,control:Control,
 first:()=><main style={{padding:20}}><h1>Start learning</h1><FirstLanguage/></main>,path:()=><main style={{padding:20}}><h1>Lessons</h1><OwnLanguageHint/></main>,
 admin:()=><LessonTranslations read={answer} save={saveSettings}/>};
const r=createRootRoute({component:()=><Outlet/>,notFoundComponent:()=><p>left the page</p>});
const p=createRoute({getParentRoute:()=>r,path:'/preview',component:PAGES[kind]});
const router=createRouter({routeTree:r.addChildren([p])});
createRoot(document.getElementById('app')).render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router}/></QueryClientProvider>);
`;

const fixtureNames = Object.keys(FIXTURES).map((name) => name.replace(/[/@.-]/g, "\\$&"));
const src = (path) => resolve(root, "src", path.replace(/^@\//, ""));
const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  jsx: "automatic",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "node:*"],
  loader: { ".png": "dataurl", ".webp": "dataurl", ".svg": "dataurl", ".woff2": "dataurl" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "import.meta.env": '{"DEV":false,"PROD":true,"SSR":false}',
  },
  plugins: [
    {
      name: "offline",
      setup(b) {
        b.onResolve({ filter: new RegExp(`^(${fixtureNames.join("|")})$`) }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onResolve({ filter: /LessonCardSave$/ }, () => ({
          path: "@/components/rita-lessons/LessonCardSave",
          namespace: "fixture",
        }));
        // The voices have their own check (check-shadowing.mjs), with a server that can send sound.
        b.onResolve({ filter: /\/word-voice$/ }, () => ({
          path: "word-voice",
          namespace: "fixture",
        }));
        b.onResolve({ filter: /\/translate\.functions$/ }, () => ({
          path: "translate.functions",
          namespace: "fixture",
        }));
        // Server functions answer nothing: only their names are kept.
        b.onResolve({ filter: /\.(functions|server)$/ }, (args) => ({
          path: args.path.startsWith("@/") ? src(args.path) : resolve(args.resolveDir, args.path),
          namespace: "server",
        }));
        // Workers and files asked for by address are not needed on these pages.
        b.onResolve({ filter: /\?(url|worker|raw)$/ }, (args) => ({
          path: args.path,
          namespace: "address",
        }));
        b.onLoad({ filter: /.*/, namespace: "address" }, () => ({
          contents: 'export default "";',
          loader: "js",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: FIXTURES[args.path],
          loader: "tsx",
          resolveDir: root,
        }));
        b.onLoad({ filter: /.*/, namespace: "server" }, async (args) => {
          const text = await readFile(`${args.path}.ts`, "utf8").catch(() =>
            readFile(`${args.path}.tsx`, "utf8"),
          );
          const names = new Set(
            [...text.matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map(
              (m) => m[1],
            ),
          );
          for (const [, list] of text.matchAll(/^export \{([^}]+)\}/gm))
            for (const name of list.split(",")) {
              const clean = name
                .trim()
                .split(/\s+as\s+/)
                .pop();
              if (clean && !clean.startsWith("type ")) names.add(clean);
            }
          return {
            contents: [...names].map((name) => `export const ${name}=async()=>null;`).join("\n"),
            loader: "js",
          };
        });
      },
    },
  ],
});

const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const tokens = new Set();
for (const directory of [
  "src/components/rita-study",
  "src/components/rita",
  "src/components/rita-lessons",
  "src/components/rita-lessons/words-page",
  "src/components/language",
  "src/components/settings",
  "src/components/admin",
])
  for (const name of await readdir(resolve(root, directory)))
    if (name.endsWith(".tsx"))
      for (const token of (await readFile(resolve(root, directory, name), "utf8")).match(
        /[\w!:/.[\]#%(),+-]+/g,
      ) || [])
        tokens.add(token);
const css =
  compiler.build([...tokens]) +
  bundle.outputFiles.find((file) => file.path.endsWith(".css")).text +
  "body{margin:0;background:#fff}";
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).text;

const TYPES = {
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.css")
    return (res.setHeader("Content-Type", "text/css"), res.end(css));
  if (url.pathname === "/client.js")
    return (res.setHeader("Content-Type", "text/javascript"), res.end(js));
  if (extname(url.pathname)) {
    const name = url.pathname.replace(/^\/assets\/fonts\//, "");
    const file =
      name !== url.pathname
        ? resolve(root, "src/assets/fonts", name)
        : resolve(root, "public", `.${url.pathname}`);
    try {
      if (!file.startsWith(root)) throw new Error("outside");
      const body = await readFile(file);
      res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
      return res.end(body);
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  const kind = Object.hasOwn(DATA, url.searchParams.get("kind"))
    ? url.searchParams.get("kind")
    : "settings";
  const speaks = /^[a-z0-9-]+$/.exec(url.searchParams.get("speaks") ?? "")?.[0];
  const json = JSON.stringify(DATA[kind]).replace(/</g, "\\u003c");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // Without `speaks` the page keeps the language the learner picked before.
  res.end(
    `<!doctype html><html lang="en" dir="ltr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body class="edith-premium"><div id="app" ${kind === "study" ? 'style="height:100vh"' : ""}></div><script>window.__kind="${kind}";window.__made=${Number(url.searchParams.get("made")) || 0};window.__ui="${url.searchParams.get("ui") === "ar" ? "ar" : ""}";window.__noTables=${url.searchParams.has("notables")};window.__data=${json};${speaks ? `localStorage.setItem("rita_learner_language",JSON.stringify("${speaks}"));localStorage.setItem("rita_explanation_language",JSON.stringify("${speaks}"));` : ""}localStorage.setItem("uzyra-study-sound","off")</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const SIZES = [
  ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }],
  ["ipad", { viewport: { width: 1194, height: 834 }, deviceScaleFactor: 1.5 }],
];
let checks = 0;
const failures = [];
const ok = (value, text) => {
  assert.ok(value, text);
  checks += 1;
};
const same = (value, expected, text) => {
  assert.deepEqual(value, expected, text);
  checks += 1;
};

async function shot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium" && /first|finds|picks-se|device/.test(name)) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 85 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

/** One learner's visit: the same browser storage from page to page. */
async function visit(size, name, options, look) {
  const [device, view] = size;
  const tag = `${device}-${name}`;
  const context = await browser.newContext({ ...view, ...options, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await look(page, tag, device);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok(wide <= 1, `${tag}: scrolls sideways by ${wide}px`);
    same(errors, [], tag);
  } catch (error) {
    failures.push(`${tag}: ${error.message}\n${errors.join("\n")}`);
    await shot(page, `${tag}-failed`).catch(() => {});
  } finally {
    await context.close();
  }
}

const open = (page, kind, speaks, more = "") =>
  page.goto(`${origin}/preview?kind=${kind}${speaks ? `&speaks=${speaks}` : ""}${more}`);
const stored = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("rita_learner_language") ?? "null"));
const asked = (page, kind) =>
  page.evaluate((wanted) => window.__asked.filter((call) => call.kind === wanted), kind);
const ARABIC = /[\u0600-\u06ff]/;
/** How the pages draw a place whose translation is on its way. */
const LOADING =
  '[data-wait], [aria-busy="true"], [class*="skel"], [class*="-wait"], .animate-pulse';

const mine = (page) => page.getByRole("radiogroup", { name: "Your language" });
const sheet = (page) => page.getByRole("dialog", { name: "Your language" });
/** The language the card on top says hello in, and the hello itself. */
const hello = (page) => page.getByRole("dialog").locator(".uz-lh-hello");
const active = (page) =>
  page.evaluate(() => {
    const id = document.querySelector('[role="combobox"]').getAttribute("aria-activedescendant");
    return document.getElementById(id)?.dataset.value ?? null;
  });

/** Finds a language in the full list by typing and picks it with the keyboard. */
async function choose(page, tag, typed, code) {
  await page.getByRole("button", { name: /Another language/ }).click();
  await sheet(page).waitFor();
  const search = page.getByRole("combobox", { name: "Search languages" });
  await search.fill("zzzz");
  await sheet(page)
    .getByText(/No language found/)
    .waitFor();
  same(await search.inputValue(), "zzzz", `${tag}: the search stays after no result`);
  await search.fill(typed);
  same(await active(page), code, `${tag}: «${typed}» finds it first`);
  same(await hello(page).getAttribute("lang"), code, `${tag}: the card says hello in it`);
  await shot(page, `${tag}-search-${code}`);
  // Once down and up again: the arrows move, and Enter picks what they are on.
  await search.press("ArrowDown");
  await search.press("ArrowUp");
  same(await active(page), code, `${tag}: the arrows come back to it`);
  await search.press("Enter");
  await sheet(page).waitFor({ state: "detached" });
  same(await stored(page), code, `${tag}: kept`);
  await mine(page).locator(`[data-value="${code}"][aria-checked="true"]`).waitFor();
  await page.reload();
  await mine(page).locator(`[data-value="${code}"][aria-checked="true"]`).waitFor();
  same(await mine(page).locator('[aria-checked="true"]').count(), 1, `${tag}: one is ticked`);
}

async function wordsStop(page, tag, code) {
  const says = SAYS[code];
  const go = page.locator(".pqp-foot .pqp-btn-dark");
  const text = () => page.locator("body").innerText();
  // The stop's own Arabic; in Urdu the translation is in the same letters.
  const arabic = (shown) =>
    code === "ur"
      ? WORDS.some((word) => shown.includes(word.example_ar || word.meaning))
      : ARABIC.test(shown);
  await page.locator(LOADING).first().waitFor({ timeout: 8000 });
  ok(!arabic(await text()), `${tag}: no Arabic while the words are on their way`);
  await shot(page, `${tag}-loading`);
  await page.getByText(says).first().waitFor({ timeout: 8000 });
  const first = await text();
  ok(first.includes(WORDS[0].word), `${tag}: the German word is there as it was`);
  await shot(page, tag);
  same(
    (await asked(page, "words")).map((call) => [call.step, call.lang]),
    [["first", code]],
    `${tag}: only the first words are asked for on opening`,
  );
  if (code === "ur")
    ok(
      await page.locator('[lang="ur"][dir="rtl"]').count(),
      `${tag}: the meaning reads from the right`,
    );
  // Go on until the rest is asked for, counting the word cards on the way.
  const cards = new Set();
  let steps = 0;
  for (; steps < 24; steps += 1) {
    await go.first().waitFor({ timeout: 8000 });
    const shown = await text();
    ok(!arabic(shown), `${tag}: no Arabic at step ${steps + 1}`);
    if (!(await page.locator(".pqp-option").count())) {
      const word = WORDS.find((item) => shown.includes(item.example));
      if (word) cards.add(word.word);
    }
    if ((await asked(page, "words")).length > 1) break;
    if (await page.locator(".pqp-option").count()) {
      await page.locator(".pqp-option").first().click();
      await go.click();
      await page.locator(".pqp-feedback").waitFor();
    }
    await go.click();
    await page.waitForTimeout(80);
  }
  same(
    (await asked(page, "words")).map((call) => call.step),
    ["first", "rest"],
    `${tag}: the rest is asked for once`,
  );
  ok(steps === 2 || steps === 3, `${tag}: at the third step, not before or later (${steps})`);
  ok(cards.size <= 3, `${tag}: by the third word (${cards.size})`);
}

async function studyLesson(page, tag, code) {
  const says = SAYS[code];
  const sheetOf = page.frameLocator("iframe");
  const text = () => sheetOf.locator("body").innerText();
  // Loading while the first slide is on its way (the answer takes 1.2 seconds).
  await page.waitForFunction(
    (waiting) =>
      document.querySelector("iframe")?.contentDocument?.querySelector("[data-wait]") ||
      document.querySelector(waiting),
    LOADING,
    { timeout: 12000 },
  );
  await shot(page, `${tag}-loading`);
  await sheetOf.getByText(says).first().waitFor({ timeout: 12000 });
  await page.waitForTimeout(300);
  await shot(page, tag);
  const shown = await text();
  ok(shown.includes("Ich heiße"), `${tag}: the German sentences are there as they were`);
  if (code !== "ur") {
    ok(!ARABIC.test(shown), `${tag}: no Arabic on the sheet`);
    ok(!ARABIC.test(await page.locator("body").innerText()), `${tag}: no Arabic around it`);
  }
  same((await asked(page, "guide"))[0], { kind: "guide", step: "first", lang: code }, tag);
  const piece = sheetOf.locator(`[data-seg][lang="${code}"]`).first();
  same(
    await piece.getAttribute("dir"),
    code === "ur" ? "rtl" : "ltr",
    `${tag}: the learner's language has its own direction`,
  );
  same(
    await sheetOf
      .locator("[data-seg]")
      .filter({ hasText: /^Wie heißt du\?$/ })
      .first()
      .evaluate((node) => getComputedStyle(node).direction),
    "ltr",
    `${tag}: German reads from the left`,
  );
  // To the last page: everything there is translated too.
  const next = page.getByRole("button", { name: "Next page", exact: true });
  for (let i = 0; i < 12; i += 1) {
    if (!(await next.count()) || (await next.isDisabled())) break;
    await next.click();
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(
    () => window.__asked.some((call) => call.kind === "guide" && call.step === "rest"),
    undefined,
    { timeout: 8000 },
  );
  await page.waitForFunction(
    () => !document.querySelector("iframe").contentDocument.querySelector("[data-wait]"),
    undefined,
    { timeout: 8000 },
  );
  const last = await text();
  ok(last.includes(says), `${tag}: the last page is translated`);
  if (code !== "ur") ok(!ARABIC.test(last), `${tag}: no Arabic on the last page`);
  await shot(page, `${tag}-last`);
}

const LOOKS = [
  // Hindi, then Mexican Spanish: the learner changes their mind and everything follows.
  [
    "picks",
    {},
    async (page, tag) => {
      await open(page, "settings");
      await mine(page).waitFor({ timeout: 15000 });
      ok(
        await mine(page).locator('[data-value="ar"][aria-checked="true"]').count(),
        `${tag}: Arabic until the learner picks`,
      );
      await choose(page, tag, "hind", "hi");
      await page
        .getByText(/are on trial: a page is written the first time/)
        .first()
        .waitFor();
      await shot(page, `${tag}-settings-hi`);
      await open(page, "words");
      await wordsStop(page, `${tag}-words-hi`, "hi");
      await open(page, "study");
      await studyLesson(page, `${tag}-study-hi`, "hi");
      await open(page, "settings");
      await choose(page, tag, "mexic", "es-mx");
      // A Spanish speaker is not offered Spanish to learn.
      same(
        await page
          .getByRole("radiogroup", { name: "Learning language" })
          .locator("bdi")
          .allInnerTexts(),
        ["English", "Deutsch"],
        `${tag}: what a Mexican can learn`,
      );
      await shot(page, `${tag}-settings-es-mx`);
      await open(page, "words");
      await wordsStop(page, `${tag}-words-es-mx`, "es-mx");
      // The lesson opens where the learner stopped; from its first page again for this look.
      await page.evaluate(() => {
        for (const key of Object.keys(localStorage))
          if (key.startsWith("uzyra-study:")) localStorage.removeItem(key);
      });
      await open(page, "study");
      await studyLesson(page, `${tag}-study-es-mx`, "es-mx");
    },
  ],
  [
    "urdu",
    {},
    async (page, tag) => {
      await open(page, "words", "ur");
      await wordsStop(page, `${tag}-words`, "ur");
      await open(page, "study", "ur");
      await studyLesson(page, `${tag}-study`, "ur");
    },
  ],
  // An Arabic reader: the lesson as it is written, and not one request.
  [
    "arabic",
    {},
    async (page, tag) => {
      await open(page, "words", "ar");
      await page.getByText(WORDS[0].meaning).first().waitFor({ timeout: 8000 });
      await page.waitForTimeout(600);
      same(await page.evaluate(() => window.__asked), [], `${tag}: words, no request`);
      await shot(page, `${tag}-words`);
      await open(page, "study", "ar");
      await page
        .frameLocator("iframe")
        .getByText(/مع الأصدقاء والعائلة/)
        .first()
        .waitFor({ timeout: 12000 });
      await page.waitForTimeout(600);
      same(await page.evaluate(() => window.__asked), [], `${tag}: lesson, no request`);
      await shot(page, `${tag}-study`);
    },
  ],
  // A phone set to Mexican Spanish: its language is suggested first, and nothing changes by itself.
  [
    "device",
    { locale: "es-MX" },
    async (page, tag) => {
      await open(page, "settings");
      await mine(page).waitFor({ timeout: 15000 });
      const codes = () =>
        mine(page)
          .getByRole("radio")
          .evaluateAll((rows) => rows.map((row) => row.dataset.value));
      same(
        (await codes()).slice(0, 3),
        ["es-mx", "ar", "en"],
        `${tag}: the device's language first`,
      );
      same(await stored(page), null, `${tag}: nothing is chosen for the learner`);
      await shot(page, tag);
      // From the top bar too; Escape closes the list and gives the focus back.
      await page.locator("#bar [data-rh-trigger]").click();
      await page.locator("#bar [data-your-language]").click();
      await sheet(page).waitFor();
      await page.waitForTimeout(250);
      await shot(page, `${tag}-list`);
      const box = await sheet(page).boundingBox();
      ok(box.height > 300 && box.width >= 340, `${tag}: the list has room`);
      const cards = sheet(page).locator('[role="option"]');
      same(await cards.count(), 8, `${tag}: a few languages, not a wall of them`);
      same(await cards.first().getAttribute("data-value"), "es-mx", `${tag}: its own first`);
      same(await hello(page).innerText(), "Hola", `${tag}: the card says hello in it`);
      // Every language is one step away, under its part of the world.
      const all = new Set();
      const parts = sheet(page).locator("[data-region]");
      for (let part = 1; part < (await parts.count()); part += 1) {
        await parts.nth(part).click();
        for (const code of await cards.evaluateAll((list) => list.map((one) => one.dataset.value)))
          all.add(code);
        same(await hello(page).innerText(), "Hola", `${tag}: the card waits for a choice`);
        if (part === 3) await shot(page, `${tag}-region`);
      }
      ok(all.size > 130, `${tag}: every language is under a part of the world (${all.size})`);
      await parts.first().click();
      const small = await sheet(page)
        .locator('[role="option"]')
        .evaluateAll((all) => all.filter((row) => row.getBoundingClientRect().height < 44).length);
      same(small, 0, `${tag}: cards are big enough to tap`);
      same(await sheet(page).locator("img").count(), 0, `${tag}: no flags`);
      await page.keyboard.press("ArrowDown");
      ok(
        await page.evaluate(() => document.activeElement?.getAttribute("role") === "combobox"),
        `${tag}: the arrows start the list`,
      );
      await page.keyboard.press("Escape");
      await sheet(page).waitFor({ state: "detached" });
      ok(
        await page.evaluate(() => document.activeElement?.hasAttribute("data-rh-trigger")),
        `${tag}: the focus goes back to the top bar`,
      );
      await mine(page).locator('[data-value="es-mx"]').click();
      await mine(page).locator('[data-value="es-mx"][aria-checked="true"]').waitFor();
      same(await stored(page), "es-mx", `${tag}: one tap is enough`);
    },
  ],
  // The first page of a new account asks once; Skip changes nothing and is remembered.
  [
    "first",
    { locale: "es-MX" },
    async (page, tag) => {
      const asks = page.getByRole("dialog", { name: "Which language do you speak?" });
      // An account from last week is never stopped: it has one quiet line above its path.
      await open(page, "first", "", "&made=170");
      await page.getByRole("heading", { name: "Start learning" }).waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      same(await asks.count(), 0, `${tag}: an older account is not asked`);
      await open(page, "path", "", "&made=170");
      await page.getByRole("button", { name: "Use Mexican Spanish" }).waitFor({ timeout: 15000 });
      await shot(page, `${tag}-line`);
      // A new one: its own language is offered in one button, and first among the cards.
      await open(page, "first", "", "&made=0.1");
      await asks.waitFor({ timeout: 15000 });
      await page.waitForTimeout(300);
      await shot(page, tag);
      const first = asks.locator('[role="option"]').first();
      same(await first.getAttribute("data-value"), "es-mx", `${tag}: the device's language first`);
      same(await hello(page).innerText(), "Hola", `${tag}: the card says hello in it`);
      same(await asks.getByText("Trial", { exact: true }).count(), 1, `${tag}: marked as a trial`);
      await asks.getByRole("button", { name: "Skip" }).click();
      await asks.waitFor({ state: "detached" });
      same(await stored(page), null, `${tag}: skipping chooses nothing`);
      await page.reload();
      await page.getByRole("heading", { name: "Start learning" }).waitFor();
      await page.waitForTimeout(500);
      same(await asks.count(), 0, `${tag}: asked once`);
      await open(page, "path", "", "&made=0.1");
      await page.getByRole("heading", { name: "Lessons" }).waitFor();
      same(await page.locator(".uz-own").count(), 0, `${tag}: nor again above the path`);
      // One tap is enough.
      await page.evaluate(() => localStorage.removeItem("uz_own_language_hint"));
      await open(page, "first", "", "&made=0.1");
      await asks.waitFor({ timeout: 15000 });
      await asks.getByRole("button", { name: "Choose Mexican Spanish" }).click();
      await asks.locator(".uz-lh[data-done]").waitFor();
      await shot(page, `${tag}-done`);
      await asks.waitFor({ state: "detached" });
      same(await stored(page), "es-mx", `${tag}: one tap chooses it`);
    },
  ],
  // A phone kept in English in Armenia and in India: the country's language is offered. Then the
  // list by country, by a word with a slip, by the arrows, and in an Arabic page.
  [
    "finds",
    { locale: "en-US", timezoneId: "Asia/Yerevan" },
    async (page, tag) => {
      const asks = page.getByRole("dialog");
      const search = page.getByRole("combobox");
      const cards = asks.locator('[role="option"]');
      await open(page, "first", "", "&made=0.1");
      await asks.waitFor({ timeout: 15000 });
      await page.waitForTimeout(300);
      same(await hello(page).innerText(), "Բարև", `${tag}: Armenian in Armenia`);
      await shot(page, `${tag}-armenia`);
      for (const [typed, code] of [
        ["spansh", "es"],
        ["المكسيك", "es-mx"],
        ["Nepal", "ne"],
        ["हिन", "hi"],
        ["india", "hi"],
      ]) {
        await search.fill(typed);
        same(await active(page), code, `${tag}: «${typed}»`);
      }
      await shot(page, `${tag}-india`);
      await search.press("ArrowDown");
      ok((await active(page)) !== "hi", `${tag}: the arrow moves in the answers`);
      await search.fill("");
      await search.press("ArrowRight");
      same(await active(page), await cards.nth(1).getAttribute("data-value"), `${tag}: right`);
      await search.press("ArrowLeft");
      await search.press("Enter");
      await asks.waitFor({ state: "detached" });
      same(await stored(page), "hy", `${tag}: Enter chooses what the card says`);
      await open(page, "settings", "hi", "&ui=ar");
      await page.getByRole("radiogroup", { name: "لغتك" }).waitFor({ timeout: 15000 });
      await page.evaluate(() => (document.documentElement.dir = "rtl"));
      await page.waitForTimeout(200);
      await shot(page, `${tag}-settings-arabic`);
      await page.getByRole("button", { name: /لغة ثانية/ }).click();
      await asks.waitFor();
      await page.waitForTimeout(250);
      await shot(page, `${tag}-arabic`);
      await search.press("ArrowLeft");
      same(await active(page), await cards.nth(1).getAttribute("data-value"), `${tag}: left`);
      await page.keyboard.press("Escape");
      await asks.waitFor({ state: "detached" });
    },
  ],
  // "Uzywa explains in": three choices, long names inside their buttons.
  [
    "explains",
    {},
    async (page, tag) => {
      for (const [code, count] of [
        ["en", 3],
        ["pt", 3],
        ["hyw", 3],
        ["ur", 3],
      ]) {
        await open(page, "control", code);
        const groups = page.getByRole("radiogroup", { name: "Uzywa explains in" });
        await groups.first().waitFor({ timeout: 15000 });
        for (const group of await groups.all()) {
          same(await group.getByRole("radio").count(), count, `${tag}-${code}: choices`);
          const cut = await group
            .getByRole("radio")
            .evaluateAll((all) =>
              all.filter((node) => node.scrollWidth > node.clientWidth + 1).map((n) => n.innerText),
            );
          same(cut, [], `${tag}-${code}: every name fits`);
        }
        await shot(page, `${tag}-${code}`);
        const group = groups.first();
        await group.locator(`[data-value="${code}"]`).focus();
        await page.keyboard.press("ArrowRight");
        await group
          .locator(`[data-value="${code === "en" ? "automatic" : "en"}"][aria-checked="true"]`)
          .waitFor();
      }
    },
  ],
  // The admin's card, before and after its SQL file has run.
  [
    "admin",
    {},
    async (page, tag) => {
      await open(page, "admin", "ar", "&notables=1");
      await page.getByText("20261228120000_translated_texts.sql").waitFor({ timeout: 15000 });
      await shot(page, `${tag}-no-tables`);
      await open(page, "admin", "ar");
      await page.getByText("Mexican Spanish").waitFor({ timeout: 15000 });
      await page.locator('input[type="number"]').fill("3.5");
      await page.locator('button[type="submit"]').click();
      await page.waitForFunction(() => window.__saved?.dailyUsd === 3.5);
      await page.locator('input[type="checkbox"]').click();
      await page.waitForFunction(() => window.__saved?.enabled === false);
      await shot(page, tag);
    },
  ],
];

try {
  for (const [name, options, look] of LOOKS)
    // Two pages at a time: more at once starve each other on a small machine.
    await Promise.all(SIZES.map((size) => visit(size, name, options, look)));
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
console.log(`Every learner's language: ${checks} checks passed (${engine}).`);
