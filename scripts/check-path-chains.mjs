// The lesson path's two chains (green lessons, yellow words) and how each stop is finished, with the
// real pages in a real browser at phone and iPad sizes, in Arabic and English: a new learner has the
// first stop of each colour only; finishing one colour opens nothing in the other; a finished stop
// shows its tick; a words stop is kept only once every mistake came right; a study lesson counts
// after three minutes inside it, shown on a timer that stops when the page is hidden and goes on after
// a reload; its exercises are optional (the real lesson engine runs in the page). No account, database or AI
// is contacted. PRINT_PREVIEW=1 prints small JPEG copies into the log.
//   node scripts/check-path-chains.mjs
import assert from "node:assert/strict";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { buildLevel } from "./build-french-course-sql.mjs";

const root = process.cwd();
const out = resolve(root, "output/path-chains");
await mkdir(out, { recursive: true });

// The start of the German path as it stands on the site: [order, kind, title, Arabic title].
const ROAD = [
  [1, "unit", "الوحدة 1: التعارف والتحية"],
  [2, "words", "A1-U01-W1 · التحية والوداع"],
  [3, "lesson", "A1-U01-S1 · Sich vorstellen: du und Sie", "A1-U01-S1 · عرّف بنفسك: du و Sie"],
  [4, "words", "A1-U01-W2 · الحروف والأصوات والتهجئة"],
  [5, "words", "A1-U01-W3 · الأرقام 0–20 ورقم الهاتف"],
  [6, "lesson", "A1-U01-R1 · Erster Tag im Deutschkurs", "A1-U01-R1 · أول يوم في دورة الألمانية"],
  [7, "lesson", "A1-U01-Q1 · Wiederholung: Einheit 1", "A1-U01-Q1 · مراجعة الوحدة 1"],
  [8, "unit", "الوحدة 2: العائلة والعمل"],
  [9, "words", "A1-U02-W1 · العائلة والحالة الاجتماعية"],
  [10, "words", "A1-U02-W2 · المهن والعمل"],
  [
    11,
    "lesson",
    "A1-U02-S1 · Über die Arbeit sprechen",
    "A1-U02-S1 · نتكلم عن العمل ونطلب الإعادة",
  ],
  [12, "lesson", "A1-U02-R1 · Das Familienfoto", "A1-U02-R1 · صورة العائلة"],
];
const GREEN = ROAD.filter((row) => row[1] === "lesson").map((row) => row[0]);
const YELLOW = ROAD.filter((row) => row[1] === "words").map((row) => row[0]);

/** The path as the server hands it to a learner who finished these stops. */
function road(done) {
  const next = GREEN.find((order) => !done.includes(order));
  return {
    items: ROAD.filter((row) => row[1] !== "lesson").map(([order, kind, title]) => ({
      id: `stop-${order}`,
      kind: kind === "unit" ? "unit" : "exercises",
      title,
      path_order: order,
      map_level: "A1",
      resource_count: 0,
      quiz_count: 0,
      word_count: kind === "words" ? 12 : 0,
      exercise_mode: kind === "words" ? "words" : null,
      ...(kind === "words" ? { done: done.includes(order) } : {}),
    })),
    lessons: ROAD.filter((row) => row[1] === "lesson").map(([order, , title, title_ar]) => ({
      id: `stop-${order}`,
      kind: "grammar",
      title,
      title_ar,
      topic: "",
      image_url: null,
      objective_count: 2,
      state: done.includes(order) ? "done" : order === next ? "current" : "locked",
      stars: done.includes(order) ? 3 : 0,
      best_score: done.includes(order) ? 95 : 0,
      in_progress: false,
      slide_count: 0,
      resource_count: 0,
      experience: "study",
      path_order: order,
      level: "A1",
    })),
  };
}

const word = (id, text, article, meaning, meaning_en, emoji) => ({
  id,
  word: text,
  article,
  plural: "",
  meaning,
  meaning_en,
  example: `${text} ist schön.`,
  example_ar: "",
  example_en: "",
  emoji,
});
const WORDS = [
  word("w-hund", "Hund", "der", "كلب", "dog", "🐶"),
  word("w-katze", "Katze", "die", "قطة", "cat", "🐱"),
  word("w-haus", "Haus", "das", "بيت", "house", "🏠"),
  word("w-tisch", "Tisch", "der", "طاولة", "table", "🪑"),
];

// A real study lesson with its own written exercises.
const course = buildLevel("a1");
const guide = course.guides.find((item) => item.code.toUpperCase() === "A1-U01-G1");
const taught = course.lessons.find(({ lesson }) => lesson.title.startsWith("A1-U01-G1 "));
assert.ok(guide && taught, "the study lesson");

const STUDY = {
  content: taught.content,
  study: {
    lesson: {
      id: "study-lesson",
      title: taught.lesson.title,
      title_ar: taught.lesson.title_ar,
      topic: taught.lesson.topic,
      language: "fr",
      objectives: [],
    },
    guide: {
      id: "study-guide",
      title: guide.title,
      version: 1,
      content: guide.content,
      content_en: guide.content.en,
      learner_path: "",
      allow_download: false,
    },
    preview: false,
  },
};

const DATA = {
  new: { path: road([]) },
  half: { path: road([2, 3, 4]) },
  yellow: { path: road([2, 4, 5]) },
  words: { words: WORDS },
  study: STUDY,
  // Back on the lesson with ten seconds left.
  studied: { ...STUDY, studied: 170 },
};

const LANGUAGE = {
  code: "de",
  name_en: "German",
  name_native: "Deutsch",
  name_ar: "الألمانية",
  sort: 10,
  direction: "ltr",
  speech_code: "de",
  flag_country: "de",
  voice_enabled: false,
  enabled: true,
};

const FIXTURES = {
  "@tanstack/react-start": `export const useServerFn=f=>f;export const createServerFn=()=>{const c={middleware:()=>c,inputValidator:()=>c,validator:()=>c,handler:()=>async()=>null};return c;};export const createMiddleware=()=>{const c={server:()=>c,client:()=>c,middleware:()=>c};return c;};export const createIsomorphicFn=()=>({client:f=>({server:()=>f}),server:()=>({client:f=>f})});`,
  "@/integrations/supabase/legacy-client": `
const rows={rita_path_items:{title:'A1-U01-W1 · التحية والوداع',language:'de'},
 rita_path_words:{words:window.__data.words,sentences:[],exercises:['meaning','reverse'],version:'v1'}};
const chain=table=>{const c=new Proxy({},{get:(_,k)=>k==='then'?undefined:k==='maybeSingle'||k==='single'?async()=>({data:rows[table]??null,error:null}):()=>c});return c;};
window.__kept=[];
export const supabase={from:chain,
 rpc:async(name,args)=>{
  if(name!=='complete_path_words')return {data:null,error:null};
  window.__kept.push(args);
  // The first try fails, the way a dropped connection does.
  if(window.__kept.length===1)return {data:null,error:{message:'offline'}};
  return {data:{saved:args.p_words.length===window.__data.words.length},error:null};},
 auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};`,
  // The learner's kept time, with the server's own rule; a reload finds it again.
  "@/lib/study/study-time.functions": `
import {addStudyTime,studiedEnough} from '@/lib/study/study-time';
let time=JSON.parse(sessionStorage.getItem('time')??'null')??{seconds:window.__data.studied??0,at:null};
window.__saves=[];
export const saveStudyTime=async({data})=>{await new Promise(done=>setTimeout(done,40));window.__saves.push(data.seconds);
 if(data.seconds&&!studiedEnough(time.seconds)){time=addStudyTime(time,data.seconds,Date.now());sessionStorage.setItem('time',JSON.stringify(time));}
 return {seconds:time.seconds,done:studiedEnough(time.seconds)};};`,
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
  "@/hooks/useServiceAccess": `export const useServiceAccess=()=>({loading:false,locked:false,data:null});`,
  "@/hooks/useLearningLanguage": `
const DE=${JSON.stringify(LANGUAGE)};
export const LANGUAGES_QUERY_KEY=['learning-languages'];export const VOICE_SESSION_ERROR='voice-session-active';
export const useLanguageRegistry=()=>({all:[DE],enabled:[DE],fromDb:true,isLoading:false,refetch(){}});
export const useLearningLanguage=()=>({language:DE,languages:[DE],pending:false,ready:true,needsChoice:false,setLanguage:async()=>({})});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang;`,
  "word-voice": `export const freeVoiceOf=()=>null,wordsHeard=async()=>true,prepareWord=()=>{},sayWord=async()=>{},stopWordVoice=()=>{};`,
  "@/components/rita-lessons/LessonCardSave": `export const LessonCardSave=()=>null;`,
};

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {setLanguageScope} from '@/lib/language-scope';
import {StudyPage} from '@/components/rita-study/StudyPage';
import {PathWordsPage} from '@/components/rita-lessons/words-page/PathWordsPage';
import {LessonPathView} from '@/components/rita-lessons/LessonPathView';
setLanguageScope({active:'de',legacy:'en'});
i18n.use(initReactI18next).init({lng:window.__lang,fallbackLng:'en',resources:{ar:{translation:{}},en:{translation:{}}},interpolation:{escapeValue:false}});
const d=window.__data;
const Page=()=>d.path
 ?<LessonPathView lessons={d.path.lessons} items={d.path.items} reviews={[]} error="" isAdmin={false} language="de" onOpenLesson={(lesson)=>{window.__opened=lesson.id}} onReload={async()=>{}} onLevelChange={()=>{}}/>
 :d.words?<PathWordsPage itemId="stop"/>:<StudyPage data={d.study}/>;
const r=createRootRoute({component:()=><Outlet/>,notFoundComponent:()=><p>left the page</p>});
const p=createRoute({getParentRoute:()=>r,path:'/preview',component:Page});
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
  const lang = url.searchParams.get("lang") === "en" ? "en" : "ar";
  const kind = url.searchParams.get("kind") ?? "new";
  const json = JSON.stringify(DATA[kind]).replace(/</g, "\\u003c");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body class="edith-premium"><div id="app" ${kind.startsWith("stud") ? 'style="height:100vh"' : ""}></div><script>window.__lang="${lang}";window.__data=${json};localStorage.setItem("rita_learner_language",JSON.stringify("${lang}"));localStorage.setItem("uzyra-study-sound","off");localStorage.setItem("ritaFreeOrder","1")</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const SIZES = [
  ["phone", 390, 844],
  ["ipad", 1194, 834],
  ["ipad-tall", 834, 1194],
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
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 62 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

async function visit(size, lang, kind, look) {
  const [name, width, height] = size;
  const tag = `${kind}-${name}-${lang}`;
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${origin}/preview?kind=${kind}&lang=${lang}`);
    await look(page, tag, lang, name);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok(wide <= 1, `${tag}: scrolls sideways by ${wide}px`);
    same(errors, [], tag);
  } catch (error) {
    failures.push(`${tag}: ${error.message}\n${errors.join("\n")}`);
    await shot(page, `${tag}-failed`).catch(() => {});
  } finally {
    await page.close();
  }
}

/** The road's own stops in view, under the page's header. */
async function toRoad(page) {
  await page
    .locator(".lp-node[data-state]")
    .first()
    .evaluate((node) => window.scrollBy(0, node.getBoundingClientRect().top - 130));
  await page.waitForTimeout(700);
}

/** Every stop on the page with its state, in road order. */
const stops = (page) =>
  page.locator(".lp-node[data-state]").evaluateAll((nodes) =>
    nodes.map((node) => ({
      yellow: node.querySelector('[data-art="words"]') !== null,
      state: node.dataset.state,
      tick: node.querySelector(".lp-badge.is-done") !== null,
    })),
  );
const of = (list, yellow) => list.filter((stop) => stop.yellow === yellow).map((s) => s.state);

/** Solves the question on screen in the exercise window, right or wrong. */
async function solve(page, right) {
  const answer = await page.evaluate(() => window.__answer());
  const box = page.locator(".rita-ex-window");
  if (Array.isArray(answer)) {
    // After a wrong try the pieces are still on the line; the same order is sent again.
    if (await box.locator(".rita-ex-bank .rita-ex-tile").count())
      for (const text of right ? answer : [...answer].reverse())
        await box.locator(".rita-ex-bank").getByText(text, { exact: true }).first().click();
    await box.locator(".rita-ex-actions .rita-btn-primary").click();
    return;
  }
  const options = await box.locator(".rita-ex-option > span:nth-child(2)").allInnerTexts();
  const at = options.findIndex((text) => (text.trim() === answer.trim()) === right);
  await box.locator(".rita-ex-option").nth(at).click();
}

const NEXT = { ar: "التالي", en: "Next" };

/** Goes through the whole practice; `pause` is called once on the way. */
async function practise(page, lang, right, pause) {
  const box = page.locator(".rita-ex-window");
  for (let i = 0; i < 160; i += 1) {
    await box
      .locator(
        ".rita-ex-option:not([disabled]), .rita-ex-body .rita-btn-primary, .st-finishbar-end",
      )
      .first()
      .waitFor({ timeout: 8000 });
    if (await box.locator(".st-finishbar-end").count()) return i;
    // A finished question or part has one way on; the rest is a question to answer.
    const next = box.locator(".rita-ex-actions").getByRole("button", { name: NEXT[lang] });
    const asks = await box.locator(".rita-ex-option, .rita-ex-line").count();
    if (await next.count()) await next.click();
    else if (!asks) await box.locator(".rita-ex-body .rita-btn-primary").click();
    else await solve(page, right);
    await page.waitForTimeout(140);
    if (i === 3) await pause?.();
  }
  throw new Error("the practice never ended");
}

const LOOKS = {
  async new(page, tag, lang) {
    await page.locator(".lp-node[data-state]").first().waitFor({ timeout: 8000 });
    const list = await stops(page);
    same(of(list, true), ["next", "locked", "locked", "locked", "locked"], `${tag}: yellow`);
    same(of(list, false), ["current", "locked", "locked", "locked", "locked"], `${tag}: green`);
    ok(!list.some((stop) => stop.tick), `${tag}: no tick yet`);
    // The old "free order" choice, still saved on this device, opens nothing and has no button.
    same(await page.getByText(/ترتيب حر|Free order/).count(), 0, `${tag}: no free order`);
    await toRoad(page);
    await shot(page, tag);
    // A locked yellow stop says which one comes first and stays on the path.
    await page
      .locator('.lp-node[data-state="locked"]')
      .filter({ has: page.locator('[data-art="words"]') })
      .first()
      .click();
    await page
      .getByText(lang === "ar" ? /خلّص الكلمات بالترتيب/ : /Words open in order/)
      .first()
      .waitFor({ timeout: 4000 });
    ok(await page.locator(".lp-node").count(), `${tag}: still on the path`);
    await shot(page, `${tag}-locked`);
    // A locked green lesson says what finishes the one before it.
    await page
      .locator('.lp-node[data-state="locked"]')
      .filter({ hasNot: page.locator('[data-art="words"]') })
      .first()
      .click();
    await page
      .getByText(lang === "ar" ? /ادرس «.*3 دقايق أول/ : /for 3 minutes first/)
      .first()
      .waitFor({ timeout: 4000 });
  },
  async half(page, tag) {
    await page.locator(".lp-badge.is-done").first().waitFor({ timeout: 8000 });
    const list = await stops(page);
    same(of(list, true), ["done", "done", "next", "locked", "locked"], `${tag}: yellow`);
    same(of(list, false), ["done", "current", "locked", "locked", "locked"], `${tag}: green`);
    ok(
      list.every((stop) => stop.tick === (stop.state === "done")),
      `${tag}: a tick on each finished stop`,
    );
    await toRoad(page);
    await shot(page, tag);
  },
  // Every yellow stop of unit 1 finished, no green one: green stays where it was, unit 2 opens.
  async yellow(page, tag) {
    await page.locator(".lp-badge.is-done").first().waitFor({ timeout: 8000 });
    const list = await stops(page);
    same(of(list, true), ["done", "done", "done", "next", "locked"], `${tag}: yellow`);
    same(of(list, false), ["current", "locked", "locked", "locked", "locked"], `${tag}: green`);
    await toRoad(page);
    await shot(page, tag);
  },
  async words(page, tag, lang) {
    const go = page.locator(".pqp-foot .pqp-btn-dark");
    async function round(wrongOnce) {
      let missed = !wrongOnce;
      for (let i = 0; i < 20; i += 1) {
        await page.locator(".pqp-foot .pqp-btn-dark, .pwp-result").first().waitFor();
        if (await page.locator(".pwp-result").count()) return;
        if (await page.locator(".pqp-option").count()) {
          const asked = await page.locator(".pwp-prompt").innerText();
          const meaning = lang === "en" ? "meaning_en" : "meaning";
          const word = WORDS.find((w) => asked.includes(w.word) || asked.includes(w[meaning]));
          const texts = await page.locator(".pqp-option .pqp-text").allInnerTexts();
          const right = texts.findIndex(
            (text) => text.includes(word.word) || text === word[meaning],
          );
          await page
            .locator(".pqp-option")
            .nth(missed ? right : (right + 1) % texts.length)
            .click();
          missed = true;
          await go.click();
          await page.locator(".pqp-feedback").waitFor();
        }
        await go.click();
        await page.waitForTimeout(60);
      }
      throw new Error("the round never ended");
    }
    const finish = page.locator(".pwp-finish");
    await round(true);
    same(await finish.getAttribute("data-state"), "left", `${tag}: one mistake is owed`);
    same(await page.evaluate(() => window.__kept.length), 0, `${tag}: nothing kept yet`);
    await page.waitForTimeout(300);
    await shot(page, `${tag}-left`);
    await page.locator(".pwp-actions .pqp-btn-dark").click();
    await round(false);
    await page.locator('.pwp-finish[data-state="failed"]').waitFor({ timeout: 4000 });
    await finish.locator("button").click();
    await page.locator('.pwp-finish[data-state="saved"]').waitFor({ timeout: 4000 });
    same(
      await page.evaluate(() => window.__kept[1].p_words),
      WORDS.map((w) => w.id),
      `${tag}: every word is sent`,
    );
    await page.waitForTimeout(300);
    await shot(page, `${tag}-saved`);
  },
  async study(page, tag, lang, size) {
    const bar = page.locator(".st-finishbar");
    const ready = async () => {
      await bar.waitFor({ timeout: 12000 });
      await page.frameLocator("iframe").locator("[data-seg]").first().waitFor({ timeout: 12000 });
    };
    /** Seconds left on the timer. */
    const left = async () => {
      const [minutes, seconds] = (await bar.locator('[role="timer"] b').innerText()).split(":");
      return Number(minutes) * 60 + Number(seconds);
    };
    const show = (state) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", { value, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    await ready();
    const first = await left();
    ok(first > 160 && first <= 180, `${tag}: the timer starts near three minutes (${first})`);
    await page.waitForTimeout(2600);
    const running = await left();
    ok(running < first, `${tag}: the timer runs (${first} to ${running})`);
    ok((await bar.boundingBox()).height <= 90, `${tag}: the strip stays small`);
    await shot(page, tag);

    // Another tab or app: the time stops, and what was studied is saved.
    await show("hidden");
    await page.waitForTimeout(300);
    const away = await left();
    await page.waitForTimeout(2600);
    ok(away - (await left()) <= 1, `${tag}: no time while the page is hidden`);
    await show("visible");
    await page.reload();
    await ready();
    await page.waitForTimeout(400);
    const back = await left();
    ok(back <= away + 1 && back >= away - 4, `${tag}: goes on after a reload (${away}, ${back})`);

    // The exercises are there for whoever wants them; on their own they finish nothing.
    const start = bar.locator("button");
    const box = page.locator(".rita-ex-window");
    await start.click();
    await box.locator(".rita-ex-option, .rita-ex-line").first().waitFor({ timeout: 8000 });
    if (size !== "phone") await shot(page, `${tag}-window`);
    await practise(page, lang, size !== "phone" || lang === "ar", async () => {
      // Closed half way, the window comes back to the same place.
      await box.locator(".rita-ex-header button").click();
      await box.waitFor({ state: "detached" });
      ok(
        (lang === "ar" ? /كمّل التمارين/ : /Go on/).test(await start.innerText()),
        `${tag}: the place is kept`,
      );
      await start.click();
    });
    same(
      await box.locator(".st-finishbar-big.is-open").count(),
      size === "phone" && lang === "en" ? 1 : 0,
      `${tag}: the result says whether a part needs another go`,
    );
    await page.waitForTimeout(300);
    await shot(page, `${tag}-exercises`);
    await box.locator(".st-finishbar-actions .rita-btn-primary").click();
    await box.waitFor({ state: "detached" });
    ok(await bar.locator('[role="timer"]').count(), `${tag}: exercises alone finish nothing`);
    const refused = await page.evaluate(() => window.__events.filter((e) => e.includes("!")));
    same(refused, [], `${tag}: no refused step`);
  },
  async studied(page, tag, lang) {
    const bar = page.locator(".st-finishbar");
    await bar.waitFor({ timeout: 12000 });
    ok(await bar.locator('[role="timer"]').count(), `${tag}: not finished yet`);
    ok(!(await bar.locator("a").count()), `${tag}: no way on yet`);
    // The last seconds pass and the lesson counts.
    await bar.locator(".st-finishbar-tick").waitFor({ timeout: 20000 });
    ok(
      (lang === "ar" ? /انحسب الدرس/ : /Lesson done/).test(await bar.innerText()),
      `${tag}: says it counts`,
    );
    ok((await bar.boundingBox()).height <= 90, `${tag}: the strip stays small`);
    await page.waitForTimeout(300);
    await shot(page, tag);
    // Finished stays finished, without asking for the time again.
    await page.reload();
    await bar.locator(".st-finishbar-tick").waitFor({ timeout: 12000 });
    await page.waitForTimeout(700);
    same(
      await page.evaluate(() => window.__saves.filter(Boolean)),
      [],
      `${tag}: nothing more is saved`,
    );
    await bar.locator("a").click();
    await page.getByText("left the page").waitFor({ timeout: 4000 });
  },
};

try {
  for (const kind of Object.keys(LOOKS))
    // Two pages at a time: more at once starve each other on a small machine.
    for (const size of SIZES)
      await Promise.all(["ar", "en"].map((lang) => visit(size, lang, kind, LOOKS[kind])));
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
same(YELLOW.length, 5, "the road");
console.log(`The path's two chains: ${checks} checks passed (${engine}).`);
