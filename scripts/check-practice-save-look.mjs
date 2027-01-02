// English site, no Arabic left: Settings → Languages (the real LanguageSettings, with no
// site-language row) and the flashcards save panel in the lesson's practice window (the real
// FloatingWindow, StudyPracticeBody and PracticeSave), on a phone and a PC. The site is always in
// English (LanguageProvider, as on the site): picking Arabic as «Your language» changes what Uzywa
// explains in, never the site, and the save panel must show no Arabic outside the cards' own words.
// Offline: Lecture Lab is a fixture, nothing is saved anywhere but this browser's storage. With
// PRINT_PREVIEW=1 small copies are printed into the job log.
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd();
const out = resolve(root, process.env.OUT_DIR || "output/practice-save-look");
await mkdir(out, { recursive: true });

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {LanguageProvider} from './src/components/LanguageProvider';
import {FloatingWindow} from './src/components/rita-study/FloatingWindow';
import {StudyPracticeBody} from './src/components/rita-study/StudyPracticePanel';
import {practiceNote, practiceTitle} from './src/lib/study/study-practice';
import {setLanguageScope} from './src/lib/language-scope';
import {LanguageSettings} from './src/components/settings/LanguageSettings';
import {useLang} from './src/components/LanguageProvider';
const params=new URLSearchParams(location.search);
const lang=params.get('lang')==='ar'?'ar':'en';
if(params.get('learn')) localStorage.setItem('rita_learner_language',JSON.stringify(lang));
setLanguageScope({active:'de',legacy:'de'});
const back=lang==='ar'?['الصبح','القهوة','الشغل','الغدا','المسا']:['morning','coffee','work','lunch','evening'];
const fronts=['der Morgen','der Kaffee','die Arbeit','das Mittagessen','der Abend'];
// ?learn=es: the cards of a book in another language, to hear.
const HEAR={
  es:['Callarse','el teléfono','estuvo callado','El teléfono estuvo callado tanto tiempo que Clara pensó que se había cortado.'],
  fr:['la gare','le piano'],de:fronts,en:['the station','to ring']};
const MEANS=['to go quiet','the telephone','was silent','The phone was silent for so long that Clara thought the line had been cut.',''];
const learn=params.get('learn');
const hear=learn&&{id:'hear',action:'make_cards',status:'ready',questions:[],message:'',
  cards:HEAR[learn].map((front,i)=>({front,back:MEANS[i],note:i===1?'…El teléfono estuvo callado tanto…':''})),
  source:{title:'Pilar',quote:HEAR[learn].at(-1)},style:'terms',styles:['terms','sentences'],counts:{terms:HEAR[learn].length}};
const view={id:'look',action:'make_cards',status:'ready',questions:[],message:'',
  cards:fronts.map((front,i)=>({front,back:back[i],note:''})),source:{title:'Mein Tag',quote:'Am Morgen trinke ich Kaffee.'},style:'terms',styles:['terms','sentences'],counts:{terms:5}};
function Settings(){
  const {lang:site}=useLang();
  return <main className="edith-premium settings-content mx-auto max-w-4xl p-6" dir={site==='ar'?'rtl':'ltr'}>
    <h1 className="text-[28px] font-bold">{site==='ar'?'اللغات':'Languages'}</h1>
    <LanguageSettings lang={site}/>
  </main>;
}
function App(){
  if(params.get('page')==='settings') return <Settings/>;
  return <div className="edith-premium relative h-[100dvh]" dir={lang==='ar'?'rtl':'ltr'}>
    <FloatingWindow title={practiceTitle(view,lang)} variant="practice" origin={{x:200,y:400}} shown onHidden={()=>{}}>
      <div className="edith-premium st-practice-window" dir={lang==='ar'?'rtl':'ltr'}>
        <p className="st-practice-window-note">{practiceNote(lang)}</p>
        <StudyPracticeBody view={hear||view} language={learn||'de'} onRetry={()=>{}} onSwitch={()=>{}} onStyle={()=>{}} onClose={()=>{}}/>
      </div>
    </FloatingWindow>
  </div>;
}
localStorage.setItem('uzyra-study-sound','off');
createRoot(document.getElementById('app')).render(<LanguageProvider><App/></LanguageProvider>);
`;

const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|^@tanstack\/react-router$|\.functions$|[\\/]useLearningLanguage$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          // The learning language: German, already chosen, of three (no account, no database).
          if (path.endsWith("useLearningLanguage"))
            return {
              contents: `const de={code:'de',name_en:'German',name_native:'Deutsch',name_ar:'الألمانية',direction:'ltr',speech_code:'de-DE',flag_country:'de',voice_enabled:true,enabled:true,sort:20};
const en={...de,code:'en',name_en:'English',name_native:'English',name_ar:'الإنجليزية',speech_code:'en-GB',flag_country:'gb',sort:10};
const fr={...de,code:'fr',name_en:'French',name_native:'Français',name_ar:'الفرنسية',speech_code:'fr-FR',flag_country:'fr',voice_enabled:false,sort:30};
export const VOICE_SESSION_ERROR='voice-session-active';
export function useLearningLanguage(){return {code:'de',language:de,languages:[en,de,fr],allLanguages:[en,de,fr],legacyLanguage:null,schemaReady:true,ready:true,pending:null,error:null,setLanguage:async()=>true}}`,
            };
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          if (path === "@tanstack/react-router")
            return {
              loader: "tsx",
              resolveDir: root,
              contents:
                "import React from 'react';export const Link=({to,children,...rest})=><a href={to} {...rest}>{children}</a>;",
            };
          // Lecture Lab on the server: an empty shelf. Any other server call fails loudly.
          return {
            contents: [
              "export const lqBoard=async()=>({subjects:[],subtopics:[]});",
              "export const lqAddSubject=async()=>({id:'s1'});",
              "export const lqAddSubtopic=async()=>({id:'t1'});",
              "export const lqSaveStudyQuestions=async()=>({lectureId:'l1',saved:0});",
            ].join("\n"),
          };
        });
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const dir of ["rita-study", "settings", "language"])
  for (const name of await readdir(resolve(root, "src/components", dir))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, "src/components", dir, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
const builtCss = result.outputFiles.find((f) => f.path.endsWith(".css"));
const css = compiler.build([...tokens]) + (builtCss ? builtCss.text : "");
const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(js);
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      res.setHeader("Content-Type", "font/woff2");
      return res.end(await readFile(resolve(root, "src/assets/fonts", name)));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname !== "/") {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body><div id="app"></div><script src="/client.js"></script></body></html>',
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const ARABIC = /[\u0600-\u06FF]/;
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
async function shot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}
try {
  // Settings → Languages: «Your language» and the learning language only. Picking Arabic as «Your
  // language» is saved, and the site stays English, left to right.
  for (const [device, width, height] of [
    ["phone", 390, 844],
    ["ipad", 820, 1180],
    ["pc", 1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/?page=settings&lang=en`);
    const list = page.getByRole("dialog");
    const row = (name) => page.locator(".set-row").filter({ hasText: name });
    await row("Your language").waitFor({ timeout: 15000 });
    await page.waitForTimeout(300);
    // Arabic is the default before any pick, and re-picking the ticked language saves nothing, so
    // English is picked first and then Arabic.
    for (const pick of ["en", "ar"]) {
      await row("Your language").click();
      await list.locator(`[data-value=${pick}]`).click();
      await list.waitFor({ state: "detached" });
      await page.waitForFunction(
        (want) => JSON.parse(localStorage.getItem("rita_learner_language") || "null") === want,
        pick,
      );
      // Every language but the learner's own is there to learn, French included.
      await row("Learning").click();
      assert.deepEqual(
        await list.locator('[role="option"] bdi').allInnerTexts(),
        pick === "en" ? ["Deutsch", "Français"] : ["English", "Deutsch", "Français"],
        `${device}: the languages to learn for someone who speaks ${pick}`,
      );
      await page.keyboard.press("Escape");
      await list.waitFor({ state: "detached" });
      await shot(page, `${device}-settings-languages-${pick}`);
      assert.equal(await page.evaluate(() => document.documentElement.lang), "en");
      assert.equal(await page.evaluate(() => document.documentElement.dir), "ltr");
      await page.getByRole("heading", { name: "Languages" }).waitFor();
      const body = await page.locator("main").innerText();
      assert.doesNotMatch(body, /Site language|لغة الموقع/, `${device}: site-language row`);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }

  for (const [device, width, height] of [
    ["phone", 390, 844],
    ["pc", 1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/?lang=en`);
    const opener = page.getByRole("button", { name: "Save the cards to Flashcards" });
    await opener.waitFor({ timeout: 15000 });
    await opener.click();
    await page.locator(".st-save-panel").waitFor();
    await page.locator(".st-save-panel").scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot(page, `${device}-save-dialog`);
    assert.equal(await page.evaluate(() => document.documentElement.dir), "ltr");
    // Only the cards keep their own words; everything else in the panel and the note is English.
    const panelText = await page.locator(".st-save-panel").innerText();
    const words = panelText
      .replace(/morning|coffee|work|lunch|evening/g, "")
      .replace(/der Morgen|der Kaffee|die Arbeit|das Mittagessen|der Abend/g, "");
    assert.doesNotMatch(words, ARABIC, `${device}: Arabic left in the save panel: ${panelText}`);
    assert.match(panelText, /Save 5 cards/);
    assert.match(panelText, /Cancel/);
    const note = await page.locator(".st-practice-window-note").innerText();
    assert.doesNotMatch(note, ARABIC, `${device}: Arabic in the window note: ${note}`);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // Hearing a card: its button says that card's word in the book's language, only when pressed, and
  // never turns the card. The device's voices are stand-ins that write down what they are asked.
  const cardPage = async (width, height, query, voices) => {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.on("pageerror", (error) => assert.fail(error.message));
    await page.addInitScript((langs) => {
      window.__said = [];
      const voices = langs.map((lang) => ({ lang, name: lang, voiceURI: lang }));
      const synth = {
        speaking: false,
        pending: false,
        paused: false,
        getVoices: () => voices,
        resume() {},
        speak(said) {
          if (!said.text.trim()) return;
          const line = { text: said.text, lang: said.lang, voice: said.voice?.lang, end: "" };
          window.__said.push(line);
          synth.speaking = true;
          synth.now = { said, line };
          setTimeout(() => said.onstart?.(), 5);
          synth.timer = setTimeout(() => {
            synth.speaking = false;
            line.end = "heard";
            said.onend?.();
          }, 1500);
        },
        cancel() {
          if (!synth.speaking) return;
          clearTimeout(synth.timer);
          synth.speaking = false;
          synth.now.line.end = "stopped";
          synth.now.said.onerror?.();
        },
      };
      Object.defineProperty(window, "speechSynthesis", { value: synth });
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text;
        }
      };
    }, voices);
    await page.goto(`${origin}/?${query}`);
    await page.locator(".st-listen").waitFor({ timeout: 15000 });
    await page.waitForTimeout(400);
    return page;
  };
  const said = (page) => page.evaluate(() => window.__said);
  const VOICES = ["en-US", "es-MX", "es-ES", "fr-FR", "de-DE"];
  for (const [device, width, height, lang] of [
    ["phone", 390, 844, "en"],
    ["phone-ar", 390, 844, "ar"],
    ["phone-small", 360, 640, "en"],
    ["ipad", 820, 1180, "en"],
    ["ipad-wide", 1180, 820, "en"],
    ["pc", 1280, 800, "en"],
  ]) {
    const page = await cardPage(width, height, `lang=${lang}&learn=es`, VOICES);
    const listen = page.locator(".st-listen");
    const flip = page.locator(".st-flip");
    assert.deepEqual(await said(page), [], `${device}: silent until its button is pressed`);
    await shot(page, `hear-${device}-card`);

    await listen.click();
    await page.locator(".st-listen[data-playing]").waitFor();
    await page.waitForFunction(() => window.__said.length === 1);
    assert.deepEqual((await said(page))[0], {
      text: "Callarse",
      lang: "es-ES",
      voice: "es-ES",
      end: "",
    });
    assert.equal(await flip.getAttribute("aria-pressed"), "false", `${device}: it does not flip`);
    await shot(page, `hear-${device}-playing`);

    // Pressed again: the word starts over. The next card: it stops, and that card stays silent.
    await listen.click();
    await page.waitForFunction(() => window.__said.length === 2);
    assert.equal((await said(page))[0].end, "stopped");
    await page.locator(".st-deck-next").click();
    await page.waitForTimeout(300);
    assert.deepEqual(
      (await said(page)).map((line) => line.end),
      ["stopped", "stopped"],
    );
    assert.equal(await page.locator(".st-listen[data-playing]").count(), 0);

    // On the back: the word again (never its meaning), and the card stays on its back.
    await flip.click();
    await listen.click();
    await page.waitForFunction(() => window.__said.length === 3);
    assert.equal((await said(page))[2].text, "el teléfono");
    assert.equal(await flip.getAttribute("aria-pressed"), "true");
    await page.waitForTimeout(400); // the button's colours have settled
    await shot(page, `hear-${device}-back`);
    await page.waitForFunction(() => window.__said[2].end === "heard");
    await page.waitForFunction(() => !document.querySelector(".st-listen[data-playing]"));

    // Easy to tap, and never over the card's words, a long sentence included.
    await page.locator(".st-deck-next").click();
    await page.locator(".st-deck-next").click();
    await page.waitForTimeout(300);
    await shot(page, `hear-${device}-long`);
    const box = await listen.boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44, `${device}: ${JSON.stringify(box)}`);
    const covered = await page.evaluate(() => {
      const button = document.querySelector(".st-listen").getBoundingClientRect();
      return [...document.querySelectorAll(".st-face-front > *")].filter((part) => {
        const range = document.createRange();
        range.selectNodeContents(part);
        return [...range.getClientRects()].some(
          (r) =>
            r.left < button.right &&
            r.right > button.left &&
            r.top < button.bottom &&
            r.bottom > button.top,
        );
      }).length;
    });
    assert.equal(covered, 0, `${device}: the button covers the card's words`);
    await page.close();
  }

  // Every language of the books is said in its own voice; a device without one says so, and never
  // reads the word in another language's voice.
  for (const [learn, tag] of [
    ["es", "es-ES"],
    ["fr", "fr-FR"],
    ["de", "de-DE"],
    ["en", "en-US"],
  ]) {
    const page = await cardPage(390, 844, `lang=en&learn=${learn}`, VOICES);
    await page.locator(".st-listen").click();
    await page.waitForFunction(() => window.__said.length === 1);
    const [line] = await said(page);
    assert.deepEqual([line.lang, line.voice], [tag, tag]);
    await page.close();
  }
  for (const learn of ["es", "de"]) {
    const page = await cardPage(390, 844, `lang=en&learn=${learn}`, ["ar-SA"]);
    await page.locator(".st-listen").click();
    await page.getByText("This device has no voice for this language").waitFor();
    assert.deepEqual(await said(page), []);
    if (learn === "es") await shot(page, "hear-phone-no-voice");
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log("Practice save look: pictures in " + out);
