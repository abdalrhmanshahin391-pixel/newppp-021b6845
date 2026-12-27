// The sample flashcards a new learner gets (src/lib/demo-seed.ts), shown in the real StudyPlayer.
// German and English learning spaces, phone and PC, Arabic and English page direction.
// Each card's Listen button too: it says the card's side in the learned language, only when pressed
// (the device's voices are stand-ins that write down what they are asked), on phone, iPad and PC.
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
// ?own=1: cards a learner writes, in every order, for the Listen button.
const OWN=[
  {id:'a',front:'das Haus',back:'بيت\\nthe house'},
  {id:'b',front:'مفتاح',back:'der Schlüssel'},
  {id:'c',front:'the train station',back:'Das ist der Bahnhof.'},
  {id:'d',front:'صورة',back:'رسمة'},
  {id:'e',front:'Als ich gestern Abend nach Hause gekommen bin, war die Tür offen und das Licht in der Küche hat noch gebrannt, obwohl niemand zu Hause war.',back:'باب'},
];
function App(){
  seed.seedDemoContent();
  const sample=seed.sampleCards?seed.sampleCards():null;
  const board=seed.sampleBoard?seed.sampleBoard():JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('rita_study_subjects'))||'[]'));
  const cards=sample?[...sample.cardsA,...sample.cardsB]:(seed.SAMPLE_CARDS_A?[...seed.SAMPLE_CARDS_A,...seed.SAMPLE_CARDS_B]:[]);
  const title=board[0]?board[0].name+' · '+(board[0].subs[0]?.name??''):'';
  if(params.get('own')) return <StudyPlayer open title="My own cards" cards={OWN} onClose={()=>{}}/>;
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

  if (label === "after") {
    const own = async (width, height, voices, ui = "en") => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      page.on("pageerror", (error) => assert.fail(error.message));
      await page.addInitScript((langs) => {
        window.__said = [];
        const synth = {
          speaking: false,
          pending: false,
          paused: false,
          getVoices: () => langs.map((lang) => ({ lang, name: lang, voiceURI: lang })),
          resume() {},
          speak(said) {
            if (!said.text.trim()) return;
            const line = { text: said.text, voice: said.voice?.lang, end: "" };
            window.__said.push(line);
            synth.speaking = true;
            synth.now = { said, line };
            setTimeout(() => said.onstart?.(), 5);
            synth.timer = setTimeout(() => {
              synth.speaking = false;
              line.end = "heard";
              said.onend?.();
            }, 1200);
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
      await page.goto(`${origin}/?learn=de&ui=${ui}&own=1`);
      await page.locator(".st-listen").waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      return page;
    };
    const shot = async (page, name) => {
      await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
      if (process.env.PRINT_PREVIEW) {
        const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
        console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
      }
    };
    const saidIs = (page, texts) =>
      page.waitForFunction(
        (want) => JSON.stringify(window.__said.map((line) => line.text)) === want,
        JSON.stringify(texts),
        { timeout: 6000 },
      );
    for (const [device, width, height, ui] of [
      ["phone", 390, 844, "en"],
      ["phone-ar", 390, 844, "ar"],
      ["ipad", 820, 1180, "en"],
      ["ipad-wide", 1180, 820, "en"],
      ["pc", 1280, 800, "en"],
    ]) {
      const page = await own(width, height, ["en-US", "ar-SA", "de-DE"], ui);
      const listen = page.locator(".st-listen");
      const next = page.getByRole("button", { name: "Next card" });
      const side = page.getByRole("button", { name: "Got it" });
      assert.deepEqual(await page.evaluate(() => window.__said), [], `${device}: silent at first`);
      await shot(page, `hear-${device}-front`);
      await listen.click();
      await page.locator(".st-listen[data-playing]").waitFor();
      await saidIs(page, ["das Haus"]);
      assert.equal(await side.count(), 0, `${device}: hearing does not flip the card`);
      await shot(page, `hear-${device}-playing`);

      // The answer side still says the German word, and stays on the answer.
      await page.getByRole("button", { name: "Show answer" }).click();
      await page.waitForTimeout(500);
      await listen.click();
      await saidIs(page, ["das Haus", "das Haus"]);
      assert.equal(await side.count(), 1, `${device}: still on the answer`);
      await page.waitForTimeout(250);
      await shot(page, `hear-${device}-back`);

      // The next card stops it and says nothing by itself. Meaning in front: the German behind it.
      await next.click();
      await page.waitForTimeout(450);
      const after = await page.evaluate(() => window.__said);
      assert.deepEqual([after.length, after[1].end], [2, "stopped"], `${device}: the next card`);
      await listen.click();
      await saidIs(page, ["das Haus", "das Haus", "der Schlüssel"]);
      await next.click();
      await page.waitForTimeout(450);
      await listen.click();
      await saidIs(page, ["das Haus", "das Haus", "der Schlüssel", "Das ist der Bahnhof."]);
      assert.deepEqual(
        [...new Set((await page.evaluate(() => window.__said)).map((line) => line.voice))],
        ["de-DE"],
      );

      // Nothing in German on the card: no button. A long sentence stays clear of it.
      await next.click();
      await page.waitForTimeout(450);
      assert.equal(await listen.count(), 0, `${device}: nothing to hear, no button`);
      await next.click();
      await page.waitForTimeout(450);
      await shot(page, `hear-${device}-long`);
      const box = await listen.boundingBox();
      assert.ok(box.height >= 44 && box.width >= 44, `${device}: ${JSON.stringify(box)}`);
      const covered = await page.evaluate(() => {
        const button = document.querySelector(".st-listen").getBoundingClientRect();
        return [...document.querySelectorAll('[aria-label="Flip card"] :is(p, span)')].filter(
          (part) => {
            if (getComputedStyle(part).visibility !== "visible") return false; // the side turned away
            const range = document.createRange();
            range.selectNodeContents(part);
            return [...range.getClientRects()].some(
              (r) =>
                r.left < button.right &&
                r.right > button.left &&
                r.top < button.bottom &&
                r.bottom > button.top,
            );
          },
        ).length;
      });
      assert.equal(covered, 0, `${device}: the button covers the card's words`);
      await page.close();
    }

    // The keyboard: Space on the button hears the card; anywhere else it flips it, as before.
    const keys = await own(1280, 800, ["de-DE"]);
    for (let i = 0; i < 12; i += 1) {
      await keys.keyboard.press("Tab");
      if (await keys.evaluate(() => document.activeElement?.classList.contains("st-listen"))) break;
    }
    await keys.keyboard.press(" ");
    await saidIs(keys, ["das Haus"]);
    assert.equal(await keys.getByRole("button", { name: "Got it" }).count(), 0);
    await keys.evaluate(() => document.activeElement?.blur());
    await keys.keyboard.press(" ");
    await keys.getByRole("button", { name: "Got it" }).waitFor();
    await keys.close();

    // No German voice on the device: it says so, and never reads the word in another one.
    const mute = await own(390, 844, ["ar-SA"]);
    await mute.locator(".st-listen").click();
    await mute.getByText("This device has no voice for this language").waitFor();
    assert.deepEqual(await mute.evaluate(() => window.__said), []);
    await mute.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log("Sample flashcards: pictures in " + out);
