// The shadowing page (/shadowing), the Repeat game (/repeat) and a lesson's words stop (/words),
// which speak in the same voice, offline: the real pages with a
// learner's flashcards in storage (one subject of 520), a pretend speech recogniser that "hears"
// whatever each step needs, and one real clip in place of all of them. Sign-in and the header are
// fixtures; nothing reaches the network. The pages run under an iPad's rules: a player or the
// device's voice that no tap has started stays silent, sound needs the "playback" session and the
// microphone needs it given back. Ticks subjects, listens to them, and walks a session through
// right, close, missing, unheard and "I said it right"; checks what is saved, that a card nobody
// heard is never "say it back", and that nothing moves from card to card; and takes pictures at
// phone, iPad (both ways) and laptop sizes in Arabic and English.
// Run: PLAYWRIGHT_MODULE=… BROWSER=webkit node scripts/check-shadowing.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { textKey } from "../src/lib/shadowing/cards.ts";
import { KEY_LETTERS } from "../src/lib/voice/voice-files.ts";
import { lookBoard, lookProgress } from "./shadowing-look.mjs";

const root = process.cwd();
const out = resolve(root, process.env.OUT_DIR || "output/shadowing");
await mkdir(out, { recursive: true });

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {useRouterState,createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {ShadowingPage} from './src/components/shadowing/ShadowingPage';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {RepeatPage} from './src/components/repeat/RepeatPage';
import {PathWordsPage} from './src/components/rita-lessons/words-page/PathWordsPage';
import {Route as StudyRoute} from './src/routes/study.index';
import {setLanguageScope} from './src/lib/language-scope';
setLanguageScope({active:window.__deck||'de',legacy:window.__deck||'de'});
const rootRoute=createRootRoute({component:()=> <Outlet/>});
const page=(path,component)=>createRoute({getParentRoute:()=>rootRoute,path,component});
const Shadow=()=>{const q=useRouterState({select:s=>s.location.search});return <ShadowingPage subject={q.subject} sub={q.sub} set={q.set}/>};
const router=createRouter({routeTree:rootRoute.addChildren([page('/shadowing',Shadow),page('/repeat',RepeatPage),page('/words',()=><PathWordsPage itemId="stop"/>),page('/study',StudyRoute.options.component),page('/games',()=><h1>Games</h1>)])});
createRoot(document.getElementById('app')).render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router}/></QueryClientProvider>);
`;
const FIXTURES = {
  "react-i18next": `export function useTranslation(){return {i18n:{language:window.__ui,changeLanguage(){}},t:k=>k}}`,
  useUiLanguage: `export function useUiLanguage(){return window.__ui}`,
  SiteHeader: `import React from 'react';export function SiteHeader(){return React.createElement('header',{style:{background:'#fff',color:'#111',height:64,display:'flex',alignItems:'center',padding:'0 24px'}},React.createElement('strong',{style:{letterSpacing:'.32em',fontSize:15}},'UZYWA'))}`,
  LessonCardSave: `export function LessonCardSave(){return null}`,
  // An Arabic learner: nothing on the words page is translated.
  useSiteTranslation: `export function useSiteTranslation(){return {language:null,visit:null,waiting:false,waitingMore:false,more(){}}}`,
  maker: `export function hurryClip(){}
export const onlyThisVoice=(lang)=>/^(hy|ja|ko)$/.test(lang)&&!speechSynthesis.getVoices().some((v)=>v.lang.startsWith(lang));
export const voiceTrouble=()=>null;
export const fetchEarly=()=>{};
export async function makeClip(text,lang,bring){if(bring!==false)window.__bring=true;return null}
export function bringVoice(){}
export function watchDownload(tell){window.__download=tell;tell(null);return ()=>{}}`,
  config: `export function getSupabasePublicConfig(){return {url:location.origin+'/store',publishableKey:'x'}}`,
};
const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "/assets/*", "/media/*"],
  loader: { ".woff2": "file", ".webp": "file", ".png": "file", ".svg": "file" },
  assetNames: "assets/[name]",
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^react-i18next$|[\\/]useUiLanguage$|[\\/]SiteHeader$|[\\/]LessonCardSave$|[\\/]useSiteTranslation$|^\.\/maker$|[\\/]voice[\\/]maker$|supabase[\\/]config$)/,
          },
          (args) => ({ path: args.path.split(/[\\/]/).pop(), namespace: "fixture" }),
        );
        // The flashcards page's server functions and the framework's server half: nothing is asked.
        b.onResolve({ filter: /(\.functions|^@tanstack\/react-start)$/ }, ({ path, importer }) =>
          /components[\\/]study[\\/]|usePlan|use-card-flags|study\.index/.test(importer)
            ? { path, namespace: "server" }
            : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: "server" }, () => ({
          contents:
            "module.exports=Object.create(new Proxy({},{get:(_,name)=>name==='useServerFn'?(ask)=>ask:async()=>[]}))",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
          contents: FIXTURES[path],
          resolveDir: root,
        }));
        b.onResolve(
          { filter: /integrations[\\/]supabase[\\/](client|legacy-client|lazy)$/ },
          () => ({
            path: "supabase",
            namespace: "supabase",
          }),
        );
        b.onLoad({ filter: /.*/, namespace: "supabase" }, () => ({
          contents: `const row=t=>t==='rita_path_items'?{title:'W1',language:window.__stop.language}:t==='rita_path_words'?{words:window.__stop.words,sentences:[],exercises:['reverse'],version:'v1'}:null;
const chain=t=>{const c=new Proxy({},{get:(_,k)=>k==='then'?undefined:k==='maybeSingle'?async()=>({data:row(t),error:null}):()=>c});return c};
export const supabase={from:chain,auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};export async function getLegacySupabase(){return supabase}export async function getSupabase(){return supabase}export async function preloadSupabase(){return supabase}`,
        }));
      },
    },
  ],
});
const outText = (end) => bundle.outputFiles.find((file) => file.path.endsWith(end))?.text ?? "";
const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const candidates = new Set();
for (const file of [
  "src/components/shadowing/ShadowingPage.tsx",
  "src/components/shadowing/ShadowSession.tsx",
  "src/components/shadowing/ShadowPicker.tsx",
  "src/components/shadowing/SubjectList.tsx",
  "src/components/shadowing/ReadyCard.tsx",
  "src/components/shadowing/CardsSheet.tsx",
  "src/components/shadowing/Pages.tsx",
  "src/components/shadowing/End.tsx",
  "src/components/shadowing/PickSheet.tsx",
  "src/components/shadowing/SideSheet.tsx",
  "src/components/shadowing/ListenPlayer.tsx",
  "src/components/shadowing/CardText.tsx",
  "src/components/repeat/RepeatPage.tsx",
  "src/components/rita-lessons/words-page/PathWordsPage.tsx",
  "src/routes/study.index.tsx",
  "src/components/common/PickerBoard.tsx",
  "src/components/language/LanguageScopeNote.tsx",
])
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css = compiler.build([...candidates]) + outText(".css");

// One of the site's own recordings stands in for every card's.
const { BUNDLED } = await import("../src/lib/voice/bundled.ts");
const clip = await readFile(resolve(root, `public/voice/de/${BUNDLED.de[0]}.mp3`));

// ── The learner's board ──
// 520 cards in the first subject, a sub-subject of the site's sample cards, which count like any
// other card, and smaller subjects, one of them with English cards among the German ones.
const numbered = (n, tag) =>
  Array.from({ length: n }, (_, i) => ({
    id: `${tag}${i}`,
    front: `Das ist Karte ${tag} ${i + 1}.`,
    back: `كرت ${i + 1}`,
  }));
const HOME = "بيت ومدينة";
const WORK = "شغل ومستشفى";
const BOARD = [
  [
    HOME,
    "البيت",
    [
      ...[
        ["Einen schönen Tag noch!", "يومك سعيد"],
        ["schön", "حلو\n\nDie Straße ist schön.\nالشارع حلو."],
        ["Der Zug hat zehn Minuten Verspätung.", "القطار متأخر عشر دقايق"],
        ["Ich möchte bitte zahlen.", "بدي أدفع لو سمحت"],
        [
          "die Brücke",
          "🌉 الجسر\nالجمع: die Brücken\n\nNach der Brücke ist die Kirche.\nبعد الجسر في الكنيسة.",
        ],
        ["Können Sie das bitte wiederholen?", "ممكن تعيدها لو سمحت؟"],
      ].map(([front, back], i) => ({ id: `r${i}`, front, back })),
      ...numbered(114, "a"),
    ],
  ],
  [HOME, "المدينة", numbered(96, "b")],
  [HOME, "المواصلات", numbered(88, "c")],
  [HOME, "الأكل والمطعم بكلمات أطول من المعتاد", numbered(104, "e")],
  [HOME, "التسوّق", numbered(62, "f")],
  [HOME, "الطقس", numbered(50, "g")],
  [WORK, "عند الدكتور", numbered(84, "d")],
  [
    WORK,
    "المقابلة",
    [...numbered(70, "m"), { id: "n1", front: "ملاحظة بالعربي", back: "بدون ألماني" }],
  ],
  ["Anatomie und Physiologie für das zweite Semester", "Knochen", numbered(33, "k")],
  [
    "Zwei Sprachen",
    "Mix",
    [
      {
        id: "z1",
        front: "I understand the philosopher is Socrates.",
        back: "Der Philosoph ist Sokrates.",
      },
      { id: "z2", front: "die Freiheit", back: "the freedom" },
      { id: "z3", front: "Wir gehen heute ins Kino.", back: "We are going to the cinema today." },
    ],
  ],
  [
    "Sample subject — German A1",
    "Sample · Greetings",
    [{ id: "demo-1-abc", front: "Guten Morgen!", back: "صباح الخير" }],
  ],
];
const ALL = 520 + 154 + 33 + 3 + 1;
// A words stop of a German lesson, with one word that nobody recorded, and one of a French lesson.
const word = (id, article, text, meaning, example) => ({
  id: `word-${id}`,
  word: text,
  article,
  meaning,
  example,
  example_ar: "مثال",
  emoji: "",
  audio: `words/0b6c1f7e-6f0a-4c39-9a64-5f3f3c1e2a10/word-${id}-w-abc.mp3`,
});
const STOPS = {
  de: [
    word(1, "der", "Hund", "كلب", "Der Hund schläft."),
    word(2, "die", "Katze", "قطة", "Die Katze trinkt Milch."),
    word(3, "das", "Quietschding", "لعبة", "Das Quietschding ist neu."),
    word(4, null, "laufen", "يركض", "Wir laufen nach Hause."),
  ],
  fr: [
    word(5, "le", "chien", "كلب", "Le chien dort."),
    word(6, "la", "maison", "بيت", "La maison est grande."),
    word(7, null, "manger", "ياكل", "Je veux manger."),
  ],
};
// The other languages: lesson cards, and as the last one a card that the learner wrote and nobody recorded.
const OTHERS = {
  fr: [
    ["l'eau", "💧 الماء\n\nL'eau est froide.\nالماء بارد."],
    ["le pain", "🍞 الخبز\n\nLe pain est très bon.\nالخبز زاكي كثير."],
    ["Ben... et toi, tu vas où ?", "طيب، وإنت، وين رايح؟"],
  ],
  es: [
    ["el centro", "المركز\n\nVivo en el centro.\nأسكن في المركز."],
    ["el perro", "🐕 الكلب\n\nMi perro es muy grande.\nكلبي كبير كثير."],
    ["¿Dónde está mi móvil?", "وين تلفوني؟"],
  ],
  hy: [
    ["տուն", "🏠 بيت\n\nԱյս տունը մեծ է։\nهذا البيت كبير."],
    ["ջուր", "💧 ماء\n\nՋուրը սառն է։\nالماء بارد."],
    ["Ես ուսանող եմ։", "أنا طالب."],
  ],
  ja: [
    ["信号", "🚦 إشارة\n\n信号\u200bは\u200b\u200b赤\u200bです。\nالإشارة حمراء."],
    ["おばあさん", "👵 الجدة\n\nおばあさん\u200bは  げんき\u200bです。\nالجدة بخير."],
    ["明日はイルビドに行きます。", "بكرا رايح على إربد."],
  ],
  ko: [
    ["딸", "👧 ابنة\n\n딸이 학교에 가요.\nابنتي تذهب إلى المدرسة."],
    ["신호등", "🚦 إشارة\n\n신호등이 빨간색이에요.\nالإشارة حمراء."],
    ["음... 내일 이르비드에 가요.", "امم، بكرا رايح على إربد."],
  ],
};
/** The second card said back with one slip: what is heard, and the sound the page should name. */
const SLIPS = {
  fr: ["le bain est très bon", "p"],
  es: ["mi pero es muy grande", "rr"],
  ja: ["おばさんは元気です", "long vowel"],
  ko: ["신호동이 빨간색이에요", null],
};
const SAID = [
  ...STOPS.de
    .filter((one) => one.id !== "word-3")
    .flatMap((one) => [[one.article, one.word].filter(Boolean).join(" "), one.example]),
  "Die Straße ist schön.",
  "Nach der Brücke ist die Kirche.",
  ...lookBoard("ar").flatMap(([, , cards]) => cards.map((card) => card.front)),
  ...BOARD.flatMap(([, , cards]) => cards.map((card) => card.front)),
];
const listOf = (texts) =>
  texts.map((text) => `${textKey(text).slice(0, KEY_LETTERS)} ${clip.length}`).join("\n");

const asked = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(outText(".js"));
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (/^\/voice\/\w\w\.txt$/.test(url.pathname)) {
    const lang = url.pathname.slice(7, 9);
    const cards = (OTHERS[lang] ?? []).slice(0, -1).map(([, back]) => back.split("\n")[2]);
    return res.end(
      listOf(lang === "de" ? SAID : lang === "hy" ? [...cards, "Ես ուսանող եմ։"] : cards),
    );
  }
  if (/^\/(api\/)?voice\//.test(url.pathname)) {
    res.setHeader("Content-Type", "audio/mpeg");
    return res.end(clip);
  }
  if (url.pathname.startsWith("/api/")) {
    asked.push("PAID " + url.pathname);
    res.statusCode = 500;
    return res.end();
  }
  if (/^\/(assets|fonts|media)\//.test(url.pathname)) {
    const name = url.pathname.split("/").pop();
    const made = bundle.outputFiles.find((file) => file.path.split(sep).pop() === name);
    if (name.endsWith(".woff2")) res.setHeader("Content-Type", "font/woff2");
    if (extname(name) === ".svg") res.setHeader("Content-Type", "image/svg+xml");
    try {
      const own = url.pathname.startsWith("/fonts/guides/")
        ? "public/fonts/guides"
        : "src/assets/fonts";
      return res.end(made?.contents ?? (await readFile(resolve(root, own, name))));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  const ui = url.searchParams.get("ui") === "en" ? "en" : "ar";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="${ui}" dir="${ui === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script>window.__ui="${ui}"</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) =>
  server.listen(process.argv.includes("--serve") ? 4182 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log(`Offline preview: ${origin}/shadowing and /repeat (?ui=en for English)`);
  await new Promise(() => {});
}

function seed({ board, stops, options }) {
  window.__stop = { language: options.stop ?? "de", words: stops[options.stop ?? "de"] };
  const deck = (window.__deck = options.deck ?? "de");
  const scoped = (key) => key.replace("rita_", `rita_@${deck}_`);
  const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-");
  if (!localStorage.getItem("uzywa_active_language")) {
    localStorage.setItem("uzywa_active_language", deck);
    localStorage.setItem("uzywa_legacy_language", deck);
    const subjects = [];
    for (const [subject, sub, cards] of board) {
      if (options.fresh) continue; // nothing saved yet: the site puts its own samples there
      if (options.empty) cards.length = 0;
      let row = subjects.find((s) => s.name === subject);
      if (!row) subjects.push((row = { name: subject, subs: [] }));
      row.subs.push({ name: sub });
      localStorage.setItem(scoped(`rita_fc_${slug(subject)}_${slug(sub)}`), JSON.stringify(cards));
    }
    if (subjects.length)
      localStorage.setItem(scoped("rita_study_subjects"), JSON.stringify(subjects));
  }

  if (options.progress) {
    localStorage.setItem(scoped("rita_shadowing"), JSON.stringify(options.progress.marks));
    localStorage.setItem(scoped("rita_shadowing_sets"), JSON.stringify(options.progress.sets));
  }

  // ── An iPad's rules ──
  window.__broken = []; // rules that the page broke
  window.__played = []; // each clip that sounded: how far it got
  window.__spoken = []; // what the device's own voice said
  window.__deafen = Boolean(options.mute); // the device refuses all sound
  let tapping = false;
  window.addEventListener(
    "click",
    () => {
      tapping = true;
      setTimeout(() => (tapping = false), 0);
    },
    true,
  );
  const session = { type: "auto" };
  Object.defineProperty(navigator, "audioSession", { configurable: true, value: session });
  const woken = new WeakSet();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (tapping) woken.add(this);
    if (window.__deafen || !woken.has(this))
      return Promise.reject(new DOMException("needs a tap", "NotAllowedError"));
    if (session.type !== "playback") window.__broken.push("played in the wrong session");
    const one = { from: this.currentSrc || this.src, reached: 0, pace: this.playbackRate };
    window.__played.push(one);
    const src = this.src;
    const look = () => {
      if (this.src === src) one.reached = Math.max(one.reached, this.currentTime);
      else this.removeEventListener("timeupdate", look);
    };
    this.addEventListener("timeupdate", look);
    return play.call(this);
  };
  let voiceWoken = false;
  const synth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => (options.voices ?? []).map((lang) => ({ lang, name: lang, voiceURI: lang })),
    resume() {},
    cancel() {
      const now = this.now;
      this.now = null;
      this.speaking = false;
      now?.onend?.({});
    },
    speak(one) {
      if (tapping) voiceWoken = true;
      if (window.__deafen || !voiceWoken) return;
      if (!one.text.trim()) return;
      this.now = one;
      this.speaking = true;
      setTimeout(() => {
        if (this.now !== one) return;
        window.__spoken.push({ text: one.text, lang: one.lang });
        one.onstart?.({});
        setTimeout(() => {
          if (this.now !== one) return;
          this.now = null;
          this.speaking = false;
          one.onend?.({});
        }, 700);
      }, 60);
    },
  };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: synth });
  window.SpeechSynthesisUtterance = function (text) {
    this.text = text;
  };

  // The recogniser hears what the check tells it to; the microphone is always allowed.
  window.__heard = "";
  window.__starts = 0;
  class Ear {
    start() {
      window.__starts += 1;
      if (session.type === "playback") window.__broken.push("listened in the wrong session");
      this.timer = setTimeout(() => {
        const text = typeof window.__heard === "function" ? window.__heard() : window.__heard;
        const words = text.split(" ").filter(Boolean);
        words.forEach((_, i) =>
          setTimeout(() => {
            if (!this.over)
              this.onresult?.({ results: [[{ transcript: words.slice(0, i + 1).join(" ") }]] });
          }, 40 * i),
        );
      }, 120);
    }
    stop() {
      if (this.over) return;
      this.over = true;
      clearTimeout(this.timer);
      setTimeout(() => this.onend?.(), 20);
    }
    abort() {
      this.stop();
    }
  }
  window.webkitSpeechRecognition = Ear;
  window.SpeechRecognition = Ear;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
  });
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const SIZES = { phone: [390, 760], ipad: [1194, 720], upright: [834, 1080], laptop: [1440, 800] };
const only = process.env.ONLY?.split(",");

let current = "";
async function open(path, [width, height], options = {}) {
  const job = current;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.job = job;
  const errors = [];
  page.errors = errors;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url()))
      errors.push("remote " + r.url());
  });
  await page.addInitScript(seed, { board: options.board ?? BOARD, stops: STOPS, options });
  await page.goto(origin + path);
  return { page, errors, close: () => context.close() };
}
const noRuleBroken = async (page, errors, name) => {
  assert.deepEqual(errors, [], name);
  assert.deepEqual(await page.evaluate(() => window.__broken), [], `${name}: an iPad's rules`);
};
async function shot(page, name, fullPage = false) {
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 1, `${name}: ${wide}px sideways`);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll(".sh main button, .sh-play button")]
      .filter((b) => b.offsetParent && (b.offsetHeight < 43 || b.offsetWidth < 43))
      .map((b) => b.textContent || b.getAttribute("aria-label")),
  );
  assert.deepEqual(small, [], `${name}: buttons too small to tap`);
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), fullPage });
  // Copies printed into the job's log, for a reader who can't download the artifact.
  if (process.env.PRINT_PREVIEW && new RegExp(process.env.PRINT_PREVIEW).test(name)) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 72, fullPage });
    console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
  }
}
const until = (page, phase) =>
  page.waitForFunction((p) => document.querySelector(".sh-card")?.dataset.phase === p, phase, {
    timeout: 15000,
  });
const press = (page, ar, en) =>
  page.locator(".sh-controls").getByRole("button", { name: new RegExp(`${ar}|${en}`) });
/** Where the card, the words and the buttons are: the same on every card. */
const places = (page) =>
  page.evaluate(() =>
    [".sh-card", ".sh-line", ".sh-controls"].map((name) => {
      const box = document.querySelector(name).getBoundingClientRect();
      return [Math.round(box.top), name === ".sh-line" ? 0 : Math.round(box.height)].join("+");
    }),
  );
const subject = (page, name) => page.locator(".sh-subject").filter({ hasText: name });
const pickSheet = async (page) => {
  await page.locator(".sh-tools .sh-pill").click();
  await page.locator(".sh-sheet .sh-subject").first().waitFor();
};
/** How many cards the sheet would put on the stage. */
const count = async (page) =>
  Number((await page.locator(".sh-sheet footer .sh-go").innerText()).match(/\d+/)?.[0]);
const ready = async (page) => {
  await page.locator(".sh-sheet footer .sh-go").click();
  await page.locator(".sh-sheet").waitFor({ state: "detached" });
};
const closeSheet = async (page) => {
  await page.locator(".sh-sheet > header button").click();
  await page.locator(".sh-sheet").waitFor({ state: "detached" });
};
/** A subject's row in the list, and a sub-subject's under it. */
const tile = (page, name) => page.locator(".sh-list > ul > li > .sh-row").filter({ hasText: name });
const inner = (page, name) => page.locator(".sh-list ul ul .sh-row").filter({ hasText: name });
/** Every session one after another: on a phone it waits in the sheet of sentences. */
const listenAll = async (page) => {
  const here = page.locator(".sh-ready .is-all");
  await here.waitFor({ state: "attached" });
  if (await here.isVisible()) return here.click();
  await cardsSheet(page);
  await page.locator(".sh-sheet .is-all").click();
};
/** The session that is ready. */
const onStage = (page, n, of) =>
  page
    .locator(".sh-lead", { hasText: new RegExp(`(الجلسة|Session) ${n} (من|of) ${of}`) })
    .waitFor({ timeout: 8000 });
const cardsSheet = async (page) => {
  await page.locator(".is-cards").click();
  await page.locator(".sh-cards").waitFor();
};
const inSheet = (page) => page.locator(".sh-cards li button");
/** The card with what is ready is whole and in sight, and no words run out of their place. */
const wholePage = async (page, name) => {
  const [inSight, spills] = await page.evaluate(() => {
    const box = document.querySelector(".sh-ready").getBoundingClientRect();
    return [
      box.left >= -1 &&
        box.right <= innerWidth + 1 &&
        box.bottom <= innerHeight + 1 &&
        box.top >= 0,
      [...document.querySelectorAll(".sh-what, .sh-ready button, .sh-row")]
        .filter((one) => one.scrollWidth > one.clientWidth + 1)
        .map((one) => one.textContent),
    ];
  });
  assert.ok(inSight, `${name}: the card that is ready is cut`);
  assert.deepEqual(spills, [], `${name}: words run out of their place`);
};

/** Picks several things in the sheet, and what was picked comes on the stage and is remembered. */
async function picker(size, ui) {
  const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES[size]);
  const name = `${size}-${ui}`;
  await page.locator(".sh-ready").waitFor();
  assert.equal(
    await page.locator(".sh-list > ul > li").count(),
    5,
    "the sample cards are there too",
  );
  await onStage(page, 1, Math.ceil(ALL / 30));
  await wholePage(page, name);
  await shot(page, `${name}-open`, true);
  // Found by a sub-subject's name: its subject is shown with it, and a tap makes it ready.
  const find = page.locator(".sh-tools .sh-find input");
  await find.fill("مواصلات");
  assert.equal(await page.locator(".sh-row").count(), 2);
  await inner(page, "المواصلات").click();
  await onStage(page, 1, 3);
  await find.fill("knoch");
  await tile(page, "Anatomie").click();
  await onStage(page, 1, 2);
  await find.fill("");
  await page.reload();
  await pickSheet(page);
  assert.equal(await page.locator(".sh-kept").count(), 0, "nothing kept yet");
  assert.equal(await count(page), ALL, "nothing ticked is all of it");
  await subject(page, WORK).locator("header .sh-box").click();
  assert.equal(await count(page), 154);
  await subject(page, HOME).locator(".sh-name").click();
  const town = page.locator(".sh-one").filter({ hasText: "المدينة" });
  if (!(await town.count())) await subject(page, HOME).locator(".sh-name").click();
  await town.click();
  assert.equal(await count(page), 154 + 96, "from two subjects");
  assert.equal(
    await subject(page, HOME).locator("header .sh-box").getAttribute("aria-checked"),
    "mixed",
  );
  await shot(page, `${name}-picked`);
  await page.locator(".sh-sheet .sh-find input").fill("knoch");
  assert.equal(await page.locator(".sh-one").count(), 1);
  await page.locator(".sh-one").click();
  await page.locator(".sh-sheet .sh-find input").fill("");
  assert.equal(await count(page), 154 + 96 + 33);
  await ready(page);
  await onStage(page, 1, 10);
  await page.reload();
  await onStage(page, 1, 10);
  await pickSheet(page);
  assert.equal(await count(page), 154 + 96 + 33, "remembered");
  await page.locator(".sh-sheet .sh-link").click();
  assert.equal(await count(page), ALL);
  // Closing it without the button changes nothing.
  await closeSheet(page);
  await onStage(page, 1, 10);
  await noRuleBroken(page, errors, name);
  await close();
}

/** A big subject in sessions of thirty: finishing them, leaving, coming back, and the ten kept. */
async function sessions(size, ui) {
  const ar = ui === "ar";
  const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES[size]);
  const name = `${size}-${ui}-sets`;
  const lead = () => page.locator(".sh-lead").innerText();
  const stored = (on) =>
    on.evaluate(() => JSON.parse(localStorage.getItem("rita_@de_shadowing_sets") ?? "[]"));
  await tile(page, HOME).click();
  await onStage(page, 1, 18);
  assert.equal(await page.locator(".sh-parts li").count(), 18, "a number for each session");
  assert.equal((await stored(page)).length, 0, "looking keeps nothing");
  await page.waitForTimeout(700);
  await wholePage(page, name);
  await shot(page, `${name}-start`);
  // Another page comes on the stage with a tap, and this one again.
  await page.locator(".sh-parts li").nth(1).locator("button").click();
  await onStage(page, 2, 18);
  await page.waitForTimeout(700);
  await wholePage(page, `${name} second`);
  await page.locator(".sh-parts li").nth(0).locator("button").click();
  await onStage(page, 1, 18);
  await cardsSheet(page);
  assert.equal(await inSheet(page).count(), 30);
  await shot(page, `${name}-cards`);
  await closeSheet(page);

  // Listening: a card is ticked in the player, and hearing the last card finishes the session.
  await page.locator(".is-listen").click();
  await page.locator(".sh-queue li").first().waitFor();
  assert.match(await page.locator(".sh-count").innerText(), /1\/30/);
  await page.locator(".sh-queue [role=checkbox]").nth(1).click();
  await page.locator(".sh-queue [role=checkbox][aria-checked=true]").waitFor();
  await shot(page, `${name}-player`);
  await press(page, "الكرت اللي قبله", "Card before").click();
  await onStage(page, 2, 18);
  assert.equal((await stored(page)).length, 1, "kept since it was started");
  assert.equal((await stored(page))[0].done.slice(0, 2), "10", "heard to the end");

  // Speaking: 28 ticked by hand, so only two are left to say; one goes well and one does not.
  await cardsSheet(page);
  for (let i = 2; i < 30; i += 1) await inSheet(page).nth(i).click();
  const right = await inSheet(page).nth(0).locator("bdi").innerText();
  await closeSheet(page);
  assert.match(await lead(), ar ? /ضايل 2 من 30/ : /2 of 30 left/);
  await page.evaluate((text) => {
    window.__heard = () =>
      document.querySelector(".sh-line").getAttribute("aria-label") === text ? text : "das ist";
  }, right);
  await page.locator(".is-speak").click();
  await page.locator(".sh-count", { hasText: "1/2" }).waitFor();
  await until(page, "right");
  await until(page, "judged");
  await press(page, "الكرت اللي بعده", "Next card").click();
  await until(page, "judged");
  await press(page, "الكرت اللي بعده", "Next card").click();
  await page.locator(".sh-end").waitFor();
  assert.match(await page.locator(".sh-end .sh-go").first().innerText(), /3/, "on to the third");
  await shot(page, `${name}-end`, true);
  await page.locator(".sh-end .sh-link").click();
  await onStage(page, 3, 18);
  await page.waitForTimeout(700);
  await shot(page, `${name}-later`);
  assert.equal((await stored(page))[0].done.slice(0, 3), "120", "spoken to the end");

  // The hard one waits in the review.
  await page.locator(".is-review").click();
  await page.locator(".sh-lead", { hasText: ar ? "مراجعة" : "Review" }).waitFor();
  await cardsSheet(page);
  assert.equal(await inSheet(page).count(), 1);
  assert.equal(await page.locator('.sh-cards [data-light="amber"]').count(), 1);
  await closeSheet(page);
  await page.waitForTimeout(700);
  await shot(page, `${name}-review`);

  // A finished one opens again, and can be called unfinished and finished by hand.
  await page.locator(".sh-parts li").nth(1).locator("button").click();
  await onStage(page, 1, 18);
  await page.locator(".is-listen").click();
  await page.locator(".sh-queue li").first().waitFor();
  await page.locator(".sh-top button").click();
  await onStage(page, 1, 18);
  await cardsSheet(page);
  assert.ok((await page.locator(".sh-sheet time").count()) === 3, "picked, started, last time");
  const hand = page.locator(".sh-sheet footer .sh-pill").first();
  await hand.click();
  assert.equal((await stored(page))[0].done[0], "0", "open again");
  await hand.click();
  assert.equal((await stored(page))[0].done[0], "4");
  await closeSheet(page);

  // The tab is closed and the page opened again: everything is where it was.
  const again = await page.context().newPage();
  again.job = page.job;
  again.on("pageerror", (error) => errors.push(error.message));
  await again.addInitScript(seed, { board: BOARD, stops: STOPS, options: {} });
  await page.close();
  await again.goto(`${origin}/shadowing?ui=${ui}`);
  await onStage(again, 3, 18);
  await again.waitForTimeout(700);
  await shot(again, `${name}-back`);
  const [{ id }] = await stored(again);
  await tile(again, WORK).click();
  await onStage(again, 1, 6);
  await tile(again, HOME).click(); // as it was left
  await onStage(again, 3, 18);
  await tile(again, WORK).click();
  await onStage(again, 1, 6);
  await again.goto(`${origin}/shadowing?ui=${ui}&set=${id}`);
  await onStage(again, 3, 18);
  await again
    .locator(".sh-parts li")
    .last()
    .locator("button")
    .evaluate((node) => node.click());
  await onStage(again, 18, 18);
  await again.waitForTimeout(900);
  await wholePage(again, `${name} last`);
  await cardsSheet(again);
  assert.equal(await inSheet(again).count(), 10, "the last ten cards");
  await closeSheet(again);

  // A set from before the dates were kept shows none.
  if (size === "phone") {
    await again.evaluate(() => {
      const key = "rita_@de_shadowing_sets";
      const [{ times, ...set }] = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify([{ ...set, id: "old" }]));
    });
    await again.goto(`${origin}/shadowing?ui=${ui}&set=old`);
    await onStage(again, 3, 18);
    await cardsSheet(again);
    assert.equal(await again.locator(".sh-sheet time").count(), 0, "no made-up date");
    await closeSheet(again);
  }

  // Ten more picks: the oldest makes room, and its ticks are still there when it is picked anew.
  if (size === "ipad") {
    const start = async () => {
      await again.locator(".is-listen").click();
      await again.locator(".sh-queue li").first().waitFor();
      await again.locator(".sh-top button").click();
      await again.locator(".sh-ready").waitFor();
    };
    for (let i = 0; i < 9; i += 1) {
      await pickSheet(again);
      if (await again.locator(".sh-sheet .sh-link").count())
        await again.locator(".sh-sheet .sh-link").click();
      for (const one of [HOME, WORK, "Anatomie"]) {
        const head = subject(again, one).locator(".sh-name");
        if ((await head.getAttribute("aria-expanded")) === "false") await head.click();
      }
      await again.locator(".sh-one").nth(i).click();
      await ready(again);
      await start();
    }
    await pickSheet(again);
    await again.locator(".sh-sheet .sh-link").click(); // everything: the eleventh
    await ready(again);
    await start();
    assert.equal((await stored(again)).filter((one) => one.cards.length > 210).length, 10);
    assert.ok(!(await stored(again)).some((one) => one.id === id), "the oldest one is gone");
    await shot(again, `${name}-ten`, true);
    await pickSheet(again);
    assert.equal(await again.locator(".sh-kept li").count(), 1, "only a pick that is no row");
    await again.locator(".sh-kept li button").click();
    await again.locator(".sh-sheet").waitFor({ state: "detached" });
    await tile(again, HOME).click();
    await onStage(again, 3, 18).catch(() => onStage(again, 1, 18));
    await again
      .locator(".sh-parts li")
      .nth(2)
      .locator("button")
      .evaluate((node) => node.click());
    await again.locator(".sh-lead", { hasText: /2 (من|of) 18/ }).waitFor();
    await cardsSheet(again);
    assert.match(await again.locator(".sh-sheet header p").innerText(), /29/, "its ticks stayed");
    await closeSheet(again);
  }
  await noRuleBroken(again, errors, name);
  await close();
}

/** The hands-free player over the whole board. */
async function listen(size, ui) {
  const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES[size]);
  const name = `${size}-${ui}`;
  const at = async () => Number((await page.locator(".sh-count").innerText()).split("/")[0]);
  const reach = (n) =>
    page.waitForFunction(
      (want) => Number(document.querySelector(".sh-count").textContent.split("/")[0]) === want,
      n,
      { timeout: 15000 },
    );
  const settled = async () => {
    await page.waitForTimeout(650);
    return page.evaluate(() =>
      Math.round(document.querySelector(".sh-line").getBoundingClientRect().top),
    );
  };
  await listenAll(page);
  await page.locator(".sh-queue li").first().waitFor();
  assert.ok((await page.locator(".sh-queue li").count()) < 40, "the list draws what is seen");
  const before = await settled();
  await shot(page, `${name}-player`);
  // While the lines move on, none lies on another.
  const piled = await page.evaluate(async () => {
    const end = performance.now() + 4000;
    let worst = 0;
    while (
      performance.now() < end &&
      Number(document.querySelector(".sh-count").textContent.split("/")[0]) < 3
    ) {
      const lines = [...document.querySelectorAll(".sh-queue li")].map((li) =>
        li.getBoundingClientRect(),
      );
      lines.sort((a, b) => a.top - b.top);
      lines.forEach((one, n) => n && (worst = Math.max(worst, lines[n - 1].bottom - one.top)));
      await new Promise(requestAnimationFrame);
    }
    return worst;
  });
  assert.ok(piled <= 2, `a line lies ${piled}px on another`);
  await reach(3); // by itself
  assert.ok(Math.abs((await settled()) - before) <= 2, "the line being said stays in its place");
  const sounded = await page.evaluate(
    () => window.__played.filter((one) => one.from.startsWith("blob:") && one.reached > 0.5).length,
  );
  assert.ok(sounded >= 2, `${sounded} clips were really heard`);
  assert.equal(await page.evaluate(() => window.__starts), 0, "no microphone");

  await page.locator(".sh-queue button").filter({ hasText: "Können Sie das" }).click();
  await reach(6);
  await page.locator(".sh-options").click();
  await page.locator(".sh-how button", { hasText: "1.25" }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__played.at(-1).pace), 1.25);
  await page.locator(".sh-how .sh-kinds").nth(1).locator("button").nth(1).click();
  await shot(page, `${name}-options`);
  const seen = await page.evaluate(() =>
    [".sh-how", ".sh-queue li[data-now]"].map(
      (one) => Number(getComputedStyle(document.querySelector(one)).opacity) >= 0.25,
    ),
  );
  assert.deepEqual(seen, [true, true], "the options and the line being said are in sight");
  const away = () => page.locator(".sh-away").click({ position: { x: 4, y: 4 } });
  await away();
  await page.locator(".sh-how").waitFor({ state: "detached" });
  await press(page, "إيقاف", "Pause").click();
  const stopped = await at();
  await page.waitForTimeout(1500);
  assert.equal(await at(), stopped, "paused");
  const shuffle = async () => {
    await page.locator(".sh-options").click();
    await page.getByRole("switch", { name: /خلط|Shuffle/ }).click();
    await away();
  };
  await shuffle();
  await reach(1);
  await press(page, "الكرت اللي قبله", "Card before").click();
  await reach(ALL);
  assert.ok(Math.abs((await settled()) - before) <= 2, "the last line stands there too");
  await shot(page, `${name}-player-end`);
  await shuffle();
  const left = await at();
  await page.locator(".sh-top button").click();
  // It starts again where it stopped.
  await listenAll(page);
  await reach(left);

  // The last card ends it.
  await page.locator(".sh-top button").click();
  await tile(page, "Zwei Sprachen").click();
  await page.locator(".sh-title", { hasText: "Zwei" }).waitFor();
  await page.locator(".is-listen").click();
  await reach(3);
  await page.locator(".sh-ready").waitFor({ timeout: 25000 });
  const spoken = await page.evaluate(() => window.__spoken);
  assert.ok(
    spoken.length && spoken.every((one) => one.lang === "en-US" && /Socrates/.test(one.text)),
    "the English card is said in English: " + JSON.stringify(spoken),
  );
  await noRuleBroken(page, errors, name);
  await close();
}

/** Walks a sub-subject's new cards, which come in the board's order: the written ones first. */
async function session(size, ui) {
  const ar = ui === "ar";
  const { page, errors, close } = await open(
    `/shadowing?ui=${ui}&subject=${encodeURIComponent(HOME)}&sub=${encodeURIComponent("البيت")}`,
    SIZES[size],
  );
  const name = `${size}-${ui}`;
  await onStage(page, 1, 4);
  assert.match(await page.locator(".sh-title").innerText(), /البيت/, "what was sent is here");
  assert.match(await page.locator(".sh-under").innerText(), new RegExp(HOME));
  // What the learner says to each card, known before the card comes; anything else is silence.
  await page.evaluate(() => {
    window.__say = {
      "Einen schönen Tag noch!": "einen schönen tag noch",
      "Die Straße ist schön.": "die straße ist schon",
      "Der Zug hat zehn Minuten Verspätung.": "der zug hat zehn",
      "Nach der Brücke ist die Kirche.": "nach der brucke ist die kirche",
      "Können Sie das bitte wiederholen?": "können sie das bitte wiederholen",
    };
    window.__heard = () =>
      window.__say[document.querySelector(".sh-line").getAttribute("aria-label")] ?? "";
  });
  await page.locator(".is-speak").click();
  await until(page, "speaking");
  const before = await places(page);
  const still = async (when) =>
    assert.equal(
      String(await places(page)),
      String(before),
      `nothing moved: ${when}: ${before} became ${await places(page)}`,
    );
  await shot(page, `${name}-listen`);
  await until(page, "right");
  await still("right");
  await shot(page, `${name}-right`);

  await until(page, "judged");
  assert.match(await page.locator(".sh-line span[data-look=near]").innerText(), /schön/);
  assert.match(await page.locator(".sh-help").innerText(), /schon/);
  await still("close");
  await shot(page, `${name}-close`);
  // Its meaning is one tap away, and another puts it away again.
  await page.locator(".sh-show").click();
  await page.locator(".sh-meaning").waitFor();
  await page.locator(".sh-show").click();
  assert.equal(await page.locator(".sh-meaning").count(), 0);
  // Tried again and right: it comes back tomorrow.
  await page.evaluate(() => (window.__say["Die Straße ist schön."] = "die straße ist schön"));
  await press(page, "جرّب", "Try again").click();
  await until(page, "right");

  await until(page, "judged");
  assert.equal(await page.locator(".sh-line span[data-look=miss]").count(), 2);
  await still("missing");
  await shot(page, `${name}-missing`);
  const next = press(page, "الكرت اللي بعده", "Next card");
  await next.click();
  assert.equal(await page.locator('.sh-lights [data-light="lit"]').count(), 2);
  assert.equal(await page.locator('.sh-lights [data-light="amber"]').count(), 1);

  await until(page, "listening");
  await until(page, "judged");
  await still("silent");
  await shot(page, `${name}-silent`);
  await next.click();
  await until(page, "judged");
  await page.locator(".sh-mine").click();
  await page.locator(".sh-controls .sh-slow").click();
  await until(page, "speaking");
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__played.at(-1).pace), 0.75, "slow");
  await press(page, "إيقاف", "Pause").click();
  await until(page, "paused");
  await press(page, "جرّب", "Try again").click();
  await until(page, "right");

  const marks = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rita_@de_shadowing") ?? "{}"),
  );
  const kinds = Object.values(marks)
    .map((m) => `${m[0]}${m[2]}`)
    .sort();
  // Right first time twice (10, 10), later (11), wrong (01), "I said it right" (10); unheard: none.
  assert.deepEqual(kinds, ["01", "10", "10", "10", "11"], "what was saved");

  // The rest are skipped unheard; the wrong one comes once more at the end, and is said right.
  await page.evaluate(
    () =>
      (window.__say["Der Zug hat zehn Minuten Verspätung."] =
        "der zug hat zehn minuten verspätung"),
  );
  for (let i = 0; i < 60 && !(await page.locator(".sh-end").count()); i += 1) {
    if (
      await page
        .locator(".sh-tags")
        .filter({ hasText: ar ? "مرة ثانية" : "Once more" })
        .count()
    ) {
      await still("once more");
      await until(page, "right");
      break;
    }
    if (await next.isEnabled()) await next.click();
    await page.waitForTimeout(120);
  }
  await page.locator(".sh-end").waitFor({ timeout: 15000 });
  assert.match(await page.locator(".sh-end h1").innerText(), /2\/30/);
  assert.match(await page.locator(".sh-sound strong").innerText(), /ö|ü/);
  await page.waitForTimeout(900);
  await shot(page, `${name}-end`, true);
  await page.locator(".sh-end .sh-link").click();
  await onStage(page, 2, 4);
  await noRuleBroken(page, errors, name);
  await close();
}

/** A new learner: only the site's ten sample cards, and one session of them that is kept. */
async function samples(size, ui) {
  const ar = ui === "ar";
  const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES[size], { fresh: true });
  const name = `${size}-${ui}-samples`;
  await page.locator(".sh-ready").waitFor();
  assert.equal(await page.locator(".sh-parts li").count(), 0, "one session needs no number");
  assert.match(await page.locator(".sh-lead").innerText(), /10/);
  await page.locator(".sh-hint").waitFor(); // how it works, for whoever is new
  await wholePage(page, name);
  await shot(page, name);
  // One sub-subject of six, straight into its session.
  await pickSheet(page);
  assert.equal(await page.locator(".sh-one").count(), 2, "both sample sub-subjects");
  await page
    .locator(".sh-one[aria-checked=true]")
    .last()
    .click()
    .catch(() => {});
  if ((await count(page)) !== 6) {
    const link = page.locator(".sh-sheet .sh-link");
    if (await link.count()) await link.click();
    await page.locator(".sh-one").first().click();
  }
  assert.equal(await count(page), 6);
  await ready(page);
  await page.locator(".sh-lead", { hasText: /6/ }).waitFor();
  await cardsSheet(page);
  assert.equal(await inSheet(page).count(), 6);
  await closeSheet(page);
  await shot(page, `${name}-session`);
  await page.evaluate(
    () => (window.__heard = () => document.querySelector(".sh-line").getAttribute("aria-label")),
  );
  await page.locator(".is-speak").click();
  await page.locator(".sh-count", { hasText: "1/6" }).waitFor();
  await until(page, "right");
  await page.locator(".sh-count", { hasText: "2/6" }).waitFor();
  await shot(page, `${name}-speak`);
  await page.locator(".sh-end").waitFor({ timeout: 60000 });
  await page.locator(".sh-end button").last().click();
  await page.locator(".sh-lead", { hasText: ar ? "خلصتها" : "finished" }).waitFor();
  await cardsSheet(page);
  assert.equal(await page.locator('.sh-cards [data-light="lit"]').count(), 6);
  await closeSheet(page);
  await shot(page, `${name}-done`);
  // All ten are another session, and what was said counts in it.
  await pickSheet(page);
  await page.locator(".sh-sheet .sh-link").click();
  await ready(page);
  await page.locator(".sh-lead", { hasText: ar ? /ضايل 4 من 10/ : /4 of 10 left/ }).waitFor();
  await shot(page, `${name}-kept`);
  await page.locator(".is-listen").click();
  await page.locator(".sh-queue li").first().waitFor();
  assert.match(await page.locator(".sh-count").innerText(), /\/10/);
  await noRuleBroken(page, errors, name);
  await close();
}

/** Sessions kept before the sample cards counted stay as they were: finished, and no card more. */
async function before() {
  const { page, errors, close } = await open("/shadowing?ui=en", SIZES.ipad);
  const start = async () => {
    await page.locator(".is-listen").click();
    await page.locator(".sh-queue li").first().waitFor();
    await page.locator(".sh-top button").click();
    await page.locator(".sh-ready").waitFor();
  };
  await start();
  const kept = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("rita_@de_shadowing_sets"))[0]);
  const made = await kept();
  assert.equal(made.cards.length, ALL * 7, "a new one holds them");
  await page.evaluate(
    ([all, set]) =>
      localStorage.setItem(
        "rita_@de_shadowing_sets",
        JSON.stringify([
          { ...set, cards: set.cards.slice(0, all * 7), done: "2".repeat(set.done.length) },
        ]),
      ),
    [ALL - 1, made],
  );
  await page.goto(`${origin}/shadowing?ui=en`);
  await page.locator(".sh-lead", { hasText: "finished" }).waitFor();
  await start();
  const after = await kept();
  assert.deepEqual([after.cards.length, after.done], [(ALL - 1) * 7, "2".repeat(made.done.length)]);
  await noRuleBroken(page, errors, "kept before");
  await close();
}

/** The flashcards page's session card (its own styles): a long "From" stays inside, Flagged too. */
async function sessionCard() {
  const page = await browser.newPage({ viewport: { width: 1194, height: 400 } });
  const styles = await readFile(resolve(root, "src/components/study/flashcards-page.css"), "utf8");
  await page.setContent(
    `<style>${styles}</style><div class="fc-page"><section class="fc-session" style="width:350px;box-sizing:border-box"><dl class="fc-rows"><div><dt>From</dt><dd>Sample subject — German A1 · Sample · Greetings</dd></div><div><dt>Flagged</dt><dd>0</dd></div></dl></section></div>`,
  );
  const out = await page.evaluate(() => {
    const right = (node) => node.getBoundingClientRect().right;
    const edge = right(document.querySelector(".fc-session"));
    return [...document.querySelectorAll("dd")].filter((dd) => right(dd) > edge).length;
  });
  assert.equal(out, 0, "a line runs out of the session card");
  await page.close();
}

async function others() {
  for (const ui of ["ar", "en"]) {
    const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES.phone, { empty: true });
    await page.locator(".sh-empty").waitFor();
    await shot(page, `empty-${ui}`, true);
    assert.deepEqual(errors, [], "empty");
    await close();
  }
  // Going to another tab while a card is finishing must not freeze the session.
  const { page, errors, close } = await open(
    "/shadowing?ui=ar&subject=" + encodeURIComponent(WORK),
    SIZES.upright,
  );
  await onStage(page, 1, 6);
  await pickSheet(page);
  await page.locator(".sh-left").waitFor(); // the card that cannot be said is told of
  await closeSheet(page);
  await page.evaluate(() => (window.__heard = "das ist karte d 1"));
  await page.locator(".is-speak").click();
  await until(page, "right");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.locator(".sh-count", { hasText: "2/30" }).waitFor({ timeout: 5000 });
  await noRuleBroken(page, errors, "another tab");
  await close();
}

/** No recording can be reached: the device's own voice says it, in the card's own language. */
async function deviceVoice() {
  const { page, errors, close } = await open(
    "/shadowing?ui=ar&subject=" + encodeURIComponent("Zwei Sprachen"),
    SIZES.ipad,
  );
  await page.route("**/api/voice/**", (route) => route.fulfill({ status: 502, body: "" }));
  await page.locator(".sh-title", { hasText: "Zwei" }).waitFor();
  // Said back rightly, whichever card is on.
  await page.evaluate(
    () => (window.__heard = () => document.querySelector(".sh-line").getAttribute("aria-label")),
  );
  await page.locator(".is-speak").click();
  await page.locator(".sh-aside").waitFor({ timeout: 15000 });
  await shot(page, "ipad-ar-device-voice");
  await until(page, "right"); // heard and judged in English
  await page.locator(".sh-count", { hasText: "2/3" }).waitFor();
  await until(page, "right");
  const spoken = await page.evaluate(() => window.__spoken);
  assert.deepEqual(
    spoken.slice(0, 2).map((one) => one.lang),
    ["en-US", "de-DE"],
  );
  await noRuleBroken(page, errors, "device voice");
  await close();
}

/** All sound refused: the page asks for a tap and never says "say it back" after a silence. */
async function refused() {
  for (const way of ["listen", "speak"]) {
    const { page, errors, close } = await open("/shadowing?ui=en", SIZES.ipad, { mute: true });
    await page.locator(way === "speak" ? ".is-speak" : ".is-listen").click();
    await page.locator(".sh-label", { hasText: "Tap" }).waitFor({ timeout: 12000 });
    assert.equal(await page.evaluate(() => window.__starts), 0, "nothing heard, nothing to say");
    await shot(page, `ipad-en-refused-${way}`);
    await page.evaluate(() => (window.__deafen = false));
    await page.locator(".sh-controls .is-main").click();
    await page.waitForFunction(
      () => window.__played.some((one) => one.from.startsWith("blob:") && one.reached > 0.4),
      null,
      { timeout: 8000 },
    );
    await noRuleBroken(page, errors, "refused");
    await close();
  }
}

/** A lesson's words stop: the free voice says each word, from the learner's own tap on. */
async function wordsStop(size, ui) {
  const { page, errors, close } = await open(`/words?ui=${ui}`, SIZES[size]);
  const name = `words-${size}-${ui}`;
  const heard = () =>
    page.evaluate(() => window.__played.filter((one) => one.reached > 0.4).map((one) => one.pace));
  const sounds = async (n, what) => {
    await page
      .waitForFunction(
        (want) => window.__played.filter((one) => one.reached > 0.4).length >= want,
        n,
        {
          timeout: 8000,
        },
      )
      .catch(() => assert.fail(`${what}: ${n} sounds expected`));
  };
  const next = page.locator("footer .pqp-btn-dark, .pqp-foot .pqp-btn-dark, .pqp-btn-dark").last();
  await page.locator(".pwp-say").first().waitFor();
  await page.locator(".pwp-say").first().click();
  await sounds(1, "the speaker");
  await page.locator(".pwp-say-slow").first().click();
  await sounds(2, "slowly");
  assert.equal((await heard()).at(-1), 0.75);
  await shot(page, name);
  await next.click();
  await sounds(3, "the next card, by itself");
  // Nobody recorded the third word: the device's voice says it, in German, and nothing is sent for.
  await next.click();
  await page.waitForFunction(() => window.__spoken.some((one) => /Quietschding/.test(one.text)));
  const spoken = await page.evaluate(() => window.__spoken);
  assert.ok(spoken.every((one) => one.lang === "de-DE" && /Quietschding/.test(one.text)));
  assert.equal(await page.evaluate(() => window.__bring), undefined, "no 115 MB for a lesson");
  await noRuleBroken(page, errors, name);
  await close();
}

/** A French stop: the free voice does not speak it, so the browser does, as before. */
async function frenchStop() {
  const { page, errors, close } = await open("/words?ui=ar", SIZES.phone, { stop: "fr" });
  await page.locator(".pwp-say").first().click();
  await page.waitForFunction(() => window.__spoken.some((one) => one.text === "le chien"));
  const spoken = await page.evaluate(() => window.__spoken);
  assert.ok(spoken.every((one) => one.lang === "fr-FR"));
  assert.equal(await page.evaluate(() => window.__bring), undefined);
  await noRuleBroken(page, errors, "French");
  await close();
}

/**
 * Another language: its cards are recorded but for the last, which the device says. Each is heard, said
 * back and judged in that language; a slip names its sound. Armenian is only for listening.
 */
async function language(deck, size, ui) {
  const cards = OTHERS[deck].map(([front, back], i) => ({ id: `${deck}${i}`, front, back }));
  const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES[size], {
    deck,
    board: [[HOME, "البيت", cards]],
    voices: ["en-US", "ja-JP", "ko-KR"],
  });
  const name = `${size}-${ui}-${deck}`;
  await page.locator(".sh-lead", { hasText: /3/ }).waitFor();
  await shot(page, `${name}-board`);
  const lines = [];
  const now = () => page.locator(".sh-line").getAttribute("aria-label");
  if (deck === "hy") {
    assert.equal(await page.locator(".is-speak").count(), 0, "nobody can check Armenian");
    await page.locator(".sh-note[data-calm]").waitFor();
    await page.locator(".is-listen").click();
    for (const n of [1, 2, 3]) {
      await page.locator(".sh-count", { hasText: `${n}/3` }).waitFor({ timeout: 15000 });
      lines.push(await now());
      if (n === 2) await shot(page, `${name}-listen`);
    }
    await noRuleBroken(page, errors, name);
    return close();
  }
  await page.evaluate(() => {
    Math.random = () => 0.999; // The cards stay in their order, since each has its part here.
    window.__heard = () => document.querySelector(".sh-line").getAttribute("aria-label");
  });
  await page.locator(".is-speak").click();
  await until(page, "right");
  lines.push(await now());
  const [slip, sound] = SLIPS[deck];
  await page.evaluate((slip) => (window.__heard = slip), slip);
  await page.locator(".sh-count", { hasText: "2/3" }).waitFor();
  await until(page, "judged");
  lines.push(await now());
  const help = await page.locator(".sh-help").innerText();
  if (sound && ui === "en") assert.match(help, new RegExp(sound), "the sound to fix");
  await shot(page, `${name}-slip`);
  await page.evaluate(
    () => (window.__heard = () => document.querySelector(".sh-line").getAttribute("aria-label")),
  );
  await page.locator(".sh-controls .is-main").click();
  await page.locator(".sh-count", { hasText: "3/3" }).waitFor({ timeout: 15000 });
  await page.locator(".sh-aside").waitFor({ timeout: 15000 });
  lines.push(await now());
  await shot(page, `${name}-own-card`);
  await page.locator(".sh-end").waitFor({ timeout: 60000 });
  const spoken = await page.evaluate(() => window.__spoken);
  assert.deepEqual(
    spoken.map((one) => one.lang.slice(0, 2)),
    [deck],
    "only the card that nobody recorded is said by the device",
  );
  assert.ok(
    lines.every((line) => !line.includes("\u200b")),
    "no unseen signs in what is read out",
  );
  await noRuleBroken(page, errors, name);
  await close();
}

/** A device without a Japanese voice says so for the card that nobody recorded, and goes on. */
async function noVoiceHere() {
  const cards = OTHERS.ja.map(([front, back], i) => ({ id: `n${i}`, front, back })).slice(1);
  const { page, errors, close } = await open("/shadowing?ui=en", SIZES.ipad, {
    deck: "ja",
    board: [[HOME, "البيت", cards]],
    voices: ["en-US", "zh-CN"],
  });
  await page.locator(".is-listen").click();
  await page.locator(".sh-aside", { hasText: "no voice" }).waitFor({ timeout: 20000 });
  await shot(page, "ipad-en-ja-no-voice");
  assert.deepEqual(await page.evaluate(() => window.__spoken), [], "a Chinese voice never tries");
  await noRuleBroken(page, errors, "no voice");
  await close();
}

async function repeat(size, ui) {
  const { page, errors, close } = await open(`/repeat?ui=${ui}`, SIZES[size]);
  await page.locator(".rp-start").waitFor();
  await page.screenshot({ path: resolve(out, `${engine}-repeat-${size}-${ui}-intro.png`) });
  // Everything is said back rightly, except the second card's first try.
  await page.evaluate(() => {
    let wrong = 0;
    window.__heard = () => {
      if (document.querySelectorAll(".rp-card.is-past").length === 1 && !wrong) {
        wrong += 1;
        return "etwas ganz anderes";
      }
      return document.querySelector(".rp-card.is-now .rp-line").getAttribute("aria-label");
    };
  });
  await page.locator(".rp-start").click();
  await page.locator(".rp-card.is-now").waitFor();
  await page.screenshot({ path: resolve(out, `${engine}-repeat-${size}-${ui}-play.png`) });
  await page.locator('.rp-card.is-now[data-phase="missed"]').waitFor({ timeout: 40000 });
  await page.screenshot({ path: resolve(out, `${engine}-repeat-${size}-${ui}-missed.png`) });
  await page.locator(".rp-card.is-now .rp-ctrl.is-main").click();
  await page.locator(".rp-end").waitFor({ timeout: 90000 });
  assert.match(await page.locator(".rp-end-score").innerText(), /10/);
  await page.screenshot({
    path: resolve(out, `${engine}-repeat-${size}-${ui}-end.png`),
    fullPage: true,
  });
  await noRuleBroken(page, errors, `repeat ${size}`);
  await close();
}

/** The whole way in pictures, with real sentences: arriving, picking, speaking, listening, the end. */
async function look(size, ui) {
  const ar = ui === "ar";
  const name = `look-${size}-${ui}`;
  const board = lookBoard(ui);
  const now = Date.now();
  const today = Math.floor((now - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
  const { page, errors, close } = await open(`/shadowing?ui=${ui}`, SIZES[size], {
    board,
    progress: lookProgress(board, today, now),
  });
  const words = () => page.locator(".sh-line").getAttribute("aria-label");
  await page.locator(".sh-ready").waitFor();
  await shot(page, `${name}-1-open`);
  const rows = await page.evaluate(() => {
    const end = Math.min(
      innerHeight,
      ...[...document.querySelectorAll(".sh-ready")]
        .filter((one) => getComputedStyle(one).position === "fixed")
        .map((one) => one.getBoundingClientRect().top),
    );
    return [...document.querySelectorAll(".sh-row")].filter(
      (one) => one.getBoundingClientRect().bottom <= end,
    ).length;
  });
  console.log(`${name}: ${rows} of ${await page.locator(".sh-list > ul > li").count()} in sight`);
  await tile(page, board[0][0]).click();
  await shot(page, `${name}-2-unfolded`);
  await inner(page, board[1][1]).click();
  await shot(page, `${name}-2-inner`);
  await tile(page, board[0][0]).click();
  await page.locator(".sh-tools .sh-pill").click();
  await page.locator(".sh-sheet").waitFor();
  await shot(page, `${name}-3-pick`);
  await page.keyboard.press("Escape");
  await page.locator(".sh-sheet").waitFor({ state: "detached" });
  await cardsSheet(page);
  await shot(page, `${name}-4-cards`);
  await page.keyboard.press("Escape");
  await page.locator(".sh-sheet").waitFor({ state: "detached" });
  await page.locator(".is-listen").click();
  await page.waitForFunction(() =>
    document.querySelector(".sh-count")?.textContent.startsWith("4"),
  );
  await page.waitForTimeout(600);
  await shot(page, `${name}-5-listen`);
  await page.locator(".sh-options").click();
  await shot(page, `${name}-6-options`);
  await page.locator(".sh-away").click({ position: { x: 5, y: 5 } });
  await page.locator(".sh-top button").click();

  // A short one is said from start to end, with one slip.
  await tile(page, ar ? "محادثة القهوة" : "Coffee talk").click();
  await shot(page, `${name}-7-new`);
  await page.evaluate(() => {
    window.__heard = () => {
      const text = document.querySelector(".sh-line").getAttribute("aria-label");
      return window.__slip?.[text] ?? text;
    };
    window.__slip = { "Ich heiße Lina.": "ich heiße nina", "Woher kommst du?": "" };
  });
  await page.locator(".is-speak").click();
  await until(page, "listening");
  await page.waitForTimeout(130);
  await shot(page, `${name}-8-say`);
  await until(page, "right");
  await shot(page, `${name}-9-right`);
  await page.waitForFunction(() => /Lina/.test(document.querySelector(".sh-line").ariaLabel));
  await until(page, "judged");
  await shot(page, `${name}-10-slip`);
  assert.match(await words(), /Lina/);
  await press(page, "الكرت اللي بعده", "Next card").click();
  await until(page, "listening");
  await shot(page, `${name}-11-listening`);
  await page.evaluate(() => (window.__slip = {}));
  await until(page, "judged");
  await press(page, "جرّب", "Try again").click();
  await page.locator(".sh-end").waitFor({ timeout: 60000 });
  await page.waitForTimeout(900);
  await shot(page, `${name}-12-end`);
  await noRuleBroken(page, errors, name);
  await close();
}

/** The two halves name each other: a subject goes from one to the other and back. */
async function twins(size) {
  const board = lookBoard("en");
  const now = Date.now();
  const { page, errors, close } = await open("/study?ui=en", SIZES[size], {
    board,
    progress: lookProgress(board, Math.floor(now / 86_400_000), now),
  });
  const name = `twins-${size}`;
  const last = board.at(-1)[0];
  await page.locator(".fc-main section").first().waitFor();
  await shot(page, `${name}-flashcards`);
  const group = page.locator(".fc-main section").filter({ hasText: last });
  await group.locator("header").click();
  await group.locator("[aria-pressed]").first().click();
  await page.locator(".fc-twins a").click();
  await page.locator(".sh-title", { hasText: last }).waitFor();
  const row = tile(page, last);
  await page.waitForTimeout(400);
  const seen = await row.evaluate((one) => {
    const box = one.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight;
  });
  assert.ok(seen, "the subject that was sent is in sight");
  await shot(page, `${name}-shadowing`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await tile(page, board[0][0]).click();
  await inner(page, board[1][1]).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, `${name}-other-half`);
  await page.locator(".sh-head a").click();
  await page.locator(".fc-picked-list button", { hasText: board[1][1] }).waitFor();
  assert.equal(await page.locator(".fc-picked-list button").count(), 1);
  await shot(page, `${name}-back`);
  assert.deepEqual(errors, [], name);
  await close();
}

const jobs = {
  "twins-ipad": () => twins("ipad"),
  "twins-phone": () => twins("phone"),
  "look-ipad-ar": () => look("ipad", "ar"),
  "look-ipad-en": () => look("ipad", "en"),
  "look-upright-ar": () => look("upright", "ar"),
  "look-upright-en": () => look("upright", "en"),
  "look-phone-ar": () => look("phone", "ar"),
  "look-phone-en": () => look("phone", "en"),
  "look-laptop-ar": () => look("laptop", "ar"),
  "look-laptop-en": () => look("laptop", "en"),
  "board-ipad": () => picker("ipad", "en"),
  "board-upright": () => picker("upright", "en"),
  "board-phone": () => picker("phone", "ar"),
  "board-laptop": () => picker("laptop", "ar"),
  "sets-ipad": () => sessions("ipad", "ar"),
  "sets-upright": () => sessions("upright", "ar"),
  "sets-phone": () => sessions("phone", "ar"),
  "sets-laptop": () => sessions("laptop", "en"),
  "samples-ipad": () => samples("ipad", "en"),
  "samples-upright": () => samples("upright", "ar"),
  "samples-phone": () => samples("phone", "en"),
  "samples-phone-ar": () => samples("phone", "ar"),
  "samples-laptop": () => samples("laptop", "ar"),
  "kept-before": before,
  "session-card": sessionCard,
  "listen-ipad": () => listen("ipad", "en"),
  "listen-upright": () => listen("upright", "ar"),
  "listen-phone": () => listen("phone", "en"),
  "listen-laptop": () => listen("laptop", "en"),
  "device-voice": deviceVoice,
  refused,
  "phone-ar": () => session("phone", "ar"),
  "ipad-ar": () => session("ipad", "ar"),
  "upright-ar": () => session("upright", "ar"),
  "laptop-en": () => session("laptop", "en"),
  "phone-en": () => session("phone", "en"),
  others,
  "words-ipad": () => wordsStop("ipad", "en"),
  "words-upright": () => wordsStop("upright", "ar"),
  "words-phone": () => wordsStop("phone", "ar"),
  "words-laptop": () => wordsStop("laptop", "en"),
  "words-french": frenchStop,
  "french-ipad": () => language("fr", "ipad", "en"),
  "french-phone": () => language("fr", "phone", "ar"),
  "spanish-ipad": () => language("es", "ipad", "ar"),
  "spanish-phone": () => language("es", "phone", "en"),
  "armenian-ipad": () => language("hy", "ipad", "en"),
  "armenian-phone": () => language("hy", "phone", "ar"),
  "japanese-ipad": () => language("ja", "ipad", "en"),
  "japanese-phone": () => language("ja", "phone", "ar"),
  "korean-ipad": () => language("ko", "ipad", "ar"),
  "korean-phone": () => language("ko", "phone", "en"),
  "no-voice": noVoiceHere,
  "repeat-ipad": () => repeat("ipad", "en"),
  "repeat-phone": () => repeat("phone", "ar"),
  "repeat-laptop": () => repeat("laptop", "ar"),
};
const failures = [];
const waiting = Object.entries(jobs).filter(([name]) => !only || only.includes(name));
// A few at a time: on a crowded machine a page answers later than a learner ever would.
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [name, job] = next;
      try {
        current = name;
        await job();
        console.log("ok", name);
      } catch (error) {
        failures.push(name);
        const page = browser
          .contexts()
          .flatMap((c) => c.pages())
          .find((p) => p.job === name);
        const card = await page
          ?.locator(".is-now, .sh-card")
          .first()
          .innerText({ timeout: 2000 })
          .catch(() => page.locator("main").innerText({ timeout: 2000 }))
          .catch(() => "a page that does not answer");
        await page
          ?.screenshot({ path: resolve(out, `${engine}-FAILED-${name}.png`) })
          .catch(() => {});
        console.log("  stopped at:", String(card).replace(/\s+/g, " "));
        console.log("  errors:", page?.errors);
        console.log("FAILED", name, String(error?.message ?? error).slice(0, 900));
      }
    }
  }),
);
const paid = asked.filter((path) => path.startsWith("PAID"));
if (paid.length) {
  failures.push("paid voice");
  console.log("FAILED: the paid service was asked", [...new Set(paid)]);
}
await browser.close();
server.close();
console.log(failures.length ? `${failures.length} failed` : "all good", engine);
process.exit(failures.length ? 1 : 0);
