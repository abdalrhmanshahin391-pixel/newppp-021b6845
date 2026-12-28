// An Armenian card that nobody recorded, said by the learner's own device: the real «اسمع» button, the
// real worker, runtime, dictionary and voice model, in the browser engines of an iPhone, an iPad and
// an Android phone. Measures how long a learner waits for a word, checks that a second tap is
// instant, that the page says the sound is being made, that a recorded word is only fetched, and
// that a device that cannot have the voice is told so. Keeps what was said for a listener to judge.
// Run: PLAYWRIGHT_MODULE=… MODEL=hy.onnx node scripts/check-armenian-voice.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { build } from "esbuild";
import { textKey } from "../src/lib/shadowing/cards.ts";
import { KEY_LETTERS, readClips } from "../src/lib/voice/voice-files.ts";

const root = process.cwd();
const out = resolve(root, process.env.OUT_DIR || "output/armenian-voice");
await mkdir(out, { recursive: true });
const model = await readFile(process.env.MODEL);
const list = await readFile(resolve(root, "public/voice/hy.txt"), "utf8").catch(() => "");

// None of these is in the lessons, so each has to be made on the device.
const WORDS = (process.env.WORDS || "թիթեռնիկ ծովախոզուկ խնձորենի ձնծաղիկ ճնճղուկ փղոսկր").split(
  " ",
);
const LINE = "Վաղը երեկոյան մենք թատրոն ենք գնալու։";

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {CardListen} from './src/components/rita-study/CardListen';
import {preparePhrase,speakPhrase} from './src/lib/phrase-cache';
window.__phrase={preparePhrase,speakPhrase};
const cards=window.__cards;
function Page(){const [at,go]=React.useState(0);window.__go=go;
return <main style={{fontFamily:'system-ui',padding:20,maxWidth:560,margin:'0 auto'}}><div className="st-deck" style={{position:'relative'}}>
<div style={{height:260,border:'1px solid #ddd',borderRadius:22,display:'grid',placeItems:'center',fontSize:34,fontWeight:700}} lang="hy">{cards[at]}</div>
<CardListen key={at} text={cards[at]} language="hy" next={window.__ahead?cards.slice(at+1,at+3):[]} say={(ar)=>ar}/></div></main>}
createRoot(document.getElementById('app')).render(<Page/>);`;
const common = {
  bundle: true,
  platform: "browser",
  write: false,
  alias: { "@": resolve(root, "src") },
  define: { "process.env.NODE_ENV": '"production"' },
};
const page = await build({
  ...common,
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  format: "iife",
  outdir: resolve(out, "bundle"),
  plugins: [
    {
      name: "worker-and-boundaries",
      setup(b) {
        b.onLoad({ filter: /[\\/]voice[\\/]maker\.ts$/ }, async ({ path }) => {
          const here = 'new URL("./maker.worker.ts", import.meta.url)';
          const source = await readFile(path, "utf8");
          assert.ok(source.includes(here));
          return { contents: source.replace(here, '"/maker.worker.js"'), loader: "ts" };
        });
        b.onResolve({ filter: /learner-language$/ }, () => ({ path: "x", namespace: "fixture" }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents:
            "export const learnerText=(ar)=>ar;export const currentLearnerLanguage=()=>'ar'",
        }));
      },
    },
  ],
});
const worker = await build({
  ...common,
  entryPoints: [resolve(root, "src/lib/voice/maker.worker.ts")],
  format: "esm",
});
const part = (end) => page.outputFiles.find((file) => file.path.endsWith(end))?.text ?? "";
const types = { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm" };
let asked = [];
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://x");
  asked.push(pathname);
  const stretch = /^\/api\/voice\/model-hy\/(\d+)-(\d+)$/.exec(pathname);
  const send = (type, body) => response.setHeader("content-type", type).end(body);
  try {
    if (pathname === "/")
      return send(
        "text/html; charset=utf-8",
        `<!doctype html><html dir="rtl" lang="ar"><meta name="viewport" content="width=device-width"><style>${part(".css")} button{border:0;font:inherit}</style><body style="margin:0"><div id="app"></div><script src="/page.js"></script>`,
      );
    if (pathname === "/page.js") return send("text/javascript; charset=utf-8", part(".js"));
    if (pathname === "/maker.worker.js")
      return send("text/javascript; charset=utf-8", worker.outputFiles[0].text);
    if (stretch)
      return send("application/octet-stream", model.subarray(+stretch[1], +stretch[2] + 1));
    if (pathname === "/voice/hy.txt") return send("text/plain", list);
    return send(
      types[extname(pathname)] ?? "application/octet-stream",
      await readFile(resolve(root, `public${pathname}`)),
    );
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

const { devices, ...engines } = (await import(process.env.PLAYWRIGHT_MODULE)).default;
const DEVICES = [
  ["ipad", "webkit", devices["iPad Pro 11"]],
  ["iphone", "webkit", devices["iPhone 15"]],
  ["android", "chromium", devices["Pixel 7"]],
];
const only = process.env.DEVICE?.split(",");
const waits = {};
for (const [name, engine, device] of DEVICES) {
  if (only && !only.includes(name)) continue;
  // With a folder of its own, like a real browser: a private window forgets the voice between visits.
  const folder = await mkdtemp(join(tmpdir(), "voice-"));
  const context = await engines[engine].launchPersistentContext(folder, device);
  const other = await mkdtemp(join(tmpdir(), "voice-"));
  const errors = [];
  const open = async (cards, { ahead = false, line, at = context } = {}) => {
    const tab = await at.newPage();
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.addInitScript(
      ([cards, ahead, line]) => {
        window.__cards = cards;
        window.__ahead = ahead;
        window.__plays = [];
        // No voice of its own, like nearly every device in Armenian.
        Object.defineProperty(window, "speechSynthesis", {
          value: {
            getVoices: () => [{ lang: "en-US", name: "x", voiceURI: "x" }],
            cancel() {},
            speak() {},
            addEventListener() {},
            removeEventListener() {},
          },
        });
        if (line) Object.defineProperty(navigator, "connection", { value: line });
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          window.__plays.push([performance.now(), this.src]);
          return play.call(this);
        };
      },
      [cards, ahead, line],
    );
    await tab.goto(origin);
    await tab.locator(".st-listen").waitFor();
    return tab;
  };
  /** Seconds from the tap until the word is given to the player; the first clip is the silent one. */
  const tap = async (tab, limit = 60_000) => {
    const from = await tab.evaluate(() => {
      window.__plays = [];
      const at = performance.now();
      document.querySelector(".st-listen").click();
      return at;
    });
    await tab.waitForFunction(
      () =>
        new Set(window.__plays.map(([, src]) => src)).size > (window.__silent ? 0 : 1) ||
        /ما قدرنا|واي فاي/.test(document.querySelector(".st-listen-note").textContent),
      null,
      { timeout: limit, polling: 20 },
    );
    const plays = await tab.evaluate(() => window.__plays);
    assert.ok(
      plays.length,
      `${name}: it was said (${await tab.locator(".st-listen-note").textContent()}) ${errors}`,
    );
    return (plays.at(-1)[0] - from) / 1000;
  };
  const quiet = (tab) =>
    tab.waitForFunction(() => !document.querySelector(".st-listen[data-playing]"), null, {
      timeout: 60_000,
    });
  const kept = async (tab, n) => {
    const until = Date.now() + 120_000;
    const count = async () => (await (await caches.open("uzywa-made-voice-v1")).keys()).length;
    while ((await tab.evaluate(count)) < n) {
      assert.ok(Date.now() < until, `${name}: ${n} words were made`);
      await tab.waitForTimeout(100);
    }
  };
  const got = {};

  // The first visit ever: the voice comes to the device while the card is on the screen.
  let began = Date.now();
  let tab = await open([WORDS[0], ...WORDS.slice(1), LINE]);
  await tab.locator(".st-listen").click();
  await tab.locator(".st-listen[aria-busy]").waitFor({ timeout: 5000 });
  const says = await tab.locator(".st-listen-note").textContent();
  assert.match(says, /عم ن/, `${name}: it says that the sound is on its way (${says})`);
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: resolve(out, `${name}-coming.png`) });
  await kept(tab, 1);
  got.firstEver = (Date.now() - began) / 1000;
  await quiet(tab);

  // New words one after the other, each tapped the moment it shows, with nothing made ahead of it.
  got.word = [];
  for (let i = 1; i < 4; i += 1) {
    await tab.evaluate((i) => window.__go(i), i);
    await tab.waitForTimeout(30);
    got.word.push(await tap(tab));
    await quiet(tab);
  }
  got.again = await tap(tab);
  assert.ok(got.again < 0.5, `${name}: a second tap is instant (${got.again})`);
  await quiet(tab);
  await tab.evaluate((i) => window.__go(i), WORDS.length);
  await tab.waitForTimeout(30);
  got.sentence = await tap(tab);
  // It is kept just after it starts: closing the page at that moment would lose it.
  await kept(tab, 5);
  await tab.close();

  // The next visit: the voice is on the device and only has to be opened. A kept word is instant.
  asked = [];
  tab = await open([WORDS[1], WORDS[4], WORDS[5]], { ahead: true });
  // How long this engine itself takes for its first sound on a page, which is no wait for the voice.
  got.engineWakes = await tab.evaluate(async () => {
    const from = performance.now();
    const ctx = new AudioContext();
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, 1, 22050);
    source.connect(ctx.destination);
    source.start();
    await new Audio(URL.createObjectURL(new Blob([]))).play().catch(() => undefined);
    return (performance.now() - from) / 1000;
  });
  got.keptWord = await tap(tab);
  console.log(name, JSON.stringify(got));
  assert.ok(got.keptWord < 1, `${name}: a word made before is kept (${got.keptWord})`);
  await kept(tab, 7);
  assert.ok(
    !asked.some((path) => path.includes("model-hy")),
    `${name}: the voice is not fetched twice`,
  );
  await quiet(tab);
  await tab.evaluate(() => window.__go(2));
  await tab.waitForTimeout(30);
  got.madeAhead = await tap(tab);
  assert.ok(got.madeAhead < 0.5, `${name}: the next cards are made ahead (${got.madeAhead})`);
  const clips = await tab.evaluate(async () => {
    const store = await caches.open("uzywa-made-voice-v1");
    return Promise.all(
      (await store.keys()).map(async (key) => [
        key.url.split("/").pop(),
        Array.from(new Int16Array(await (await store.match(key)).arrayBuffer())),
      ]),
    );
  });
  for (const text of [...WORDS, LINE]) {
    const clip = clips.find(([key]) => key === textKey(text));
    assert.ok(clip?.[1].length > 4000, `${name}: ${text} was made`);
    await writeFile(
      resolve(out, `${name}-${text.replace(/[ ։]/g, "_")}.s16`),
      Buffer.from(Int16Array.from(clip[1]).buffer),
    );
  }
  await tab.close();

  // A new visit whose very first tap is a new word.
  tab = await open([`${WORDS[0]}ներ`]);
  got.firstOfVisit = await tap(tab);
  await kept(tab, 8);
  await tab.close();

  // A word tapped in a conversation or a book: it is made while the learner reads the meaning.
  tab = await open(["տուն"]);
  await tab.evaluate((word) => {
    const { preparePhrase, speakPhrase } = window.__phrase;
    preparePhrase(word, "hy-AM");
    const button = document.body.appendChild(document.createElement("button"));
    button.id = "phrase";
    button.textContent = word;
    button.onclick = async () => {
      const from = performance.now();
      let start = 0;
      const heard = await speakPhrase(word, "hy-AM", 0.95, () => (start = performance.now()));
      window.__heard = { heard, wait: (start - from) / 1000 };
    };
  }, "ծիրանենի");
  await kept(tab, 9);
  await tab.locator("#phrase").click();
  got.phrase = await (await tab.waitForFunction(() => window.__heard)).jsonValue();
  assert.ok(got.phrase.heard, `${name}: a tapped word is heard`);
  assert.ok(
    got.phrase.wait < 0.5,
    `${name}: a tapped word is ready (${JSON.stringify(got.phrase)})`,
  );
  await tab.close();

  // Mobile data that says so: the big file is not sent for, and the card says why.
  asked = [];
  const onData = await engines[engine].launchPersistentContext(other, device);
  tab = await open(["ծիածանային"], { line: { type: "cellular" }, at: onData });
  await tab.locator(".st-listen").click();
  await tab.getByText("واي فاي").waitFor({ timeout: 5000 });
  assert.ok(!asked.some((path) => path.includes("model-hy")));
  await tab.screenshot({ path: resolve(out, `${name}-data.png`) });
  await onData.close();

  // A word of the lessons is only fetched: nothing is made.
  const place = list && readClips(list).get(textKey("տուն").slice(0, KEY_LETTERS));
  if (place) {
    asked = [];
    tab = await open(["Տուն"]);
    await tab.waitForTimeout(500);
    assert.ok(asked.includes(`/api/voice/clips-hy/${place.join("-")}`), `${name}: the recording`);
    assert.ok(!asked.some((path) => path.includes("model-hy")));
    await tab.close();
  }
  assert.deepEqual(errors, [], name);
  waits[name] = got;
  console.log(
    name,
    JSON.stringify(got, (_, v) => (typeof v === "number" ? Number(v.toFixed(2)) : v)),
  );
  await context.close();
}
server.close();
