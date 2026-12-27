// The free conversation's study circle (FreeTalkEmith) on a plain stage, with fixture server
// functions: no account, voice or database is contacted. Checks: the wheel has «فهّمني» at the top
// (Dec 27 2026) and the four slices the owner kept (no «جرّبها بصوتك», «بالعربي», «ليش هيك؟», «انتبه
// للغلطة»); on the real board and in the chat «فهّمني» writes every selected word with its meaning in
// the circle's window and sends nothing to the call (the answers' lines are stand-ins, the page's
// own code lays them out); and the word window («معنى ونطق») opens as a styled card at the stage's bottom right, not unstyled in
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

const KITCHEN = [
  ["ثلاجة", "fridge", "der Kühlschrank"],
  ["فرن", "oven", "der Ofen"],
  ["مجلى", "sink", "die Spüle"],
  ["سكينة", "knife", "das Messer"],
  ["صحن", "plate", "der Teller"],
  ["معلقة", "spoon", "der Löffel"],
];
const words = (own, column) =>
  `Words.\n[[SHEET]]\n# Kitchen words\n> Everyday things you find in a kitchen.\n## Words\n| ${own} | German |\n${KITCHEN.map((row) => `| ${row[column]} | **${row[2]}** |`).join("\n")}\n! Watch out: Messer is das, not der.`;
const BOARD = { ar: words("Arabic", 0), en: words("English", 1) };
// The model's lines for each word, as it is asked to write them (word | meaning).
const MEANINGS = {
  ar: {
    der: "الـ",
    die: "الـ",
    das: "الـ",
    Kühlschrank: "ثلاجة",
    Ofen: "فرن",
    Spüle: "مجلى",
    Messer: "سكينة",
    Teller: "صحن",
    Löffel: "معلقة",
    Ich: "أنا",
    koche: "بطبخ",
    heute: "اليوم",
    mit: "مع",
    meiner: "تبعتي",
    Schwester: "أخت",
  },
  en: {
    der: "the",
    die: "the",
    das: "the",
    Kühlschrank: "fridge",
    Ofen: "oven",
    Spüle: "sink",
    Messer: "knife",
    Teller: "plate",
    Löffel: "spoon",
    Ich: "I",
    koche: "cook",
    heute: "today",
    mit: "with",
    meiner: "my",
    Schwester: "sister",
  },
};
const TOGETHER = { ar: "اليوم بطبخ مع أختي.", en: "I'm cooking with my sister today." };

const entry = `
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {FreeTalkEmith} from './src/components/rita/FreeTalkEmith';
import {FreeTalkBoard,useBoardSide} from './src/components/rita/FreeTalkBoard';
import {boardsFrom} from './src/lib/free-talk-board';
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
// The call with a word list on the real board, as RitaRealtimeV3 lays it out.
const english=new URLSearchParams(location.search).get('learner')==='en';
const LIST=(english?${JSON.stringify(BOARD.en)}:${JSON.stringify(BOARD.ar)});
const boards=boardsFrom([{id:'1',role:'rita',text:LIST}]);
function Call(){
  const side=useBoardSide();
  const [stage,setStage]=useState(null),[chat,setChat]=useState(null),[work,setWork]=useState(null);
  const [pick,setPick]=useState(null),[ready,setReady]=useState(false);
  const hold=useRef(false),handle=useRef(null);
  useEffect(()=>{setTimeout(()=>setReady(true),50);},[]);
  if(!ready)return null;
  const wide=side==='side';
  const board=<FreeTalkBoard ref={handle} boards={boards} writing={false} activeId={null} onActive={()=>{}}
    side={side} learning="de" onClose={()=>{}} onSelection={setPick} holdRef={hold} workRef={setWork}
    footer={wide?null:<div className="ft-board-call"><i/>{english?'Listening…':'بسمعك…'}<button type="button">{english?'Back to the chat':'رجوع للمحادثة'}</button></div>}/>;
  return <main className="edith-premium uz-rc-shell"><div ref={setStage} className="ft-stage-row" style={{height:'100vh'}}>
    <div ref={setChat} className="ft-chat-side" style={{position:'relative'}}>
      <div style={{display:'grid',gap:22,padding:'40px 28px',fontSize:17}}>
        <p data-chat-line="you" dir="auto">{english?'Can you give me some kitchen words?':'أعطيني كلمات عن المطبخ'}</p>
        <p data-chat-line="rita" dir="auto">{english?'I wrote the words on the board.':'هيني كتبتلك الكلمات على اليمين.'}</p>
        <p data-chat-line="you" dir="auto">Ich koche heute mit meiner Schwester.</p>
      </div></div>
    {wide&&<><div className="ft-board-divider"><span/></div><aside className="ft-board-side">{board}</aside></>}
  </div>
  {!wide&&<section className="ft-board-drawer"><span className="ft-board-grip"/>{board}</section>}
  <FreeTalkEmith host={wide?stage:work} place={wide?'stage':'sheet'} chat={chat} boardPick={pick}
    onClearBoard={()=>handle.current?.clearSelection()} holdRef={hold} live
    onAsk={(t)=>{(window.qaAsked||=[]).push(t)}}/></main>;
}
window.qaSelect=(wanted)=>{
  const el=[...document.querySelectorAll('[data-chat-line]')].find(e=>e.textContent.includes(wanted));
  const node=el.firstChild,from=node.textContent.indexOf(wanted);
  const range=document.createRange();range.setStart(node,from);range.setEnd(node,from+wanted.length);
  const sel=document.getSelection();sel.removeAllRanges();sel.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
};
createRoot(document.getElementById('app')).render(new URLSearchParams(location.search).has('dock')?<Dock/>:new URLSearchParams(location.search).has('board')?<Call/>:<Page/>);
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
              "import {wordLesson,wordLessonAnswer} from '@/lib/book-word-lesson';",
              `const MEANINGS=${JSON.stringify(MEANINGS)},TOGETHER=${JSON.stringify(TOGETHER)};`,
              "export async function boardExplain({data}){(window.qaExplain||=[]).push(data);await new Promise(r=>setTimeout(r,300));if(window.qaFail){window.qaFail=false;return {ok:false,code:'failed',message:'تأخرت يوزيوا بالرد. جرّب مرة ثانية.'}}const lines=wordLesson(data.quote,data.list).words.map(w=>w+' | '+MEANINGS[data.learner][w]);if(!data.list)lines.push('TOGETHER: '+TOGETHER[data.learner]);return {ok:true,text:wordLessonAnswer(lines.join('\\n'),data.quote,data.learner==='en',{list:data.list,mixed:data.learner==='en'})}}",
              "export async function boardMakeCards(){return {ok:true,cards:[]}}",
              "export async function boardMakeMcq(){return {ok:true,questions:[]}}",
              "export async function lqBoard(){return {subjects:[],subtopics:[]}}",
              "export async function lqAddSubject(){throw new Error('Unexpected save')}",
              "export async function lqAddSubtopic(){throw new Error('Unexpected save')}",
              "export async function lqSaveStudyQuestions(){throw new Error('Unexpected save')}",
            ].join("\n"),
            resolveDir: root,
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
    assert.deepEqual(
      slices,
      ["gist", "meaning", "make_cards", "make_mcq", "word_by_word"],
      "«فهّمني» and the four slices",
    );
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
  // «فهّمني» on the real board and in the chat.
  for (const size of [
    { name: "ipad", width: 1194, height: 834, learner: "ar" },
    { name: "phone", width: 390, height: 844, learner: "ar" },
    { name: "ipad-en", width: 1194, height: 834, learner: "en" },
  ]) {
    const context = await browser.newContext({
      viewport: size,
      hasTouch: true,
      deviceScaleFactor: process.env.PRINT_PREVIEW ? 2 : 1,
    });
    await context.addInitScript((learner) => {
      localStorage.setItem("rita_learner_language", JSON.stringify(learner));
    }, size.learner);
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/?board=1&learner=${size.learner}`);
    await page.frameLocator("iframe").locator('[data-seg="s1.r6.c2"]').waitFor();
    await page.waitForTimeout(900);
    const press = async (slice) => {
      await page.locator('.st-orb[data-state="armed"]').waitFor();
      await page.locator(".st-orb").click();
      await page.locator(".st-wedge").first().waitFor();
      await page.waitForTimeout(700);
      if (slice === "gist") await shot(page, `explain-${size.name}-wheel`);
      const label = await page.locator(`[data-service="${slice}"] .st-wedge-in`).boundingBox();
      await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
    };
    // Drags over the board from one cell to another, as a learner does. (Safari runs nothing inside
    // the board's frame, so a selection can only be made on the page's layer over it.)
    const drag = async (from, to) => {
      const cell = (seg) =>
        page.frameLocator("iframe").locator(`[data-seg="${seg}"]`).boundingBox();
      const a = await cell(from);
      const b = await cell(to);
      await page.mouse.move(a.x + a.width / 2 - (from === to ? 22 : 0), a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
      await page.mouse.move(b.x + b.width / 2 + 14, b.y + b.height / 2, { steps: 3 });
      await page.mouse.up();
    };
    const rows = () =>
      page
        .locator(".ft-explain tbody tr")
        .evaluateAll((trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent)));

    // The first three rows of the word list: both columns, as a finger drags over them.
    await drag("s1.r1.c1", "s1.r3.c2");
    await press("gist");
    await page.locator(".ft-explain-wait").waitFor();
    await page.locator(".ft-explain table").waitFor();
    await page.waitForTimeout(700);
    await shot(page, `explain-${size.name}-words`);
    const mean = MEANINGS[size.learner];
    assert.deepEqual(
      await rows(),
      ["der", "Kühlschrank", "Ofen", "die", "Spüle"].map((word) => [word, mean[word]]),
      `${size.name}: each selected word with its meaning, no word of the learner's own column`,
    );
    assert.equal(await page.locator(".ft-explain th").count(), 2, "word and meaning only");
    assert.equal(await page.locator(".ft-explain li").count(), 0, "separate words have no whole");
    const fits = await page.evaluate(() => {
      const box = document.querySelector(".fw-frame").getBoundingClientRect();
      const body = document.querySelector(".ft-explain");
      return {
        inside: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
        sideways: body.scrollWidth > body.clientWidth,
        cut: [...body.querySelectorAll("td.is-label")].filter((cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
        }).length,
      };
    });
    assert.deepEqual(fits, { inside: true, sideways: false, cut: 0 }, size.name);

    // The same words again: the same answer, with nothing asked.
    await page.locator(".fw-x").click();
    await page.waitForTimeout(700);
    await drag("s1.r1.c1", "s1.r3.c2");
    await press("gist");
    await page.locator(".ft-explain table").waitFor();
    assert.equal(await page.evaluate(() => window.qaExplain.length), 1, "asked once");

    if (size.name === "phone") {
      // A failed answer says so and can be tried again.
      await page.locator(".fw-x").click();
      await page.waitForTimeout(700);
      await page.evaluate(() => {
        window.qaFail = true;
      });
      await drag("s1.r4.c2", "s1.r4.c2");
      await press("gist");
      await page.locator(".ft-explain [role=alert] button").click();
      await page.locator(".ft-explain table").waitFor();
      assert.deepEqual(await rows(), [
        ["das", mean.das],
        ["Messer", mean.Messer],
      ]);
    } else {
      // A sentence of the chat: its words, then what it says.
      await page.locator(".fw-x").click();
      await page.waitForTimeout(700);
      await page.evaluate(() => window.qaSelect("Ich koche heute mit meiner Schwester."));
      await press("gist");
      await page.locator(".ft-explain li").first().waitFor();
      await page.waitForTimeout(700);
      await shot(page, `explain-${size.name}-sentence`);
      assert.equal((await rows()).length, 6);
      assert.ok((await page.locator(".ft-explain").innerText()).includes(TOGETHER[size.learner]));
      // The practice takes the window back.
      await page.locator(".fw-x").click();
      await page.waitForTimeout(700);
      await drag("s1.r1.c1", "s1.r3.c2");
      await press("make_mcq");
      await page.locator(".st-practice-window").waitFor();
      assert.equal(await page.locator(".ft-explain").count(), 0);
    }
    assert.equal(await page.evaluate(() => window.qaAsked), undefined, "the call hears nothing");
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
