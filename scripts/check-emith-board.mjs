// Emith on the free conversation's empty board (EmithBoardFilm in the real FreeTalkBoard), on a
// stand-in call page: no account, voice or database is contacted. Checks, in a wide board and in a
// phone's sheet:
//  - the board is a white ruled page from edge to edge with one of the three films in its middle, and
//    no words over it; the ruled page goes with the drawing;
//  - the drawing moves, and the film gives way to the next one by itself;
//  - each opening starts with the next film;
//  - she writes «Hallo» to a German learner and «Hello» to others;
//  - the moment Uzywa writes, the drawing is gone, and the written board shows;
//  - reduced motion gets one still picture; no sideways scroll; no page errors.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/emith-board");
await mkdir(out, { recursive: true });

const entry = `
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {FreeTalkBoard,useBoardSide} from './src/components/rita/FreeTalkBoard';
import {boardsFrom} from './src/lib/free-talk-board';
const RULE='هيني كتبتلك القاعدة على اليمين.\\n[[SHEET]]\\n# Present simple\\n> We use it for habits and facts.\\n## Form\\n| Subject | Verb |\\n|---|---|\\n| I / you / we / they | work |\\n| he / she / it | work**s** |';
const written=boardsFrom([{id:'1',role:'rita',text:RULE}]);
const learning=new URLSearchParams(location.search).get('learning')||'de';
function Page(){
  const side=useBoardSide();
  const [state,setState]=useState('empty');
  window.qaState=setState;
  // As in the call: the screen has long been measured when the board first shows.
  const [ready,setReady]=useState(false);
  useEffect(()=>{setTimeout(()=>setReady(true),50);},[]);
  if(!ready)return null;
  const board=<FreeTalkBoard boards={state==='written'?written:[]} writing={state==='writing'} activeId={null}
    onActive={()=>{}} side={side} learning={learning} onClose={()=>{}}
    footer={side==='sheet'?<div className="ft-board-call"><i/>بسمعك…<button type="button">رجوع للمحادثة</button></div>:null}/>;
  if(side==='sheet')return <section className="ft-board-drawer" aria-label="اللوح"><span className="ft-board-grip"/>{board}</section>;
  return <div className="ft-stage-row" style={{height:'100vh'}}>
    <div className="ft-chat-side"><p style={{padding:40,fontSize:18}}>أهلاً وسهلاً! عن شو بدك نحكي اليوم؟</p></div>
    <div className="ft-board-divider"><span/></div>
    <aside className="ft-board-side" aria-label="اللوح">{board}</aside></div>;
}
createRoot(document.getElementById('app')).render(<Page/>);
`;

const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  jsx: "automatic",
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
        b.onResolve({ filter: /(^@tanstack\/react-start$|\.functions$)/ }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: "export const useServerFn=f=>f;export const createServerFn=()=>({});",
        }));
      },
    },
  ],
});
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const directory of [
  "src/components/rita-study",
  "src/components/rita",
  "src/components/brand",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css =
  compiler.build([...tokens]) +
  (result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "") +
  "body{margin:0;background:#fff}";
if (process.env.BUNDLE_ONLY) {
  console.log("Bundled:", result.outputFiles.map((f) => f.contents.length).join(", "), css.length);
  process.exit(0);
}

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  if (pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (pathname !== "/") {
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
const errors = [];
const shot = async (page, name) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
  }
};
const FILM = ".ft-board-film svg";
const SIZES = {
  laptop: { width: 1440, height: 860 },
  ipad: { width: 1180, height: 820 },
  phone: { width: 390, height: 844 },
};
const TURN = "uzywa-board-film";
/** A page whose empty board starts with film `turn`. */
async function open(size, turn, options = {}, query = "") {
  const context = await browser.newContext({ viewport: SIZES[size], ...options });
  await context.addInitScript(
    ([key, last]) => {
      if (!sessionStorage.getItem("qa")) localStorage.setItem(key, String(last));
      sessionStorage.setItem("qa", "1");
    },
    [TURN, (turn + 2) % 3],
  );
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin + "/" + query);
  await page
    .locator(`${FILM}[data-film="${turn}"] path`)
    .first()
    .waitFor({ state: "attached", timeout: 10000 });
  return { page, close: () => context.close() };
}
const picture = (page) =>
  page.locator(`${FILM} path`).evaluateAll((els) => els.map((el) => el.getAttribute("d")).join(""));

/** The moments worth looking at, in seconds from the start of a film's own loop. */
const MOMENTS = [
  [0.5, 4.5],
  [2.9, 5.6],
  [0.5, 3.3],
];
try {
  for (const size of Object.keys(SIZES)) {
    await Promise.all(
      [0, 1, 2].map(async (turn) => {
        const { page, close } = await open(size, turn);
        const started = Date.now();
        const look = await page.evaluate((film) => {
          const empty = document.querySelector(".ft-board-empty");
          const svg = document.querySelector(film);
          const art = svg.getBoundingClientRect();
          const box = empty.getBoundingClientRect();
          const frame = empty.closest(".ft-board-side, .ft-board-drawer");
          return {
            ground: getComputedStyle(frame).backgroundColor,
            lines: getComputedStyle(frame).backgroundImage,
            inside:
              art.left >= box.left - 1 &&
              art.right <= box.right + 1 &&
              art.bottom <= box.bottom + 1,
            size: Math.min(art.width, art.height),
            // The picture is centred in the svg's box, and the box in the board.
            fit: svg.getAttribute("preserveAspectRatio"),
            across: Math.abs(art.left + art.right - box.left - box.right) / 2,
            down: Math.abs(art.top + art.bottom - box.top - box.bottom) / 2,
            scrolls: empty.scrollHeight > empty.clientHeight + 1,
            sideways: document.documentElement.scrollWidth > innerWidth,
            words: document.querySelectorAll(".ft-board-empty button").length,
          };
        }, FILM);
        assert.equal(look.ground, "rgb(255, 255, 255)", "white paper");
        assert.match(look.lines, /repeating-linear-gradient/, "ruled lines behind her");
        assert.ok(
          look.fit === "xMidYMid meet" && look.across < 2 && look.down <= 20,
          `${size}: in the middle: ${JSON.stringify(look)}`,
        );
        assert.ok(look.inside && look.size > 280, `${size}: she fits: ${JSON.stringify(look)}`);
        assert.ok(!look.scrolls && !look.sideways && !look.words, JSON.stringify(look));
        for (const at of MOMENTS[turn]) {
          await page.waitForTimeout(Math.max(0, (2.3 + at) * 1000 - (Date.now() - started)));
          await shot(page, `${size}-film${turn + 1}-${at}`);
        }
        await close();
      }),
    );
  }

  // Alone, so the machine's speed is measured on one page: how often the drawing changes.
  {
    const { page, close } = await open("ipad", 2);
    await page.waitForTimeout(4600);
    const rate = await page.evaluate(
      (film) =>
        new Promise((done) => {
          const seen = [];
          const watch = new MutationObserver(() => seen.push(performance.now()));
          watch.observe(document.querySelector(film), { attributes: true, subtree: true });
          setTimeout(() => {
            watch.disconnect();
            const gaps = seen.slice(1).map((t, i) => t - seen[i]);
            done({ pictures: seen.length / 2, longest: Math.round(Math.max(...gaps)) });
          }, 2000);
        }),
      FILM,
    );
    console.log(`${engine}: ${rate.pictures} pictures a second, longest gap ${rate.longest}ms`);
    assert.ok(rate.pictures >= 15, "it moves: " + JSON.stringify(rate));
    // The next film comes by itself.
    await page.locator(`${FILM}[data-film="0"]`).waitFor({ state: "attached", timeout: 15000 });
    // Uzywa writes: the drawing goes at once, then the board itself shows.
    await page.evaluate(() => window.qaState("writing"));
    await page.locator(".ft-board-writing").waitFor();
    assert.equal(await page.locator(FILM).count(), 0, "no drawing while she writes");
    await page.waitForTimeout(700);
    await shot(page, "ipad-writing");
    await page.evaluate(() => window.qaState("written"));
    await page.locator('.ft-board-tab[aria-selected="true"]').waitFor();
    assert.equal(await page.locator(FILM).count(), 0, "no drawing on a written board");
    assert.equal(
      await page.locator(".ft-board-side").evaluate((el) => getComputedStyle(el).backgroundImage),
      "none",
      "the ruled page goes with the drawing",
    );
    await page.waitForTimeout(1800);
    await shot(page, "ipad-written");
    // The next opening starts with the next film.
    await page.reload();
    await page.locator(`${FILM}[data-film="0"] path`).first().waitFor({ state: "attached" });
    await close();
  }

  // Reduced motion: one still picture. German and English learners get their own hello.
  const still = async (query) => {
    const { page, close } = await open("ipad", 1, { reducedMotion: "reduce" }, query);
    const first = await picture(page);
    assert.ok(first.length > 5000, "a full picture");
    await page.waitForTimeout(700);
    assert.equal(await picture(page), first, "it stays still");
    if (query) await shot(page, "still-hello");
    await close();
    return first;
  };
  assert.notEqual(await still(""), await still("?learning=en"), "Hallo or Hello");

  assert.deepEqual(errors, [], "no page errors");
  console.log(`Emith's empty board checked in ${engine}; screenshots in output/emith-board.`);
} finally {
  await browser.close();
  server.close();
}
