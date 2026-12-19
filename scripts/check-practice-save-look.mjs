// One language setting: Settings → Languages (the real LanguageSettings, with no site-language row)
// and the flashcards save panel in the lesson's practice window (the real FloatingWindow,
// StudyPracticeBody and PracticeSave), in English and Arabic, on a phone and a PC. The site's
// language comes from LanguageProvider, as on the site; picking «لغتك» switches the whole site,
// and the English pictures must show no Arabic outside the cards' own words. Offline: Lecture Lab is a fixture, nothing is saved anywhere
// but this browser's storage. With PRINT_PREVIEW=1 small copies are printed into the job log.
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
setLanguageScope({active:'de',legacy:'de'});
const back=lang==='ar'?['الصبح','القهوة','الشغل','الغدا','المسا']:['morning','coffee','work','lunch','evening'];
const fronts=['der Morgen','der Kaffee','die Arbeit','das Mittagessen','der Abend'];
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
        <StudyPracticeBody view={view} onRetry={()=>{}} onSwitch={()=>{}} onStyle={()=>{}} onClose={()=>{}}/>
      </div>
    </FloatingWindow>
  </div>;
}
localStorage.setItem('uzyra-study-sound','off');
createRoot(document.getElementById('app')).render(<LanguageProvider initialLang={lang}><App/></LanguageProvider>);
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
          // The learning language: German, already chosen (no account, no database).
          if (path.endsWith("useLearningLanguage"))
            return {
              contents: `const de={code:'de',name_en:'German',name_native:'Deutsch',name_ar:'الألمانية',direction:'ltr',speech_code:'de-DE',flag_country:'de',voice_enabled:true,enabled:true,sort:1};
export const VOICE_SESSION_ERROR='voice-session-active';
export function useLearningLanguage(){return {code:'de',language:de,languages:[de],allLanguages:[de],legacyLanguage:null,schemaReady:true,ready:true,pending:null,error:null,setLanguage:async()=>true}}`,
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
  // Settings → Languages: «لغتك» and the learning language only, and picking «لغتك» moves the site.
  for (const [device, width, height] of [
    ["phone", 390, 844],
    ["pc", 1280, 800],
  ]) {
    for (const lang of ["en", "ar"]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${origin}/?page=settings&lang=${lang}`);
      const mine = page.getByRole("radiogroup", { name: lang === "en" ? "Your language" : "لغتك" });
      await mine.waitFor({ timeout: 15000 });
      await page.waitForTimeout(300);
      // Each language's own picture shows that language ticked, as a learner who chose it sees it.
      await mine.locator(`[data-value=${lang}]`).click();
      await page.waitForTimeout(300);
      await shot(page, `${device}-${lang}-settings-languages`);
      const body = await page.locator("main").innerText();
      assert.doesNotMatch(body, /Site language|لغة الموقع/, `${device} ${lang}: site-language row`);
      assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
      // Picking the other language switches the whole site, with its direction, at once.
      const other = lang === "en" ? "ar" : "en";
      await mine.locator(`[data-value=${other}]`).click();
      await page.waitForFunction((want) => document.documentElement.lang === want, other);
      assert.equal(
        await page.evaluate(() => document.documentElement.dir),
        other === "ar" ? "rtl" : "ltr",
      );
      await page.getByRole("heading", { name: other === "ar" ? "اللغات" : "Languages" }).waitFor();
      assert.equal(
        await page.evaluate(() => JSON.parse(localStorage.getItem("rita_learner_language"))),
        other,
      );
      assert.deepEqual(errors, []);
      await page.close();
    }
  }

  for (const [device, width, height] of [
    ["phone", 390, 844],
    ["pc", 1280, 800],
  ]) {
    for (const lang of ["en", "ar"]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${origin}/?lang=${lang}`);
      const opener = page.getByRole("button", {
        name: lang === "en" ? "Save the cards to Flashcards" : "احفظ البطاقات في الفلاش كاردز",
      });
      await opener.waitFor({ timeout: 15000 });
      await opener.click();
      await page.locator(".st-save-panel").waitFor();
      await page.locator(".st-save-panel").scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await shot(page, `${device}-${lang}-save-dialog`);
      assert.equal(
        await page.evaluate(() => document.documentElement.dir),
        lang === "ar" ? "rtl" : "ltr",
      );
      // The save panel and the window note follow the site; only the cards keep their words.
      const panelText = await page.locator(".st-save-panel").innerText();
      if (lang === "en") {
        const words = panelText.replace(/morning|coffee|work|lunch|evening/g, "");
        assert.doesNotMatch(
          words.replace(/der Morgen|der Kaffee|die Arbeit|das Mittagessen|der Abend/g, ""),
          ARABIC,
          `${device}: Arabic left in the English save panel: ${panelText}`,
        );
        assert.match(panelText, /Save 5 cards/);
        assert.match(panelText, /Cancel/);
        const note = await page.locator(".st-practice-window-note").innerText();
        assert.doesNotMatch(note, ARABIC, `${device}: Arabic note in English: ${note}`);
      } else {
        assert.match(panelText, /احفظ 5 بطاقات/);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log("Practice save look: pictures in " + out);
