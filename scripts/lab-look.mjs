// How a chat line that mixes Arabic with another language is set out, in real browsers: the lesson
// page's written column (LessonNotes) and an answer being written in the free conversation
// (ReplyReveal), with saved and made-up lines. No account, model or voice is contacted. Checks that
// every line reads in order: Arabic words run to the left, the words of a foreign phrase to the
// right and stay together, and nothing spills sideways on a phone, a tablet or a computer.
// Saves pictures to output/chat-text. PRINT_PREVIEW=1 prints JPEG copies into the log.
// Run: PLAYWRIGHT_MODULE=… [BROWSER=webkit] [PRINT_PREVIEW=1] node scripts/check-chat-text-look.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/chat-text");
await mkdir(out, { recursive: true });

// The line from the owner's picture (Jan 1 2027), with the model's own thin spaces and hyphens.
const PICTURE =
  "قُل Hello أو Hi، بعدين اسأل\u202fWhat's your name؟، رد\u202fMy name is … أو\u202fI'm …، وإذا بدك تهجّي قول\u202fHow do you spell that؟ وتهجّي الحروف. مثال: Hello, I'm Ahmed. How do you spell that? A\u2011H\u2011M\u2011E\u2011D.\n\nأنا تمام، وإنت؟\n\nالجو اليوم جميل.\u202fخلّينا نرجع للدرس.";
const CASES = {
  picture: [
    ["you", "كيف اعبر عن نفسي"],
    ["rita", PICTURE],
  ],
  hard: [
    ["you", "شو الفرق بين I go و I'm going؟"],
    [
      "rita",
      "I go للعادة، و I'm going لإشي بصير هلأ. بتقول I go to school every day، بس هلأ بتقول I'm going home.",
    ],
    ["you", "طيب I want to go to the market with my friends tomorrow صح؟"],
    [
      "rita",
      'آه صح! الصح كمان: "I\'d like to go to the market with my friends tomorrow." وهاي ألطف شوي.',
    ],
    ["rita", "Ahmed (أحمد) بتنكتب A-H-M-E-D، والموعد 5 PM أو at 7:30، يعني 3 مرات بالأسبوع."],
    ["rita", "مثال:\nHello, I'm Ahmed. Nice to meet you."],
  ],
  languages: [
    [
      "rita",
      "بالألماني بتقول Guten Morgen، وبعدها Wie geht es Ihnen? والرد: Mir geht es gut, danke. Und Ihnen?",
    ],
    ["rita", "بالفرنسي Ça va\u00a0? معناها كيفك، وبتنقال «\u00a0Bonjour\u00a0» للتحية."],
    ["rita", "بالإسباني ¿Cómo te llamas? معناها شو اسمك، والرد Me llamo Ahmed."],
    [
      "rita",
      "بالياباني 食べます。 معناها بوكل، والتحية「こんにちは」. مثال: 私は学生です。毎日日本語を勉強します。",
    ],
    ["rita", "بالكوري 안녕하세요? معناها مرحبا، ومثال: 저는 학생입니다. 만나서 반갑습니다."],
    ["rita", "بالأرمني Բարև ձեզ։ معناها مرحبا، و Ինչպե՞ս եք معناها كيفك؟"],
  ],
  learners: [
    ["rita", "انگریزی میں کہیں: How are you today? پھر جواب دیں I'm fine, thank you."],
    ["rita", "תגיד Good morning, ואז How are you? לחבר שלך."],
    [
      "rita",
      "Say Guten Morgen in the morning. Example: Guten Morgen, Frau Weber! Wie geht es Ihnen?",
    ],
    ["rita", "Your friend said مرحبا 3 times, and it means hello."],
  ],
};

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {LessonNotes} from './src/components/rita-study/LessonNotes';
import {ReplyReveal} from './src/components/rita/ChatReveal';
import {UzyraMark} from './src/components/brand/UzyraMark';
const CASES=${JSON.stringify(CASES)};
const q=new URLSearchParams(location.search);
i18n.use(initReactI18next).init({lng:'ar',fallbackLng:'en',resources:{ar:{translation:{}},en:{translation:{}}},interpolation:{escapeValue:false}});
document.documentElement.dir='rtl';
if(q.get('look'))document.documentElement.dataset.look=q.get('look');
const root=createRoot(document.getElementById('app'));
window.phrases=[];
if(q.has('say')){
  const text=CASES.picture[1][1].split('\\n')[0];
  window.say=(heard,live=true)=>flushSync(()=>root.render(<main className="edith-premium uz-rc uz-rc-page uz-rc-shell" dir="rtl" data-phase="chat"><div className="uz-rc-scroll"><div className="uz-rc-chat"><div className="uz-rc-rita uz-msg-in ft-reply"><span className="ft-reply-mark"><UzyraMark/></span><div className="ft-reply-body"><div data-reply-text="" data-chat-line="rita"><ReplyReveal text={text} onPhrase={t=>window.phrases.push(t)} live={live} speaking={live} heardWords={heard} soundOff={false}/></div></div></div></div></div></main>));
}else root.render(<div style={{height:'100dvh'}}><LessonNotes lessonId="l" preview lessonTitle="Hello" lines={CASES[q.get('case')].map(([role,text],i)=>({id:String(i),role,text}))} onLine={()=>{}} onPhrase={t=>window.phrases.push(t)}/></div>);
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
  external: ["/fonts/*", "/assets/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-boundaries",
      setup(b) {
        b.onResolve(
          { filter: /(^@tanstack\/react-start$|useEmithServerFn$|\.functions$)/ },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
          contents: path.endsWith("useEmithServerFn")
            ? "export const useEmithServerFn=f=>f;"
            : path === "@tanstack/react-start"
              ? "export const useServerFn=f=>f;export const createServerFn=()=>({});"
              : "module.exports=new Proxy({},{get:()=>()=>{throw new Error('Unexpected backend call')}});",
        }));
      },
    },
  ],
});
const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const tokens = new Set();
for (const folder of ["rita", "rita-study"])
  for (const name of await readdir(resolve(root, "src/components", folder))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, "src/components", folder, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
const css =
  compiler.build([...tokens]) +
  result.outputFiles.find((f) => f.path.endsWith(".css")).text +
  (process.env.LOOK_CSS ? await readFile(process.env.LOOK_CSS, "utf8") : "");

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  if (pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (/^\/(?:assets\/)?fonts\/[\w./-]+$/.test(pathname) && !pathname.includes("..")) {
    const path = pathname.startsWith("/assets/") ? `src${pathname}` : `public${pathname}`;
    try {
      res.setHeader("Content-Type", "font/woff2");
      return res.end(await readFile(resolve(root, path)));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body><div id="app"></div><script src="/client.js"></script></body></html>',
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

/** Every place on the page where two neighbouring pieces stand in the wrong order. */
function wrongOrder() {
  const wrong = [];
  const arabic = /[\u0590-\u06FF]/;
  for (const p of document.querySelectorAll("[data-reply-text] p, .uz-rc-you p")) {
    const words = [];
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      for (const match of node.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const phrase = node.parentElement.closest("button, bdi, .cx-example, strong");
        words.push({ text: match[0], box: range.getClientRects()[0], phrase });
      }
    const rtl = getComputedStyle(p).direction === "rtl";
    words.forEach((word, i) => {
      const next = words[i + 1];
      if (!next || !word.box || !next.box) return;
      if (Math.abs(word.box.bottom - next.box.bottom) > word.box.height * 0.6) {
        if (!/[\p{L}\p{N}]/u.test(next.text)) wrong.push(`${next.text} alone on a new line`);
        return;
      }
      const same = word.phrase && word.phrase === next.phrase;
      const left = same
        ? arabic.test(word.phrase.textContent)
        : rtl || (arabic.test(word.text) && arabic.test(next.text));
      const ok = left ? next.box.right <= word.box.left + 2 : next.box.left >= word.box.right - 2;
      if (!ok) wrong.push(`${word.text} → ${next.text}`);
    });
  }
  return wrong;
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const label = process.env.LABEL || "now";
const strict = label === "now";
const browser = await pw[engine].launch({ headless: true });
const widths = { phone: [390, 844], ipad: [820, 1000], computer: [1100, 820] };
const problems = [];
async function shoot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${label}-${name}.png`) });
  if (!process.env.PRINT_PREVIEW || engine !== "chromium") return;
  const jpg = await page.screenshot({ type: "jpeg", quality: 82 });
  console.log(`PREVIEW ${label}-${name}.jpg ${jpg.toString("base64")}`);
}
try {
  const looks = (process.env.LOOKS || "").split(",");
  for (const [device, [width, height]] of Object.entries(widths)) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: device === "computer" ? 1.5 : 2,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(`${device}: ${error.message}`));
    const open = async (query) => {
      await page.goto(`${origin}/?${query}`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350);
    };
    const check = async (name) => {
      const wrong = await page.evaluate(wrongOrder);
      const spill = await page.evaluate(() => {
        const box = document.querySelector(".uz-rc-scroll");
        return box.scrollWidth - box.clientWidth;
      });
      if (wrong.length) problems.push(`${device} ${name}: ${wrong.join(" | ")}`);
      if (spill > 0) problems.push(`${device} ${name}: ${spill}px sideways`);
    };
    for (const look of looks)
      for (const name of Object.keys(CASES)) {
        await open(`case=${name}&look=${look}`);
        await check(name + look);
        if (name === "picture" || device !== "ipad") await shoot(page, `${name}${look}-${device}`);
      }
    // While she says it: every word so far stands in its place, and none moves when the next comes.
    await open(`say=1&look=${looks.at(-1)}`);
    const all = PICTURE.split("\n")[0].split(/\s+/);
    let before = {};
    for (let heard = 1; heard <= all.length; heard += 1) {
      await page.evaluate((words) => window.say(words), all.slice(0, heard));
      await page.waitForTimeout(90);
      await check(`saying ${heard}`);
      if (heard === 9 || heard === all.length - 9) await shoot(page, `saying${heard}-${device}`);
      const places = await page.evaluate(() =>
        Object.fromEntries(
          [
            ...document.querySelectorAll(
              "[data-reply-text] p > span:not(.cx-example), [data-reply-text] .cx-sentence > span",
            ),
          ].map((el, i) => {
            // The side a word starts from (the space after it folds away at the end of a line).
            const side = getComputedStyle(el).direction === "rtl" ? "right" : "left";
            return [`${i}:${el.textContent}`, Math.round(el.getBoundingClientRect()[side])];
          }),
        ),
      );
      for (const [word, left] of Object.entries(before))
        if (word in places && Math.abs(places[word] - left) > 1)
          problems.push(`${device}: «${word}» moved while she was speaking`);
      before = places;
    }
    await page.evaluate((words) => window.say(words, false), all);
    await page.waitForTimeout(500);
    await check("said");
    if (strict && device === "phone") {
      await page.locator(".cx-sentence").nth(1).click();
      assert.deepEqual(await page.evaluate(() => window.phrases), ["How do you spell that?"]);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`${engine} ${label}: ${problems.length} problems`);
for (const problem of problems.slice(0, 40)) console.log(" -", problem);
if (strict) assert.equal(problems.length, 0);
