// The shadowing page (/shadowing) and the Repeat game (/repeat), offline: the real pages with a
// learner's flashcards in storage (one subject of 520), a pretend speech recogniser that "hears"
// whatever each step needs, and silent clips in place of the voice files. Sign-in and the header
// are fixtures; nothing reaches the network. Walks a session through right, close, missing, unheard
// and "I said it right", checks what is saved, and takes pictures at phone, iPad (both ways) and
// laptop sizes in Arabic and English.
// Run: PLAYWRIGHT_MODULE=… BROWSER=webkit node scripts/check-shadowing.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd();
const out = resolve(root, process.env.OUT_DIR || "output/shadowing");
await mkdir(out, { recursive: true });

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {ShadowingPage} from './src/components/shadowing/ShadowingPage';
import {RepeatPage} from './src/components/repeat/RepeatPage';
import {setLanguageScope} from './src/lib/language-scope';
setLanguageScope({active:'de',legacy:'de'});
const rootRoute=createRootRoute({component:()=> <Outlet/>});
const page=(path,component)=>createRoute({getParentRoute:()=>rootRoute,path,component});
const Shadow=()=>{const q=new URLSearchParams(location.search);return <ShadowingPage subject={q.get('subject')??undefined} sub={q.get('sub')??undefined}/>};
const router=createRouter({routeTree:rootRoute.addChildren([page('/shadowing',Shadow),page('/repeat',RepeatPage),page('/study',()=><h1>Flashcards</h1>),page('/games',()=><h1>Games</h1>)])});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
`;
const FIXTURES = {
  "react-i18next": `export function useTranslation(){return {i18n:{language:window.__ui,changeLanguage(){}},t:k=>k}}`,
  useUiLanguage: `export function useUiLanguage(){return window.__ui}`,
  SiteHeader: `import React from 'react';export function SiteHeader(){return React.createElement('header',{style:{background:'#fff',color:'#111',height:64,display:'flex',alignItems:'center',padding:'0 24px'}},React.createElement('strong',{style:{letterSpacing:'.32em',fontSize:15}},'UZYWA'))}`,
  LessonCardSave: `export function LessonCardSave(){return null}`,
  maker: `export function hurryClip(){}
export async function makeClip(){return window.__maker?window.__maker():null}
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
              /(^react-i18next$|[\\/]useUiLanguage$|[\\/]SiteHeader$|[\\/]LessonCardSave$|^\.\/maker$|[\\/]voice[\\/]maker$|supabase[\\/]config$)/,
          },
          (args) => ({ path: args.path.split(/[\\/]/).pop(), namespace: "fixture" }),
        );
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
          contents: `export const supabase={auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};export async function getLegacySupabase(){return supabase}`,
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
  "src/components/repeat/RepeatPage.tsx",
])
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css = compiler.build([...candidates]) + outText(".css");

// One second of a quiet hum stands in for every voice file.
const wav = Buffer.alloc(44 + 24000 * 2);
wav.write("RIFF", 0);
wav.writeUInt32LE(36 + 48000, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(24000, 24);
wav.writeUInt32LE(48000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(48000, 40);
for (let i = 0; i < 24000; i += 1) wav.writeInt16LE(Math.round(600 * Math.sin(i / 20)), 44 + i * 2);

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
  if (url.pathname.startsWith("/store/") || url.pathname.startsWith("/voice/")) {
    asked.push(url.pathname);
    res.setHeader("Content-Type", "audio/mpeg");
    return res.end(wav);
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
      return res.end(made?.contents ?? (await readFile(resolve(root, "src/assets/fonts", name))));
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

// A learner's own board: 520 cards in the first subject, a sub-subject of our sample cards that
// must not show up, and two smaller subjects.
function seed(options) {
  const scoped = (key) => key.replace("rita_", "rita_@de_");
  const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-");
  localStorage.clear();
  localStorage.setItem("uzywa_active_language", "de");
  localStorage.setItem("uzywa_legacy_language", "de");
  const real = [
    ["Einen schönen Tag noch!", "يومك سعيد"],
    ["schön", "حلو\n\nDie Straße ist schön.\nالشارع حلو."],
    ["Der Zug hat zehn Minuten Verspätung.", "القطار متأخر عشر دقايق"],
    ["Ich möchte bitte zahlen.", "بدي أدفع لو سمحت"],
    [
      "die Brücke",
      "🌉 الجسر\nالجمع: die Brücken\n\nNach der Brücke ist die Kirche.\nبعد الجسر في الكنيسة.",
    ],
    ["Können Sie das bitte wiederholen?", "ممكن تعيدها لو سمحت؟"],
  ];
  const board = [];
  const put = (subject, sub, cards) => {
    let row = board.find((s) => s.name === subject);
    if (!row) board.push((row = { name: subject, subs: [] }));
    row.subs.push({ name: sub });
    localStorage.setItem(scoped(`rita_fc_${slug(subject)}_${slug(sub)}`), JSON.stringify(cards));
  };
  const fill = (n, tag) =>
    Array.from({ length: n }, (_, i) => ({
      id: `${tag}${i}`,
      front: `Das ist Karte ${tag} ${i + 1}.`,
      back: `كرت ${i + 1}`,
    }));
  if (!options.empty) {
    put("بيت ومدينة", "البيت", [
      ...real.map(([front, back], i) => ({ id: `r${i}`, front, back })),
      ...fill(114, "a"),
    ]);
    for (const [sub, n] of [
      ["المدينة", 96],
      ["المواصلات", 88],
      ["الأكل والمطعم بكلمات أطول من المعتاد", 104],
      ["التسوّق", 62],
      ["الطقس", 50],
    ])
      put("بيت ومدينة", sub, fill(n, "x" + n));
    put("شغل ومستشفى", "عند الدكتور", fill(84, "d"));
    put("شغل ومستشفى", "المقابلة", [
      ...fill(70, "m"),
      { id: "n1", front: "ملاحظة بالعربي", back: "بدون ألماني" },
    ]);
    put("Anatomie und Physiologie für das zweite Semester", "Knochen", fill(33, "k"));
  }
  put("Sample subject — German A1", "Sample · Greetings", [
    { id: "demo-1-abc", front: "Guten Morgen!", back: "صباح الخير" },
  ]);
  localStorage.setItem(scoped("rita_study_subjects"), JSON.stringify(board));
  if (options.marks) localStorage.setItem(scoped("rita_shadowing"), JSON.stringify(options.marks));

  // The recogniser hears what the check tells it to; the microphone is always allowed.
  window.__heard = "";
  window.__starts = 0;
  class Ear {
    start() {
      window.__starts += 1;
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
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url()))
      errors.push("remote " + r.url());
  });
  await page.addInitScript(seed, options);
  await page.goto(origin + path);
  return { page, errors, close: () => context.close() };
}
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
}
const label = (page) => page.locator(".sh-card.is-now").getAttribute("data-phase");
const until = (page, phase) =>
  page.waitForFunction(
    (p) => document.querySelector(".sh-card.is-now")?.dataset.phase === p,
    phase,
    { timeout: 15000 },
  );

/** Walks a sub-subject's hard, due and new cards; the order is ours because the size is small. */
async function session(size, ui) {
  const ar = ui === "ar";
  const { page, errors, close } = await open(
    `/shadowing?ui=${ui}&subject=${encodeURIComponent("بيت ومدينة")}&sub=${encodeURIComponent("البيت")}`,
    SIZES[size],
  );
  const name = `${size}-${ui}`;
  await page.locator(".sh-sub").first().waitFor();
  assert.equal(await page.locator(".sh-sub").count(), 6, "the six sub-subjects");
  const text = await page.locator("main").innerText();
  assert.ok(text.includes("520"), "520 cards counted");
  assert.ok(!text.includes("Sample"), "our own sample cards are not practised");
  await shot(page, `${name}-home`, true);

  // New cards come in the board's order, so the first six are the written ones.
  await page.getByRole("button", { name: ar ? /^جديدة/ : /^New/ }).click();
  await page.locator(".sh-size button").first().click();
  await page.evaluate(() => (window.__heard = "einen schönen tag noch"));
  await page.locator("[data-wanted] .sh-pill").click();
  await until(page, "speaking");
  await shot(page, `${name}-listen`);
  await until(page, "right");
  await shot(page, `${name}-right`);

  await page.evaluate(() => (window.__heard = "die straße ist schon"));
  await until(page, "judged");
  assert.match(await page.locator(".sh-line span[data-look=near]").innerText(), /schön/);
  assert.match(await page.locator(".sh-help").innerText(), /schon/);
  await shot(page, `${name}-close`);
  // Tried again and right: it comes back tomorrow.
  await page.evaluate(() => (window.__heard = "die straße ist schön"));
  await page.locator(".sh-controls .is-main").click();
  await until(page, "right");

  await page.evaluate(() => (window.__heard = "der zug hat zehn"));
  await until(page, "judged");
  assert.equal(await page.locator(".sh-line span[data-look=miss]").count(), 2);
  await shot(page, `${name}-missing`);
  await page.evaluate(() => (window.__heard = ""));
  await page.locator(".sh-controls button").nth(2).click();

  await until(page, "listening");
  await until(page, "judged");
  await shot(page, `${name}-silent`);
  await page.evaluate(() => (window.__heard = "nach der brucke ist die kirche"));
  await page.locator(".sh-controls button").nth(2).click();
  await until(page, "judged");
  await page.locator(".sh-mine").click();
  await page.locator(".sh-controls .sh-slow").click();
  await until(page, "speaking");
  await page.locator(".sh-controls button").nth(1).click();
  assert.equal(await label(page), "paused");
  await page.evaluate(() => (window.__heard = "können sie das bitte wiederholen"));
  await page.locator(".sh-controls .is-main").click();
  await until(page, "right");

  const marks = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rita_@de_shadowing") ?? "{}"),
  );
  const kinds = Object.values(marks)
    .map((m) => `${m[0]}${m[2]}`)
    .sort();
  // Right first time twice (10, 10), later (11), wrong (01), "I said it right" (10); unheard: none.
  assert.deepEqual(kinds, ["01", "10", "10", "10", "11"], "what was saved");

  // The rest are skipped unheard; the wrong one comes once more at the end.
  await page.evaluate(() => (window.__heard = ""));
  for (let i = 0; i < 20 && !(await page.locator(".sh-end").count()); i += 1) {
    if (
      await page
        .locator(".sh-tags")
        .filter({ hasText: ar ? "مرة ثانية" : "Once more" })
        .count()
    ) {
      await shot(page, `${name}-again`);
      await page.evaluate(() => (window.__heard = "der zug hat zehn minuten verspätung"));
      await until(page, "right");
      break;
    }
    await page.locator(".sh-controls button").nth(2).click();
    await page.waitForTimeout(120);
  }
  await page.locator(".sh-end").waitFor({ timeout: 15000 });
  assert.match(await page.locator(".sh-end h1").innerText(), ar ? /2 من 15/ : /2 of 15/);
  assert.match(await page.locator(".sh-sound strong").innerText(), /ö|ü/);
  await shot(page, `${name}-end`, true);
  await page.locator(".sh-end button").last().click();
  await page.locator(".sh-sub").first().waitFor();
  assert.deepEqual(errors, [], name);
  await close();
}

async function others() {
  for (const [name, path, options] of [
    ["empty-ar", "/shadowing?ui=ar", { empty: true }],
    ["empty-en", "/shadowing?ui=en", { empty: true }],
  ]) {
    const { page, errors, close } = await open(path, SIZES.phone, options);
    await page.locator(".sh-empty").waitFor();
    await shot(page, name, true);
    assert.deepEqual(errors, [], name);
    await close();
  }
  {
    const { page, errors, close } = await open(
      "/shadowing?ui=ar&subject=" + encodeURIComponent("شغل ومستشفى"),
      SIZES.upright,
    );
    await page.locator(".sh-left").waitFor();
    await shot(page, "upright-ar-left-out", true);
    // Going to another tab while a card is finishing must not freeze the session.
    await page.evaluate(() => (window.__heard = "das ist karte d 1"));
    await page.locator(".sh-size button").first().click();
    await page.getByRole("button", { name: /^جديدة/ }).click();
    await page.locator(".sh-sub .sh-pill").first().click();
    await until(page, "right");
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.locator(".sh-bar", { hasText: "2/15" }).waitFor({ timeout: 5000 });
    assert.deepEqual(errors, [], "left out");
    await close();
  }
  // No voice on the site and none on the device: the browser's own voice, and the page says so.
  const { page, errors, close } = await open("/shadowing?ui=ar", SIZES.phone);
  await page.route("**/store/**", (route) => route.fulfill({ status: 400, body: "{}" }));
  await page.locator(".sh-sub .sh-pill").first().waitFor();
  await page.locator(".sh-sub .sh-pill").first().click();
  await page.locator(".sh-aside").waitFor({ timeout: 15000 });
  await shot(page, "phone-ar-browser-voice");
  assert.deepEqual(errors, [], "browser voice");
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
  assert.deepEqual(errors, [], `repeat ${size}`);
  await close();
}

const jobs = {
  "phone-ar": () => session("phone", "ar"),
  "ipad-ar": () => session("ipad", "ar"),
  "upright-ar": () => session("upright", "ar"),
  "laptop-en": () => session("laptop", "en"),
  "phone-en": () => session("phone", "en"),
  others,
  "repeat-ipad": () => repeat("ipad", "en"),
  "repeat-phone": () => repeat("phone", "ar"),
  "repeat-laptop": () => repeat("laptop", "ar"),
};
const failures = [];
await Promise.all(
  Object.entries(jobs)
    .filter(([name]) => !only || only.includes(name))
    .map(async ([name, job]) => {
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
          ?.locator(".is-now")
          .first()
          .innerText()
          .catch(() => "");
        await page
          ?.screenshot({ path: resolve(out, `${engine}-FAILED-${name}.png`) })
          .catch(() => {});
        console.log("  stopped at:", String(card).replace(/\s+/g, " "));
        console.log("FAILED", name, String(error?.message ?? error).slice(0, 900));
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
