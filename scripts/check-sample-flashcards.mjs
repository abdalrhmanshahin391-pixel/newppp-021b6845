// The sample flashcards a new learner gets (src/lib/demo-seed.ts), shown in the real StudyPlayer.
// German and English learning spaces, phone and PC, Arabic and English page direction.
// With LABEL=before it takes the same pictures of main, to compare. Offline: card flags are a
// fixture, no account is used.
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, process.env.OUT_DIR || "output/sample-flashcards");
const label = process.env.LABEL || "after";
await mkdir(out, { recursive: true });

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {StudyPlayer} from './src/components/study/StudyPlayer';
import * as seed from './src/lib/demo-seed';
const params=new URLSearchParams(location.search);
window.qaSeed=seed;
function App(){
  seed.seedDemoContent();
  const sample=seed.sampleCards?seed.sampleCards():null;
  const board=seed.sampleBoard?seed.sampleBoard():JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('rita_study_subjects'))||'[]'));
  const cards=sample?[...sample.cardsA,...sample.cardsB]:(seed.SAMPLE_CARDS_A?[...seed.SAMPLE_CARDS_A,...seed.SAMPLE_CARDS_B]:[]);
  const title=board[0]?board[0].name+' · '+(board[0].subs[0]?.name??''):'';
  return <StudyPlayer open title={title} cards={cards} onClose={()=>{}}/>;
}
createRoot(document.getElementById('app')).render(<App/>);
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
        b.onResolve({ filter: /[\\/]use-card-flags$/ }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents:
            "export function useCardFlags(){return {isFlagged:()=>false,busy:false,setFlagged:async()=>{},flags:[]}}",
        }));
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const file of [
  "src/components/study/StudyPlayer.tsx",
  "src/components/study/FlipCard.tsx",
  "src/components/study/FlagButton.tsx",
]) {
  const text = await readFile(resolve(root, file), "utf8");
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
  // The learning language must be in place before the app's modules read it.
  const lang = url.searchParams.get("learn") || "";
  const ui = url.searchParams.get("ui") === "en" ? "en" : "ar";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="${ui}" dir="${ui === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body><script>localStorage.clear();${lang ? `localStorage.setItem("uzywa_active_language",${JSON.stringify(lang)});localStorage.setItem("uzywa_legacy_language",${JSON.stringify(lang)});` : ""}</script><div id="app"></div><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const MEDICAL = /cardio|myocard|heart|troponin|STEMI|ECG/i;
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
try {
  for (const learn of ["de", "en"]) {
    for (const [device, width, height] of [
      ["phone", 390, 844],
      ["pc", 1280, 800],
    ]) {
      for (const ui of ["ar", "en"]) {
        const page = await browser.newPage({ viewport: { width, height } });
        await page.goto(`${origin}/?learn=${learn}&ui=${ui}`);
        await page.getByText("Sample subject").first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(600);
        const name = `${label}-${engine}-${learn}-${device}-${ui}`;
        await page.screenshot({ path: resolve(out, `${name}-front.png`) });
        if (process.env.PRINT_PREVIEW) {
          const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
          console.log(`PREVIEW ${name}-front ${jpg.toString("base64")}`);
        }
        const front = await page.locator("body").innerText();
        await page.keyboard.press(" ");
        await page.waitForTimeout(900);
        await page.screenshot({ path: resolve(out, `${name}-back.png`) });
        // Small copies printed into the job log (PRINT_PREVIEW=1), for readers who can't
        // download the artifact.
        if (process.env.PRINT_PREVIEW) {
          const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
          console.log(`PREVIEW ${name}-back ${jpg.toString("base64")}`);
        }
        const back = await page.locator("body").innerText();
        if (label === "after") {
          assert.doesNotMatch(front + back, MEDICAL, `${name}: medical text on the sample cards`);
          assert.match(front, learn === "de" ? /German A1/ : /English A1/, `${name}: sample title`);
          assert.match(
            front,
            learn === "de" ? /Guten Morgen/ : /I am a student/,
            `${name}: first card`,
          );
        }
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log("Sample flashcards: pictures in " + out);
