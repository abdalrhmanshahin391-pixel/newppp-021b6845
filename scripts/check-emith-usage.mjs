// The admin page of Emith's real use (/admin/emith-usage, EmithUsage) on a plain page with fixture
// numbers: no account or database is contacted. Checks, at phone, iPad and laptop sizes:
//  - the totals (answers, real cost, what learners were charged, the average answer in requests);
//  - one row per tool with its tokens, cost and charge, by its Arabic name;
//  - the latest answers, a failed one marked as not charged;
//  - another time range asks again; saving the prices says when they apply;
//  - a database without the file says which file to run;
//  - no sideways scroll of the page (the wide table scrolls inside itself) and no page errors.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/emith-usage");
await mkdir(out, { recursive: true });

const fixture = `
const prices = { inputPerM: 0.33, cachedPerM: 0.17, outputPerM: 0.71, requestUsd: 0.001, pricesReadOn: "2026-12-19" };
const tool = (tool, delivered, input, output, reasoning, charged, failed = 0) => ({
  tool, calls: delivered + failed, delivered, failed, open: 0, learners: Math.max(1, Math.round(delivered / 3)),
  inputTokens: input, cachedTokens: 0, outputTokens: output, reasoningTokens: reasoning,
  costUsd: (input * 0.33 + output * 0.71) / 1e6, charged, unpaid: 0,
});
export async function read(days) {
  await new Promise((done) => setTimeout(done, 50));
  window.__reads = (window.__reads ?? []).concat(days);
  if (window.__missing) return { ok: false, message: "ملف قاعدة البيانات تبع الخصم بالتوكنز (20261219140000_emith_token_metering.sql) لسا ما انشغّل على Supabase." };
  return {
    ok: true,
    days,
    prices,
    tools: [
      tool("page_translate", 12 * days, 6240 * days, 5160 * days, 1452 * days, 5.72 * days, 1),
      tool("page_explain", 9 * days, 10566 * days, 5400 * days, 2100 * days, 7.32 * days),
      tool("coach", 30 * days, 12000 * days, 12900 * days, 10680 * days, 13.11 * days),
      tool("call_board", 40 * days, 0, 4400 * days, 0, 3.12 * days),
    ],
    recent: [
      { at: "2026-12-19T13:40:00Z", tool: "page_translate", status: "settled", admin: false, inputTokens: 520, outputTokens: 430, reasoningTokens: 121, costUsd: 0.00047693, charged: 0.477 },
      { at: "2026-12-19T13:39:00Z", tool: "coach", status: "refunded", admin: false, inputTokens: null, outputTokens: null, reasoningTokens: null, costUsd: null, charged: 0 },
      { at: "2026-12-19T13:38:00Z", tool: "call_board", status: "settled", admin: false, inputTokens: null, outputTokens: 104, reasoningTokens: null, costUsd: 0.00007384, charged: 0.074 },
      { at: "2026-12-19T13:37:00Z", tool: "page_translate", status: "settled", admin: true, inputTokens: 500, outputTokens: 351, reasoningTokens: 60, costUsd: 0.00041421, charged: 0 },
    ],
  };
}
export async function save(next) {
  window.__saved = next;
  return { ok: true };
}`;

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {EmithUsage} from './src/components/admin/EmithUsage';
import {read, save} from 'fixture:run';
createRoot(document.getElementById('app')).render(<EmithUsage read={read} save={save}/>);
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
const text = await readFile(resolve(root, "src/components/admin/EmithUsage.tsx"), "utf8");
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
  const missing = url.searchParams.has("missing");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__missing=${missing};</script><script src="/client.js"></script></body></html>`,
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

    await page.goto(origin);
    await page.getByText("حسب الأداة").waitFor();
    const body = () => page.locator("main").textContent();
    // A week by default: 7 × (12 + 9 + 30 + 40) answers.
    assert.match(await body(), /637/, `${size.name}: answers delivered in the week`);
    assert.match(await body(), /الطلب الواحد = \$0\.0010/, `${size.name}: what a request is worth`);
    for (const name of ["ترجم الصفحة", "فهّمني الصفحة", "تصحيح الجملة", "لوح بالمكالمة"])
      assert.match(
        await page.locator("table").textContent(),
        new RegExp(name),
        `${size.name}: ${name}`,
      );
    assert.match(await body(), /فشل، ما انخصم/, `${size.name}: a failed answer is not charged`);
    assert.match(await body(), /\(\+1 فشل\)/, `${size.name}: failed answers counted beside`);
    await noSideScroll(`${size.name} week`);
    await preview(page, `${size.name}-week`);
    await page.getByText("آخر الأجوبة").scrollIntoViewIfNeeded();
    await preview(page, `${size.name}-recent`);

    // Another range asks again.
    await press(page.getByRole("button", { name: "آخر 24 ساعة" }));
    await page.waitForFunction(() => (window.__reads ?? []).includes(1));
    await page.waitForFunction(() => document.querySelector("main")?.textContent?.includes("91"));

    // Prices.
    const output = page.getByLabel("طالع ($ لكل مليون)");
    await output.fill("0.8");
    await press(page.getByRole("button", { name: "احفظ الأسعار" }));
    await page.getByText("انحفظت. الأجوبة الجاية بتنحسب فيها.").waitFor();
    assert.equal(await page.evaluate(() => window.__saved.outputPerM), 0.8);
    await page.getByText("الأسعار", { exact: true }).scrollIntoViewIfNeeded();
    await noSideScroll(`${size.name} prices`);
    await preview(page, `${size.name}-prices`);

    // A database without the file.
    await page.goto(`${origin}/?missing`);
    await page.getByText(/20261219140000_emith_token_metering\.sql/).waitFor();
    await noSideScroll(`${size.name} missing`);

    assert.deepEqual(errors, [], `${size.name}: no page errors`);
    await context.close();
    console.log(`ok ${size.name}`);
  }
} finally {
  await browser.close();
  server.close();
}
