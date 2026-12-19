// The admin model comparison (/admin/emith-models, EmithModelCompare) on a plain page with fixture
// answers: no account, database or model is contacted. Checks, at phone, iPad and laptop sizes:
//  - the empty page lists the 15 ready questions, each with its own «جرّب» button;
//  - «جرّب كل الأسئلة» asks them one after the other and the totals show both models' cost and
//    the cheaper one's share of the current one's;
//  - each answer shows its tokens, cost and time beside the other model's; an answer that ran out
//    of room and a model that did not answer are marked;
//  - a question the server refuses shows its message;
//  - no sideways scroll and no page errors.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/emith-models");
await mkdir(out, { recursive: true });

// Fixture answers: shapes like the real ones, numbers in the range the code's prompts give.
const fixture = `
const SHEET = "الجملة بتحكي إنه بنهاية الأسبوع بروح مع أختي على الحديقة.\\n[[SHEET]]\\n| الكلمة | المعنى |\\n| Am Wochenende | بنهاية الأسبوع |\\n| gehe ich | بروح |\\n| mit meiner Schwester | مع أختي |\\n| in den Park | على الحديقة |\\n= بعد **mit** بنستعمل meiner مش meine.";
const JSONISH = JSON.stringify({ corrected: "Gestern bin ich mit meinem Freund ins Kino gegangen.", why: "بعد Gestern الفعل بيجي ثاني، وبعد mit بنقول meinem، و das Kino مش die Kino.", version: "Gestern war ich mit meinem Freund im Kino.", note: "جملة حلوة ومفهومة!" }, null, 2);
const LONG = Array.from({ length: 14 }, (_, i) => "فقرة " + (i + 1) + ": توماس عمره 52 سنة وبشتغل معلّم بمدرسة ابتدائية، وأمي اسمها آنا وهي دكتورة بالمستشفى.").join("\\n");
const ask = { page_translate_de: "Lektion 3: Meine Familie Das ist meine Familie. Mein Vater heißt Thomas…", coach_de: "Gestern ich bin mit mein Freund in die Kino gegangen." };
const numbers = { current: [1174, 300, 820, 210], cheaper: [1174, 0, 1010, 390] };
const price = { current: [0.33, 0.17, 0.71], cheaper: [0.17, 0.09, 0.36] };
export async function run(caseId) {
  await new Promise((done) => setTimeout(done, window.__delay ?? 60));
  if (caseId === window.__refuse) return { ok: false, message: "مفتاح إيمث مش موجود على السيرفر." };
  const answers = ["current", "cheaper"].map((slot, i) => {
    const [input, cached, output, reasoning] = numbers[slot];
    const p = price[slot];
    const failed = slot === "cheaper" && caseId === "mcq_en";
    const cut = slot === "cheaper" && caseId === "page_translate_en";
    return {
      slot,
      label: slot === "current" ? "GPT-OSS 120B (الحالي)" : "GPT-OSS 20B (الأرخص)",
      ok: !failed,
      text: failed ? "ما رد (HTTP 503)." : caseId.startsWith("coach") ? JSONISH : caseId.startsWith("page_translate") ? LONG : SHEET,
      input: failed ? 0 : input,
      cached: failed ? 0 : cached,
      output: failed ? 0 : output,
      reasoning: failed ? 0 : reasoning,
      costUsd: failed ? 0 : ((input - cached) * p[0] + cached * p[1] + output * p[2]) / 1e6,
      ms: 1800 + i * 900,
      finish: failed ? null : cut ? "length" : "stop",
    };
  });
  return { ok: true, result: { caseId, asked: ask[caseId] ?? "Am Wochenende gehe ich mit meiner Schwester in den Park.", answers, pricesReadOn: "2026-12-19" } };
}`;

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {EmithModelCompare} from './src/components/admin/EmithModelCompare';
import {run} from 'fixture:run';
createRoot(document.getElementById('app')).render(<EmithModelCompare run={run}/>);
`;
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        b.onResolve({ filter: /^fixture:run$/ }, () => ({ path: "run", namespace: "fixture" }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: fixture,
          loader: "js",
          resolveDir: root,
        }));
      },
    },
  ],
});
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
const text = await readFile(resolve(root, "src/components/admin/EmithModelCompare.tsx"), "utf8");
for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
const css = compiler.build([...tokens]) + `body{margin:0;background:#fff}`;

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  const refuse = url.searchParams.get("refuse") ?? "";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__refuse=${JSON.stringify(refuse)};</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const preview = async (page, name, opts = {}) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), ...opts });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60, ...opts });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "ipad", width: 768, height: 1024, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];

try {
  for (const size of SIZES) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: size.touch && size.width < 800,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const press = (locator) => (size.touch ? locator.tap() : locator.click());
    const noSideScroll = async (label) =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true,
        `${label}: no sideways scroll`,
      );

    // 1. Empty: the 15 questions, each with its button.
    await page.goto(`${origin}/?refuse=game_en`);
    await page.locator("li[data-case]").first().waitFor();
    assert.equal(await page.locator("li[data-case]").count(), 15, `${size.name}: 15 questions`);
    assert.equal(
      await page.locator("li[data-case] button").count(),
      15,
      `${size.name}: a button for each`,
    );
    await noSideScroll(`${size.name} empty`);
    await preview(page, `${size.name}-empty`);

    // 2. All of them, one after the other.
    await press(page.getByRole("button", { name: /جرّب كل الأسئلة/ }));
    await page.waitForFunction(
      () =>
        document.querySelector('section[aria-label="المجموع"]')?.textContent?.includes("14 من 15") &&
        !document.body.textContent.includes("بيسأل النموذجين"),
      null,
      { timeout: 15000 },
    );
    const totals = page.locator('section[aria-label="المجموع"]');
    assert.match(await totals.textContent(), /المجموع لـ 14 من 15 سؤال/, `${size.name}: totals`);
    assert.match(
      await totals.textContent(),
      /الأرخص كلّف \d+% من الحالي، على 13 سؤال جاوب عليه الاثنين/,
      `${size.name}: share over the questions both answered`,
    );
    assert.match(
      await page.locator('li[data-case="game_en"]').textContent(),
      /مفتاح إيمث مش موجود/,
      `${size.name}: a refused question says why`,
    );
    assert.match(
      await page.locator('li[data-case="page_translate_en"]').textContent(),
      /انقطع قبل ما يخلص/,
      `${size.name}: a cut answer is marked`,
    );
    assert.match(
      await page.locator('li[data-case="mcq_en"]').textContent(),
      /ما رد/,
      `${size.name}: a model that did not answer is marked`,
    );
    await noSideScroll(`${size.name} done`);
    await page.evaluate(() => scrollTo(0, 0));
    await preview(page, `${size.name}-totals`);
    await page.locator('li[data-case="coach_de"]').scrollIntoViewIfNeeded();
    await preview(page, `${size.name}-coach`, { fullPage: false });
    await page.locator('li[data-case="page_translate_en"]').scrollIntoViewIfNeeded();
    await preview(page, `${size.name}-cut`);
    await page.locator('li[data-case="mcq_en"]').scrollIntoViewIfNeeded();
    await preview(page, `${size.name}-failed`);

    // 3. One question again.
    const again = page.locator('li[data-case="book_gist_de"] button');
    assert.match(await again.textContent(), /جرّب مرة ثانية/, `${size.name}: try again`);
    await press(again);
    await page.locator('li[data-case="book_gist_de"]').getByText("السؤال:").waitFor();

    assert.deepEqual(errors, [], `${size.name}: no page errors`);
    await context.close();
    console.log(`ok ${size.name}`);
  }
} finally {
  await browser.close();
  server.close();
}
