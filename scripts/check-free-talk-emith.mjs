// The free conversation's study circle (FreeTalkEmith) on a plain stage, with fixture server
// functions: no account, voice or database is contacted. Checks (Dec 18 2026): the wheel has the
// four slices the owner kept (no «جرّبها بصوتك», «بالعربي», «ليش هيك؟», «انتبه للغلطة»), and the
// word window («معنى ونطق») opens as a styled card at the stage's bottom right, not unstyled in
// the top corner. PRINT_PREVIEW=1 prints small JPEG copies into the log.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/free-talk-emith");
await mkdir(out, { recursive: true });

const entry = `
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {FreeTalkEmith} from './src/components/rita/FreeTalkEmith';
import './src/components/rita/free-talk-board.css';
import './src/components/rita/free-talk.css';
// The line under the dock when a call fails (RitaRealtimeV3), on the page's right-to-left side.
const dockLines=["Uzywa's voice is not available for this language yet.","صوت Uzywa مش متوفر لهاي اللغة لهلأ."];
function Dock(){
  return <div className="uz-rc-page" dir="rtl">{dockLines.map(t=>
    <p key={t} className="uz-rc-error ft-dock-note" role="alert" dir="auto">{t}</p>)}</div>;
}
function Page(){
  const stage=useRef(null),chat=useRef(null),hold=useRef(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  return <div ref={stage} className="qa-stage" dir="rtl">
    <div ref={chat} className="qa-chat">
      <p data-chat-line="rita" dir="auto">Ich möchte essen.</p>
      <p data-chat-line="you" dir="auto">Ich interessiere mich für Sokrates.</p>
    </div>
    <div className="qa-board"><h2>MODALVERB + INFINITIV</h2><p>Ich möchte essen.</p></div>
    {ready&&<FreeTalkEmith host={stage.current} place="stage" chat={chat.current} boardPick={null}
      onClearBoard={()=>{}} holdRef={hold} live onAsk={(t)=>{(window.qaAsked||=[]).push(t)}}/>}
  </div>;
}
window.qaSelect=(wanted)=>{
  const el=[...document.querySelectorAll('[data-chat-line]')].find(e=>e.textContent.includes(wanted));
  const node=el.firstChild,from=node.textContent.indexOf(wanted);
  const range=document.createRange();range.setStart(node,from);range.setEnd(node,from+wanted.length);
  const sel=document.getSelection();sel.removeAllRanges();sel.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
};
createRoot(document.getElementById('app')).render(new URLSearchParams(location.search).has('dock')?<Dock/>:<Page/>);
`;

const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "/assets/fonts/*"],
  loader: { ".webp": "file", ".jpg": "file", ".png": "file", ".svg": "file", ".woff2": "file" },
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-boundaries",
      setup(b) {
        b.onResolve(
          { filter: /(^@tanstack\/react-start$|[\\/]tts-auth$|\.functions$)/ },
          (args) => ({
            path: args.path,
            namespace: "fixture",
          }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return {
              contents: "export const useServerFn=f=>f;export const createServerFn=()=>({});",
            };
          if (path.endsWith("tts-auth"))
            return {
              contents: `export const ttsHeaders=async()=>({"Content-Type":"application/json"});`,
            };
          return {
            contents: [
              "export async function explainPhrase({data}){await new Promise(r=>setTimeout(r,300));return {ok:true,explanation:{lang:'de',translation_ar:'أريد',pronunciation_ar:'مُشْتِه',tip_ar:''}}}",
              "export async function boardMakeCards(){return {ok:true,cards:[]}}",
              "export async function boardMakeMcq(){return {ok:true,questions:[]}}",
              "export async function lqBoard(){return {subjects:[],subtopics:[]}}",
              "export async function lqAddSubject(){throw new Error('Unexpected save')}",
              "export async function lqAddSubtopic(){throw new Error('Unexpected save')}",
              "export async function lqSaveStudyQuestions(){throw new Error('Unexpected save')}",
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
for (const directory of ["src/components/rita-study", "src/components/rita"]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const bundledCss = result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const css =
  compiler.build([...tokens]) +
  bundledCss +
  `
body{margin:0;background:#fff}
.qa-stage{position:relative;display:grid;grid-template-columns:1fr 1fr;height:100vh;overflow:hidden;font:16px Figtree,sans-serif}
.qa-chat{padding:40px;display:grid;align-content:start;gap:24px}
.qa-chat p{margin:0;font-size:18px}
.qa-board{padding:40px;background:#f4f4f6}
`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (/\.(png|webp|jpg|svg|woff2)$/.test(url.pathname)) {
    const pub = resolve(root, "public");
    const path = resolve(pub, "." + url.pathname);
    if (!path.startsWith(pub + "/")) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      const type = { ".woff2": "font/woff2", ".svg": "image/svg+xml", ".webp": "image/webp" };
      res.setHeader("Content-Type", type[extname(path)] ?? "image/png");
      return res.end(await readFile(path));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname === "/api/german/tts") {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const shot = async (page, name) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 70 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const errors = [];
try {
  for (const size of [
    { name: "laptop", width: 1280, height: 800 },
    { name: "ipad", width: 1194, height: 834 },
  ]) {
    const context = await browser.newContext({ viewport: size });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin + "/");
    await page.locator(".st-orb").waitFor();
    await page.evaluate(() => window.qaSelect("möchte"));
    await page.locator('.st-orb[data-state="armed"]').waitFor();
    await page.locator(".st-orb").click();
    await page.locator(".st-wedge").first().waitFor();
    await page.waitForTimeout(700);
    const slices = await page
      .locator(".st-wedge")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-service")));
    assert.deepEqual(slices, ["meaning", "make_cards", "make_mcq", "word_by_word"], "four slices");
    await shot(page, `${size.name}-wheel`);

    // A slice is clipped to its ring piece, so click its label, not the middle of its box.
    const meaning = await page.locator('[data-service="meaning"] .st-wedge-in').boundingBox();
    await page.mouse.click(meaning.x + meaning.width / 2, meaning.y + meaning.height / 2);
    const card = page.locator(".st-meaning");
    await card.waitFor();
    await page.waitForTimeout(800);
    const look = await page.evaluate(() => {
      const el = document.querySelector(".st-meaning");
      const cs = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return {
        position: cs.position,
        background: cs.backgroundColor,
        right: innerWidth - box.right,
        bottom: innerHeight - box.bottom,
        top: box.top,
        width: box.width,
      };
    });
    assert.equal(look.position, "absolute", "the word window is placed, not in the page's flow");
    assert.equal(look.background, "rgb(255, 255, 255)", "the word window is a white card");
    assert.ok(
      look.right < 40 && look.bottom < 40,
      "it sits at the bottom right: " + JSON.stringify(look),
    );
    assert.ok(look.top > size.height / 3, "it is not in the top corner: " + JSON.stringify(look));
    assert.ok(look.width <= 340, "it keeps its card width");
    await shot(page, `${size.name}-meaning`);
    await context.close();
  }
  for (const size of [
    { name: "phone", width: 390, height: 844 },
    { name: "ipad", width: 1194, height: 834 },
    { name: "laptop", width: 1280, height: 800 },
  ]) {
    const context = await browser.newContext({ viewport: size });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin + "/?dock=1");
    await page.locator(".uz-rc-error").first().waitFor();
    const lines = await page.locator(".uz-rc-error").evaluateAll((els) =>
      els.map((el) => {
        const text = el.firstChild;
        const at = (from) => {
          const range = document.createRange();
          range.setStart(text, from);
          range.setEnd(text, from + 1);
          return range.getBoundingClientRect();
        };
        const stop = at(text.length - 1);
        const before = at(text.length - 2);
        return { stopIsAfter: stop.left > before.left, wide: el.scrollWidth > el.clientWidth };
      }),
    );
    assert.deepEqual(
      lines,
      [
        { stopIsAfter: true, wide: false },
        { stopIsAfter: false, wide: false },
      ],
      `the full stop ends the line in its own direction (${size.name})`,
    );
    await shot(page, `${size.name}-dock-line`);
    await context.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log(
    `Free conversation circle checked in ${engine}; screenshots in output/free-talk-emith.`,
  );
} finally {
  await browser.close();
  server.close();
}
