// The French path (COURSE=spanish, armenian, japanese or korean for another), a words stop, an exercises stop and a study page, with the
// real pages and the real course (scripts/build-<course>-course-sql.mjs), in a real browser at phone, iPad and laptop sizes, for
// a learner who learns through Arabic and one who learns through English. No account, database or AI is
// contacted: the course's rows are handed over the way the database gives them. Checks that each page
// opens with its language, speaks the learner's language, marks a right and a wrong answer, and never
// scrolls sideways. PRINT_PREVIEW=1 prints small JPEG copies into the log.
//   node scripts/check-french-lessons.mjs [level] [unit]
import assert from "node:assert/strict";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { textKey } from "../src/lib/shadowing/cards.ts";
import { KEY_LETTERS, readClips } from "../src/lib/voice/voice-files.ts";

const COURSES = {
  french: { code: "fr", name_en: "French", name_native: "Français", name_ar: "الفرنسية", sort: 30 },
  spanish: {
    code: "es",
    name_en: "Spanish",
    name_native: "Español",
    name_ar: "الإسبانية",
    sort: 40,
  },
  armenian: {
    code: "hy",
    name_en: "Armenian",
    name_native: "Հայերեն",
    name_ar: "الأرمنية",
    sort: 50,
    flag: "am",
  },
  japanese: {
    code: "ja",
    name_en: "Japanese",
    name_native: "日本語",
    name_ar: "اليابانية",
    sort: 60,
    flag: "jp",
  },
  korean: {
    code: "ko",
    name_en: "Korean",
    name_native: "한국어",
    name_ar: "الكورية",
    sort: 70,
    flag: "kr",
  },
};
const courseName = process.env.COURSE || "french";
const LANGUAGE = COURSES[courseName];
const { LEVELS, buildLevel } = await import(`./build-${courseName}-course-sql.mjs`);

const root = process.cwd();
const out = resolve(root, `output/${courseName}-lessons`);
await mkdir(out, { recursive: true });
const level = process.argv[2] || "a1";
const unit = Number(process.argv[3] || LEVELS[level].units[0]);
const LV = level.toUpperCase();
const code = `${LV}-U${String(unit).padStart(2, "0")}`;
const course = buildLevel(level);
const find = (part) => {
  const row = course.layout.find((item) => item.title.startsWith(`${code}-${part}`));
  assert.ok(row, `${code}-${part}`);
  return row;
};
const words = find("W1");
const quiz = find("T1");
// The grammar page; a unit without grammar (Spanish 1) shows its second speaking lesson.
const pageCode = ["G1", "S2"].find((part) =>
  course.guides.some((item) => item.code.toUpperCase() === `${code}-${part}`),
);
const guide = course.guides.find((item) => item.code.toUpperCase() === `${code}-${pageCode}`);
assert.ok(guide, `${code} study page`);
const lessonRow = course.lessons.find(({ lesson }) =>
  lesson.title.startsWith(`${code}-${pageCode} `),
).lesson;
const path = {
  items: course.layout
    .map((row, i) => ({ row, i }))
    .filter(({ row }) => row.type !== "lesson")
    .map(({ row, i }) => ({
      id: `item-${i}`,
      kind: row.type === "unit" ? "unit" : "exercises",
      title: row.title,
      path_order: i + 1,
      map_level: LV,
      resource_count: 0,
      quiz_count: row.questions?.length ?? 0,
      word_count: row.words?.length ?? 0,
      exercise_mode: row.type === "unit" ? null : row.type === "quiz" ? "quiz" : "words",
    })),
  lessons: course.layout
    .map((row, i) => ({ row, i }))
    .filter(({ row }) => row.type === "lesson")
    .map(({ row, i }, n) => {
      const { lesson } = course.lessons.find((item) => item.lesson.title === row.title);
      return {
        id: `lesson-${i}`,
        kind: "grammar",
        title: lesson.title,
        title_ar: lesson.title_ar,
        topic: lesson.topic,
        image_url: null,
        objective_count: 2,
        state: n === 0 ? "next" : "locked",
        stars: 0,
        best_score: 0,
        in_progress: false,
        slide_count: 0,
        resource_count: 0,
        experience: "study",
        path_order: i + 1,
        level: LV,
      };
    }),
};
const DATA = {
  words: { row: { title: words.title, language: LANGUAGE.code }, content: words },
  quiz: { row: { title: quiz.title, language: LANGUAGE.code }, content: quiz },
  path,
  study: {
    lesson: {
      id: "french-page",
      title: lessonRow.title,
      title_ar: lessonRow.title_ar,
      topic: lessonRow.topic,
      language: LANGUAGE.code,
      objectives: [],
    },
    guide: {
      id: "french-guide",
      title: guide.title,
      version: 1,
      content: guide.content,
      content_en: guide.content.en,
      learner_path: "",
      allow_download: false,
    },
    preview: true,
  },
};
const ARMENIAN = courseName === "armenian";
const JAPANESE = courseName === "japanese";
const KOREAN = courseName === "korean";
/** Whether this unit opens with a line of Latin letters under its texts (Japanese: units 1 to 10). */
const SOUND_LINES = level === "a1" && (ARMENIAN || KOREAN || (JAPANESE && unit <= 10));
/** Whether this level opens with the readings above its kanji. */
const READINGS = JAPANESE && ["a1", "a2", "b1"].includes(level);
const KANJI = /[\u4e00-\u9fff]/;
if (SOUND_LINES) {
  // The first letters lesson.
  const letters = course.guides.find((item) => item.code.toLowerCase() === "a1-u01-s3");
  const { lesson } = course.lessons.find((item) => item.lesson.title.startsWith("A1-U01-S3 "));
  DATA.letters = {
    ...DATA.study,
    lesson: {
      ...DATA.study.lesson,
      title: lesson.title,
      title_ar: lesson.title_ar,
      topic: lesson.topic,
    },
    guide: {
      ...DATA.study.guide,
      title: letters.title,
      content: letters.content,
      content_en: letters.content.en,
    },
  };
}

/** A few words and one sentence whose phrases have more than one right order. */
let anyOrder = null;
if (JAPANESE) {
  const { japaneseOrders, japanesePhrases } = await import("../src/lib/japanese.ts");
  anyOrder = (text) => japaneseOrders(japanesePhrases(text)) ?? [japanesePhrases(text)];
  const free = course.layout
    .flatMap((row) => row.sentences ?? [])
    .find((sentence) => anyOrder(sentence.text).length > 1);
  assert.ok(free, `${level}: a sentence with another right order`);
  DATA.order = {
    row: DATA.words.row,
    content: { ...words, words: words.words.slice(0, 2), sentences: [free] },
    exercises: ["sentence_order"],
  };
}

const FIXTURES = {
  "@tanstack/react-start": `export const useServerFn=f=>f;export const createServerFn=()=>{const c={middleware:()=>c,inputValidator:()=>c,validator:()=>c,handler:()=>async()=>null};return c;};export const createMiddleware=()=>{const c={server:()=>c,client:()=>c,middleware:()=>c};return c;};export const createIsomorphicFn=()=>({client:f=>({server:()=>f}),server:()=>({client:f=>f})});`,
  "@/integrations/supabase/legacy-client": `
const kind=()=>window.__kind;
const row=table=>table==='rita_path_items'?window.__data.row:table==='rita_path_words'?{...window.__data.content,exercises:window.__data.exercises??null,version:'v1'}:null;
const chain=table=>{const c=new Proxy({},{get:(_,k)=>k==='then'?undefined:k==='maybeSingle'||k==='single'?async()=>({data:row(table),error:null}):()=>c});return c;};
export const supabase={from:chain,
 rpc:async(name,args)=>{const q=window.__data.content?.questions??[];
  if(name==='read_path_quiz')return {data:{version:'v1',questions:q.map(x=>({stem:x.stem,options:x.options.map(o=>o.body)}))},error:null};
  if(name==='answer_path_quiz')return {data:{answer:q[args.p_index].options.findIndex(o=>o.is_correct),explanation:q[args.p_index].explanation},error:null};
  return {data:null,error:null};},
 auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};`,
  "@/integrations/supabase/lazy": `import {supabase} from '@/integrations/supabase/legacy-client';export const getLegacySupabase=async()=>supabase;export const getSupabase=async()=>supabase;export const preloadSupabase=()=>{};`,
  "@/hooks/useServiceAccess": `export const useServiceAccess=()=>({loading:false,locked:false,data:null});`,
  "@/hooks/useLearningLanguage": `
const FR=${JSON.stringify({ ...LANGUAGE, direction: "ltr", speech_code: LANGUAGE.code, flag_country: LANGUAGE.flag ?? LANGUAGE.code, voice_enabled: false, enabled: true })};
export const LANGUAGES_QUERY_KEY=['learning-languages'];export const VOICE_SESSION_ERROR='voice-session-active';
export const useLanguageRegistry=()=>({all:[FR],enabled:[FR],fromDb:true,isLoading:false,refetch(){}});
export const useLearningLanguage=()=>({language:FR,languages:[FR],pending:false,ready:true,needsChoice:false,setLanguage:async()=>({})});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang;`,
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
import {PathQuizPage} from '@/components/rita-lessons/quiz-page/PathQuizPage';
import {LessonPathView} from '@/components/rita-lessons/LessonPathView';
setLanguageScope({active:'${LANGUAGE.code}',legacy:'en'});
i18n.use(initReactI18next).init({lng:window.__lang,fallbackLng:'en',resources:{ar:{translation:{}},en:{translation:{}}},interpolation:{escapeValue:false}});
const d=window.__data;
const PAGES={
 words:()=><PathWordsPage itemId="stop"/>,
 order:()=><PathWordsPage itemId="stop"/>,
 quiz:()=><PathQuizPage itemId="stop"/>,
 study:()=><StudyPage data={d}/>,
 letters:()=><StudyPage data={d}/>,
 path:()=><LessonPathView lessons={d.lessons} items={d.items} reviews={[]} error="" isAdmin={false} language="${LANGUAGE.code}" onOpenLesson={()=>{}} onReload={async()=>{}} onLevelChange={()=>{}}/>,
};
const Page=PAGES[window.__kind];
const r=createRootRoute({component:()=><Outlet/>,notFoundComponent:()=><p>left the page</p>});
const p=createRoute({getParentRoute:()=>r,path:'/preview',component:()=><Page/>});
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
            contents: [...names]
              .map((name) =>
                name === "explainPhrase"
                  ? `export const explainPhrase=async()=>({ok:true,explanation:{lang:'other',translation_ar:window.__lang==='en'?'hello':'مرحبًا',pronunciation_ar:'',tip_ar:''}});`
                  : `export const ${name}=async()=>null;`,
              )
              .join("\n"),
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
  "src/components/rita-lessons/quiz-page",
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
  // Loaded by the page itself on the site, once a Japanese or Korean text shows.
  (JAPANESE ? await readFile(resolve(root, "src/assets/japanese-fonts.css"), "utf8") : "") +
  (KOREAN ? await readFile(resolve(root, "src/assets/korean-fonts.css"), "utf8") : "") +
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
  const kind = url.searchParams.get("kind") ?? "words";
  const json = JSON.stringify(DATA[kind]).replace(/</g, "\\u003c");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body class="edith-premium"><div id="app" ${kind === "study" || kind === "letters" ? 'style="height:100vh"' : ""}></div><script>window.__lang="${lang}";window.__kind="${kind}";window.__data=${json};localStorage.setItem("rita_learner_language",JSON.stringify("${lang}"));localStorage.setItem("uzyra-study-sound","off")</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const ARABIC = /[\u0600-\u06ff]/;
const SIZES = [
  ["phone", 390, 844],
  ["ipad", 834, 1194],
  ["laptop", 1280, 800],
];
let checks = 0;
const failures = [];

async function shot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 62 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

async function visit(size, lang, kind, look) {
  const [name, width, height] = size;
  const tag = `${level}-${kind}-${name}-${lang}`;
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  page.voiceAsked = [];
  await page.route("**/api/voice/**", (route) => {
    page.voiceAsked.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 502, body: "" });
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(`${origin}/preview?kind=${kind}&lang=${lang}`);
    await look(page, tag, lang);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    assert.ok(wide <= 1, `${tag}: scrolls sideways by ${wide}px`);
    assert.deepEqual(errors, [], tag);
    checks += 2;
  } catch (error) {
    failures.push(`${tag}: ${error.message}\n${errors.join("\n")}`);
    await shot(page, `${tag}-failed`).catch(() => {});
  } finally {
    await page.close();
  }
}

/** A text as the page writes it, without the line that says its sound. */
const written = (locator) =>
  locator.evaluate((element) => {
    const copy = element.cloneNode(true);
    for (const line of copy.querySelectorAll(".hy-sound")) line.remove();
    return copy.textContent;
  });

const LOOKS = {
  async path(page, tag, lang) {
    const heading = course.titles[course.layout[0].title];
    await page
      .getByText(
        lang === "en"
          ? heading.replace(/^Unit \d+: /, "")
          : course.layout[0].title.replace(/^[^:]+: /, ""),
      )
      .first()
      .waitFor({ timeout: 8000 });
    await shot(page, tag);
    checks += 1;
  },
  async words(page, tag, lang) {
    const first = words.words[0];
    await page.locator(".pwp-word").first().waitFor({ timeout: 8000 });
    const said = `${first.article ?? ""}${first.word}`.replace(/\s/g, "");
    const shown = (await page.locator(".pwp-head").first().innerText()).replace(/\s/g, "");
    assert.ok(shown.includes(first.word.replace(/\s/g, "")), `${tag}: ${shown} / ${said}`);
    const text = await page.locator(".pwp-card").first().innerText();
    assert.ok(text.includes(lang === "en" ? first.meaning_en : first.meaning), `${tag}: ${text}`);
    if (lang === "en") assert.doesNotMatch(text, ARABIC, tag);
    await page.waitForTimeout(500);
    await shot(page, tag);
    checks += 3;
    if (ARMENIAN) {
      // The sound line opens with A1 and stays away above it; the pill turns it round and it stays so.
      const lines = page.locator(".pwp-card .hy-sound");
      const pill = page.locator(".hy-switch");
      assert.equal(await lines.count(), SOUND_LINES ? 2 : 0, `${tag}: the word and its example`);
      await pill.click();
      assert.equal(await lines.count(), SOUND_LINES ? 0 : 2, `${tag}: turned round`);
      await pill.click();
      const face = await page
        .locator(".pwp-word")
        .first()
        .evaluate(async (element) => {
          await document.fonts.ready;
          return (
            [...document.fonts].some(
              (font) => font.status === "loaded" && /U\+53/i.test(font.unicodeRange),
            ) && getComputedStyle(element).textTransform === "none"
          );
        });
      assert.ok(face, `${tag}: the site's own Armenian letters`);
      // The speaker asks for the word's own recording, on a device without an Armenian voice.
      const list = await readFile(resolve(root, "public/voice/hy.txt"), "utf8");
      const place = readClips(list).get(textKey(first.word).slice(0, KEY_LETTERS));
      assert.ok(place, `${tag}: ${first.word} is recorded`);
      const wanted = `/api/voice/clips-hy/${place.join("-")}`;
      await page.locator(".pwp-says .pwp-say").first().click();
      // The page gets it ready as the card shows, so it may have been asked for before the tap.
      for (let i = 0; i < 50 && !page.voiceAsked.includes(wanted); i += 1)
        await page.waitForTimeout(100);
      assert.ok(page.voiceAsked.includes(wanted), `${tag}: the recording, not ${page.voiceAsked}`);
      checks += 5;
    }
    if (KOREAN) {
      // As in Armenian: the line opens with A1 and stays away above it; the pill turns it round.
      const lines = page.locator(".pwp-card .hy-sound");
      const pill = page.locator(".hy-switch");
      const { koreanSoundLine } = await import("../src/lib/korean.ts");
      // A word of one syllable has no line of its own: its sound may be what a question asks.
      const both = [first.word, first.example].filter((text) => koreanSoundLine(text)).length;
      assert.equal(await lines.count(), SOUND_LINES ? both : 0, `${tag}: the Latin lines`);
      await pill.click();
      assert.equal(await lines.count(), SOUND_LINES ? 0 : both, `${tag}: turned round`);
      await pill.click();
      assert.equal(await written(page.locator(".pwp-word").first()), first.word, tag);
      const face = await page
        .locator(".pwp-word .ko-text")
        .first()
        .evaluate(async (element) => {
          await document.fonts.ready;
          return (
            element.lang === "ko" &&
            [...document.fonts].some(
              (font) => font.status === "loaded" && /Noto Sans KR/.test(font.family),
            )
          );
        });
      assert.ok(face, `${tag}: the site's own Korean letters`);
      checks += 5;
    }
    if (JAPANESE) {
      const lines = page.locator(".pwp-card .hy-sound");
      const readings = page.locator(".pwp-card rt[data-rt]");
      const pill = page.locator(".hy-switch");
      const kanji = KANJI.test(first.word + first.example);
      const open = SOUND_LINES || READINGS;
      const looks = async (on, when) => {
        // The table of readings arrives a moment after the page.
        if (on && kanji) await readings.first().waitFor({ state: "attached", timeout: 5000 });
        assert.equal((await readings.count()) > 0, on && kanji, `${tag}: the readings, ${when}`);
        const wanted = on && level === "a1" && unit <= 10 ? 2 : 0;
        assert.equal(await lines.count(), wanted, `${tag}: the Latin lines, ${when}`);
      };
      await looks(open, "as the page opens");
      await pill.click();
      await looks(!open, "turned round");
      await pill.click();
      await looks(open, "turned back");
      // What a learner selects or a voice is given is the text without its reading.
      assert.equal(await written(page.locator(".pwp-word").first()), first.word, tag);
      const face = await page
        .locator(".pwp-word .ja-text")
        .first()
        .evaluate(async (element) => {
          await document.fonts.ready;
          return (
            element.lang === "ja" &&
            [...document.fonts].some(
              (font) => font.status === "loaded" && /Noto Sans JP/.test(font.family),
            )
          );
        });
      assert.ok(face, `${tag}: the site's own Japanese letters`);
      checks += 8;
    }
  },
  async quiz(page, tag, lang) {
    await page.locator(".pqp-question").waitFor({ timeout: 8000 });
    if (JAPANESE) {
      const question = page.locator(".pqp-question");
      assert.equal(await written(question), quiz.questions[0].stem, tag);
      const lines = await question.locator(".hy-sound").count();
      assert.equal(lines > 0, SOUND_LINES, `${tag}: the Latin line`);
    } else {
      const asked = (await page.locator(".pqp-question").innerText()).split("\n");
      assert.equal(asked[0], quiz.questions[0].stem);
      assert.equal(asked.length > 1, SOUND_LINES, `${tag}: ${asked.join(" / ")}`);
    }
    const options = quiz.questions[0].options;
    const wrong = options.findIndex((option) => !option.is_correct);
    await page.locator(".pqp-option").nth(wrong).click();
    await page.keyboard.press("Enter");
    if (!(await page.locator('.pqp-option[data-state="right"]').count()))
      await page.locator(".pqp-btn-dark, .pqp-foot button").first().click();
    await page.locator('.pqp-option[data-state="right"]').waitFor({ timeout: 5000 });
    const said = page.locator('.pqp-option[data-state="right"] .pqp-text');
    const right = JAPANESE ? await written(said) : (await said.innerText()).split("\n")[0];
    assert.equal(right, options.find((option) => option.is_correct).body, tag);
    const [arabic, english] = quiz.questions[0].explanation.split("\n");
    const body = await page.locator("main").innerText();
    assert.ok(body.includes(lang === "en" ? english : arabic), `${tag}: the reason`);
    assert.ok(!body.includes(lang === "en" ? arabic : english), `${tag}: one language only`);
    await page.waitForTimeout(500);
    await shot(page, tag);
    checks += 4;
  },
  async study(page, tag, lang) {
    const frame = page.frameLocator("iframe");
    await frame.locator("[data-seg]").first().waitFor({ timeout: 12000 });
    const text = await frame.locator("body").innerText();
    if (lang === "en")
      assert.doesNotMatch(text, ARABIC, `${tag}: only ${LANGUAGE.name_en} and English`);
    else assert.match(text, ARABIC, tag);
    await page.waitForTimeout(900);
    // Beside the guide (laptop), an Arabic name's words run from right to left.
    const title = page.locator("h1.ft-title");
    if (lang === "ar" && (await title.isVisible())) {
      const [first, second] = await title
        .locator(".ft-word")
        .evaluateAll((words) => words.map((word) => word.getBoundingClientRect().left));
      assert.ok(first > second, `${tag}: the name reads from right to left`);
      checks += 1;
    }
    if (ARMENIAN || KOREAN) {
      const shows = await frame
        .locator("[data-sound]")
        .first()
        .evaluate((element) => getComputedStyle(element, "::after").content !== "none");
      assert.equal(shows, SOUND_LINES, `${tag}: the sound lines`);
      checks += 1;
    }
    if (JAPANESE) {
      // The Latin lines are written only for the first units; the readings wherever there is kanji.
      const lines = await frame.locator("[data-sound]").count();
      assert.equal(lines > 0, SOUND_LINES, `${tag}: the Latin lines`);
      const readings = frame.locator("rt[data-rt]");
      assert.equal(
        (await readings.count()) > 0,
        KANJI.test(JSON.stringify(guide.content.sections)),
        `${tag}: a reading for its kanji`,
      );
      if (await readings.count()) {
        // The page turns them on a moment after the sheet opens.
        if (READINGS)
          await frame.locator("html[data-sounds]").waitFor({ state: "attached", timeout: 5000 });
        const display = await readings
          .first()
          .evaluate((element) => getComputedStyle(element).display);
        assert.equal(display !== "none", READINGS, `${tag}: the readings, ${display}`);
      }
      checks += 3;
    }
    await shot(page, tag);
    checks += 1;
  },
};
if (JAPANESE)
  /** «رتّب الجملة»: an order that is not the sentence's own, and just as right, is marked right. */
  LOOKS.order = async (page, tag) => {
    const [sentence] = DATA.order.content.sentences;
    const order = anyOrder(sentence.text).at(-1);
    await page.locator(".pwp-card").first().waitFor({ timeout: 8000 });
    for (let step = 0; step < 6 && !(await page.locator(".pwp-bank").count()); step++) {
      await page.locator(".pqp-foot .pqp-btn-dark").click();
      await page.waitForTimeout(250);
    }
    const bank = page.locator(".pwp-bank .pwp-tile");
    await bank.first().waitFor({ timeout: 5000 });
    const meaning = await page.locator(".pwp-meaning-sentence").innerText();
    assert.ok([sentence.meaning, sentence.meaning_en].includes(meaning), `${tag}: ${meaning}`);
    for (const phrase of order) {
      const tiles = await Promise.all(
        Array.from({ length: await bank.count() }, (_, i) => written(bank.nth(i))),
      );
      assert.ok(tiles.includes(phrase), `${tag}: ${phrase} in ${tiles.join(" / ")}`);
      await bank.nth(tiles.indexOf(phrase)).click();
      await page.waitForTimeout(120);
    }
    await page.locator('.pwp-line[data-state="right"]').waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
    await shot(page, tag);
    checks += 3;
  };
if (SOUND_LINES)
  LOOKS.letters = async (page, tag) => {
    const frame = page.frameLocator("iframe");
    await frame.locator("[data-seg]").first().waitFor({ timeout: 12000 });
    await page.waitForTimeout(900);
    // On a phone the table of letters can open on the lesson's next page.
    const next = page.getByRole("button", { name: /^(Next page|الصفحة الجاية)$/ });
    const row = JAPANESE
      ? /あ[^ぁ-ん]{0,12}a (?:as in|=)/
      : KOREAN
        ? /ㅏ[^ㄱ-ㅎㅓ]{0,14}a (?:as in|=)/
        : /Ա ա/;
    const table = async () => row.test(await frame.locator("body").innerText());
    if (!(await table()) && (await next.count())) {
      await next.click();
      await page.waitForTimeout(500);
    }
    assert.ok(await table(), `${tag}: the table of letters`);
    await shot(page, tag);
    checks += 1;
  };

try {
  for (const kind of Object.keys(LOOKS))
    await Promise.all(
      SIZES.flatMap((size) => ["ar", "en"].map((lang) => visit(size, lang, kind, LOOKS[kind]))),
    );
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
console.log(`${LANGUAGE.name_en} lessons ${code}: ${checks} checks passed (${engine}).`);
