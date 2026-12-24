// The free conversation's writing in real browsers (ChatReveal.tsx, chat-reveal.css): Uzywa's
// answer waits for her voice, shows each word whole as she says it with a short fade, never runs
// past her voice, and writes out the last words when she finishes; a long
// answer and reduced motion show at once, the learner's bubble grows in place, Arabic words keep
// their joined shapes while they are written, and nothing spills sideways on a phone, a tablet or
// a computer. Chromium and WebKit (the engine of Safari on iPhone and iPad). Needs Playwright
// (CI installs it; locally set PLAYWRIGHT_MODULE to an installed copy).
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

type Page = {
  setContent: (html: string) => Promise<void>;
  addScriptTag: (options: { content: string }) => Promise<void>;
  addStyleTag: (options: { content: string }) => Promise<void>;
  evaluate: <T>(fn: (arg: never) => T, arg?: unknown) => Promise<T>;
  waitForFunction: (
    fn: (arg: never) => boolean,
    arg?: unknown,
    options?: { timeout?: number },
  ) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  setViewportSize: (size: { width: number; height: number }) => Promise<void>;
  emulateMedia: (options: { reducedMotion: "reduce" | "no-preference" }) => Promise<void>;
};
type Browser = { newPage: () => Promise<Page>; close: () => Promise<void> };
type BrowserType = { name: () => string; launch: () => Promise<Browser> };

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

const SHORT = "تصارع الأفكار، زي لما يكون مخك ما بسكت، وكل فكرة بدها تطلع أول وحدة.";
const LONG = Array.from({ length: 6 }, () => SHORT).join(" ");

const HARNESS = `
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { ReplyReveal, useLearnerReveal } from "./ChatReveal";
import { ChatText } from "./ChatText";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

// The site in Arabic: ChatText's own words follow the site's language.
i18n.use(initReactI18next).init({ lng: "ar", fallbackLng: "en", resources: { ar: { translation: {} }, en: { translation: {} } } });

function Learner({ text, live }) {
  const reveal = useLearnerReveal(text, live);
  return <div className="uz-rc-you" id="you"><ChatText text={text} reveal={reveal} /></div>;
}

let root = null;
let state = {};
function draw() {
  root.render(
    <div dir="rtl" style={{ fontSize: 17, lineHeight: 1.6, padding: 16 }}>
      <div id="reply" style={{ maxWidth: 680 }}>
        {state.reply && <ReplyReveal key={state.reply.key} {...state.reply} />}
      </div>
      <div id="plain" style={{ maxWidth: 680, position: "absolute", visibility: "hidden", insetInline: 16 }}>
        {state.plain && <ChatText text={state.plain} />}
      </div>
      {state.you && <Learner key="you" {...state.you} />}
    </div>,
  );
}
window.harness = {
  start() { root = createRoot(document.getElementById("root")); },
  // On the page before set() returns: a slow browser may put React's own drawing off for long.
  set(next) { state = { ...state, ...next }; flushSync(draw); },
};
`;

async function bundle(): Promise<{ js: string; css: string }> {
  const result = await build({
    stdin: {
      contents: HARNESS,
      loader: "tsx",
      resolveDir: `${ROOT}src/components/rita`,
      sourcefile: "harness.tsx",
    },
    bundle: true,
    format: "iife",
    jsx: "automatic",
    alias: { "@": `${ROOT}src` },
    define: { "process.env.NODE_ENV": '"production"' },
    outdir: `${ROOT}.reveal-test-out`,
    write: false,
    logLevel: "silent",
  });
  const js = result.outputFiles.find((file) => file.path.endsWith(".js"))?.text ?? "";
  const css = result.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
  return { js, css };
}

async function browserTypes(): Promise<BrowserType[]> {
  const name = process.env.PLAYWRIGHT_MODULE || "playwright";
  const pw = (await import(name)) as { chromium: BrowserType; webkit: BrowserType };
  return [pw.chromium, pw.webkit];
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const shown = (page: Page, selector: string) =>
  page.evaluate(
    (sel: never) =>
      (document.querySelector(sel as string)?.textContent ?? "").replace(/\s+/g, " ").trim(),
    selector,
  );

/** The page's text after `ms` on the page's own clock, the one the words are written by. */
const shownAfter = (page: Page, selector: string, ms: number) =>
  page.evaluate(
    (arg: never) => {
      const [sel, wait] = arg as [string, number];
      return new Promise<string>((done) =>
        setTimeout(
          () => done((document.querySelector(sel)?.textContent ?? "").replace(/\s+/g, " ").trim()),
          wait,
        ),
      );
    },
    [selector, ms],
  );

async function openPage(browser: Browser, code: { js: string; css: string }) {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html lang="ar"><body><div id="root"></div></body></html>');
  await page.addStyleTag({ content: code.css });
  await page.addScriptTag({ content: code.js });
  await page.evaluate(() =>
    (window as unknown as { harness: { start: () => void } }).harness.start(),
  );
  return page;
}

function set(page: Page, next: Record<string, unknown>) {
  return page.evaluate(
    (arg: never) =>
      (window as unknown as { harness: { set: (n: unknown) => void } }).harness.set(arg),
    next,
  );
}

test("the free conversation writes in step with the voice, in Chromium and WebKit", async (t) => {
  let types: BrowserType[];
  try {
    types = await browserTypes();
  } catch (error) {
    if (process.env.CI) throw error;
    t.skip(`Playwright is not available here: ${String(error).slice(0, 120)}`);
    return;
  }
  const code = await bundle();
  assert.ok(code.js.length > 0 && code.css.includes("cx-rv"), "the harness and its styles bundle");

  for (const type of types) {
    let browser: Browser;
    try {
      browser = await type.launch();
    } catch (error) {
      if (process.env.CI) throw error;
      t.diagnostic(`${type.name()} is not installed here: ${String(error).slice(0, 80)}`);
      continue;
    }
    try {
      const page = await openPage(browser, code);
      const all = words(SHORT);
      const base = { text: SHORT, live: true, speaking: false, heardWords: null, soundOff: false };

      // Before her voice: only the soft dot, none of her words.
      await set(page, { reply: { ...base, key: "a" } });
      await page.waitForTimeout(400);
      assert.equal(await shown(page, "#reply"), "", `${type.name()}: nothing before the voice`);
      assert.equal(
        await page.evaluate(() => Boolean(document.querySelector("#reply .cx-rv-wait"))),
        true,
      );

      // She has said three words: exactly those are written, not one more.
      await set(page, {
        reply: { ...base, key: "a", speaking: true, heardWords: all.slice(0, 3) },
      });
      assert.equal(
        await shownAfter(page, "#reply", 500),
        all.slice(0, 3).join(" "),
        `${type.name()}: follows the voice`,
      );

      // The whole sentence said: the whole sentence written, still word by word (faded spans).
      await set(page, { reply: { ...base, key: "a", speaking: true, heardWords: all } });
      // The newest word fades in whole (no mask, no half-drawn letters), and the browser really
      // runs the fade: caught part way, it is lighter than full.
      await page.waitForFunction(
        () =>
          Array.from(document.querySelectorAll<HTMLElement>("#reply .cx-rv-in")).some((el) => {
            const style = getComputedStyle(el) as CSSStyleDeclaration & {
              webkitMaskImage?: string;
            };
            const masked = /gradient|url/.test(style.maskImage || style.webkitMaskImage || "");
            return style.animationName === "cx-rv-in" && Number(style.opacity) < 1 && !masked;
          }),
        undefined,
        { timeout: 2000 },
      );
      await page.waitForFunction(
        (expected: never) =>
          (document.querySelector("#reply")?.textContent ?? "").replace(/\s+/g, " ").trim() ===
          expected,
        SHORT,
        { timeout: 3000 },
      );
      assert.ok(
        await page.evaluate(() => document.querySelectorAll("#reply .cx-rv-in").length > 3),
        `${type.name()}: new words fade in`,
      );

      // Arabic keeps its joined shapes while written: the same lines and width as the plain line.
      await set(page, { plain: SHORT });
      const sizes = await page.evaluate(() => {
        // The width the letters take, text node by text node (a word cut into wrong shapes
        // is wider or narrower than the same word joined).
        const measure = (sel: string) => {
          const p = document.querySelector(`${sel} p`);
          if (!p) return null;
          let width = 0;
          const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of Array.from(range.getClientRects())) width += rect.width;
          }
          return { height: p.getBoundingClientRect().height, width };
        };
        return { written: measure("#reply"), plain: measure("#plain") };
      });
      assert.ok(sizes.written && sizes.plain, `${type.name()}: both lines measured`);
      assert.ok(
        Math.abs(sizes.written!.height - sizes.plain!.height) < 1,
        `${type.name()}: same line count ${JSON.stringify(sizes)}`,
      );
      assert.ok(
        Math.abs(sizes.written!.width - sizes.plain!.width) < 2,
        `${type.name()}: same shaped width ${JSON.stringify(sizes)}`,
      );

      // The answer ends: the plain line takes over, with every word, no animation left behind.
      await set(page, {
        reply: { ...base, key: "a", live: false, speaking: false, heardWords: all },
      });
      await page.waitForFunction(
        () => document.querySelectorAll("#reply .cx-rv-in").length === 0,
        undefined,
        {
          timeout: 3000,
        },
      );
      assert.equal(await shown(page, "#reply"), SHORT);

      // She finishes before the last words were reported: they still come in, quickly.
      await set(page, {
        reply: { ...base, key: "g", speaking: true, heardWords: all.slice(0, 3) },
      });
      await page.waitForFunction(
        (expected: never) =>
          (document.querySelector("#reply")?.textContent ?? "").replace(/\s+/g, " ").trim() ===
          expected,
        all.slice(0, 3).join(" "),
        { timeout: 2000 },
      );
      await set(page, {
        reply: { ...base, key: "g", live: false, speaking: false, heardWords: all.slice(0, 3) },
      });
      await page.waitForFunction(
        (expected: never) =>
          (document.querySelector("#reply")?.textContent ?? "").replace(/\s+/g, " ").trim() ===
          expected,
        SHORT,
        { timeout: 2000 },
      );

      // Her voice plays but no word was reported: it is written at about her pace, not at once.
      await set(page, { reply: { ...base, key: "b", speaking: true } });
      // Counted from her first word, which a slow machine draws later.
      await page.waitForFunction(
        () => (document.querySelector("#reply")?.textContent ?? "").trim() !== "",
        undefined,
        { timeout: 3000 },
      );
      const paced = words(await shownAfter(page, "#reply", 700)).length;
      assert.ok(paced >= 1 && paced < all.length, `${type.name()}: paced ${paced}/${all.length}`);

      // A long explanation is written out at once, without waiting for the voice.
      await set(page, { reply: { ...base, key: "c", text: LONG } });
      await page.waitForFunction(
        (expected: never) =>
          (document.querySelector("#reply")?.textContent ?? "").replace(/\s+/g, " ").trim() ===
          expected,
        LONG,
        { timeout: 2000 },
      );

      // Sound blocked on the page: shown whole.
      await set(page, { reply: { ...base, key: "d", soundOff: true } });
      await page.waitForFunction(
        (expected: never) =>
          (document.querySelector("#reply")?.textContent ?? "").replace(/\s+/g, " ").trim() ===
          expected,
        SHORT,
        { timeout: 2000 },
      );

      // A stopped answer: the plain line with its stop mark, as soon as React has drawn it.
      await set(page, {
        reply: { ...base, key: "e", live: false, interruptedAt: 20, heardWords: all.slice(0, 3) },
      });
      await page.waitForFunction(
        () => (document.querySelector("#reply")?.textContent ?? "").includes("توقفت هنا"),
        undefined,
        { timeout: 2000 },
      );

      // The learner's words grow in their own bubble: the same element, new words added.
      await set(page, { you: { text: "موضوع تصارع الأفكار هذا كيف", live: true } });
      await page.waitForFunction(
        () => (document.querySelector("#you")?.textContent ?? "").trim().endsWith("كيف"),
        undefined,
        { timeout: 2000 },
      );
      await page.evaluate(() => {
        (window as unknown as { firstWord: Element | null }).firstWord =
          document.querySelector("#you p > span");
      });
      await set(page, { you: { text: "موضوع تصارع الأفكار هذا كيف أحله", live: true } });
      await page.waitForFunction(
        () => (document.querySelector("#you")?.textContent ?? "").trim().endsWith("أحله"),
        undefined,
        { timeout: 2000 },
      );
      assert.equal(
        await page.evaluate(
          () =>
            document.querySelector("#you p > span") ===
            (window as unknown as { firstWord: Element | null }).firstWord,
        ),
        true,
        `${type.name()}: words already there stay (they do not fade in again)`,
      );
      await set(page, { you: { text: "موضوع تصارع الأفكار هذا كيف أحله", live: false } });
      await page.waitForTimeout(900);
      assert.equal(
        await page.evaluate(() => {
          const box = document.querySelector("#you");
          return Boolean(box) && box === document.querySelector(".uz-rc-you");
        }),
        true,
        `${type.name()}: one bubble`,
      );
      assert.equal(await shown(page, "#you"), "موضوع تصارع الأفكار هذا كيف أحله");

      // Phone, tablet and computer widths: nothing spills sideways while words are written.
      for (const width of [390, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await set(page, { reply: { ...base, key: `w${width}`, text: LONG, speaking: true } });
        await page.waitForTimeout(300);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        assert.ok(overflow <= 0, `${type.name()} at ${width}px: ${overflow}px sideways`);
      }

      // Reduced motion: her words are there at once, with no fading.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await set(page, { reply: { ...base, key: "f" } });
      await page.waitForFunction(
        (expected: never) =>
          (document.querySelector("#reply")?.textContent ?? "").replace(/\s+/g, " ").trim() ===
          expected,
        SHORT,
        { timeout: 2000 },
      );
    } finally {
      await browser.close();
    }
  }
});
