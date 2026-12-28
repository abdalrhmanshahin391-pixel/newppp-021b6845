// The study page's selection in a real browser: the guide (same template as the PDF) in a frame
// with no script, text selected inside it, read from outside by selection.ts, then checked by the
// server's own rules (study-resolve.ts). Needs Playwright with Chromium (CI installs it; locally
// set PLAYWRIGHT_MODULE to an installed copy if `playwright` is not in node_modules).
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { renderGuideHtml } from "../../lib/guides/guide-html.ts";
import { SAMPLE_GUIDES } from "../../lib/guides/guide-samples.ts";
import { resolveSelection } from "../../lib/study/study-resolve.ts";

type Browser = { newPage: () => Promise<Page>; close: () => Promise<void> };
type Page = {
  setContent: (html: string) => Promise<void>;
  addScriptTag: (options: { content: string }) => Promise<void>;
  evaluate: <T>(fn: (arg: never) => T, arg?: unknown) => Promise<T>;
  waitForFunction: (fn: () => boolean) => Promise<unknown>;
};

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const content = SAMPLE_GUIDES[1].content; // third person -s / -es

async function launch(): Promise<Browser> {
  const name = process.env.PLAYWRIGHT_MODULE || "playwright";
  const { chromium } = (await import(name)) as {
    chromium: { launch: () => Promise<Browser> };
  };
  return chromium.launch();
}

async function bundleSelection(): Promise<string> {
  const result = await build({
    entryPoints: [`${ROOT}src/components/rita-study/selection.ts`],
    bundle: true,
    format: "iife",
    globalName: "StudySelection",
    alias: { "@": `${ROOT}src` },
    write: false,
    logLevel: "silent",
  });
  return result.outputFiles[0].text;
}

/** Selects inside the frame (a whole piece, or from one piece's offset to another's) and reads it. */
type Pick = { from: string; to?: string; start?: number; end?: number };

test("the guide's selection maps to named pieces the server accepts", async (t) => {
  let browser: Browser;
  try {
    browser = await launch();
  } catch (error) {
    if (process.env.CI) throw error;
    t.skip(`Playwright is not available here: ${String(error).slice(0, 120)}`);
    return;
  }
  try {
    const page = await browser.newPage();
    const guide = renderGuideHtml(content, { anchors: true, screen: true, draft: false });
    await page.setContent(
      `<!doctype html><body style="margin:0"><iframe id="f" sandbox="allow-same-origin" style="width:900px;height:900px;border:0"></iframe></body>`,
    );
    await page.evaluate((html: string) => {
      (document.getElementById("f") as HTMLIFrameElement).srcdoc = html;
    }, guide as never);
    await page.waitForFunction(() =>
      Boolean(
        (document.getElementById("f") as HTMLIFrameElement).contentDocument?.querySelector(
          "[data-seg]",
        ),
      ),
    );
    await page.addScriptTag({ content: await bundleSelection() });

    const read = (pick: Pick) =>
      page.evaluate((p: Pick) => {
        const doc = (document.getElementById("f") as HTMLIFrameElement).contentDocument as Document;
        const textNodes = (selector: string) => {
          const walker = doc.createTreeWalker(doc.querySelector(selector) as Node, 4);
          const nodes: Text[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode())
            nodes.push(node as Text);
          return nodes;
        };
        const range = doc.createRange();
        const first = textNodes(p.from);
        const last = textNodes(p.to ?? p.from);
        range.setStart(first[0], Math.min(p.start ?? 0, first[0].length));
        // Inside one piece with an end offset, stay in the first text node; else end at the last.
        const end = !p.to && p.end !== undefined ? first[0] : last[last.length - 1];
        range.setEnd(end, p.end === undefined ? end.length : Math.min(p.end, end.length));
        const selection = doc.getSelection() as Selection;
        selection.removeAllRanges();
        selection.addRange(range);
        const api = (
          window as unknown as { StudySelection: Record<string, (...a: unknown[]) => unknown> }
        ).StudySelection;
        const result = api.readSelection(doc) as {
          segIds: string[];
          parts: string[];
          exact: string;
          range: Range;
        } | null;
        api.markSelection(doc.defaultView, result?.range ?? null);
        const highlights = (
          doc.defaultView as unknown as { CSS: { highlights?: Map<string, unknown> } }
        ).CSS.highlights;
        return result
          ? {
              segIds: result.segIds,
              parts: result.parts,
              exact: result.exact,
              marked: Boolean(highlights?.has("st-sel")),
            }
          : null;
      }, pick as never);

    const cases: { name: string; pick: Pick; segIds: string[]; kind: string }[] = [
      {
        name: "one word in a cell",
        pick: { from: "[data-seg='s1.r2.c3']", end: 4 },
        segIds: ["s1.r2.c3"],
        kind: "word",
      },
      {
        name: "two cells side by side",
        pick: { from: "[data-seg='s1.r1.c1']", to: "[data-seg='s1.r1.c2']" },
        segIds: ["s1.r1.c1", "s1.r1.c2"],
        kind: "table_cells",
      },
      {
        name: "a cut word across two cells",
        pick: { from: "[data-seg='s1.r1.c1']", start: 7, to: "[data-seg='s1.r1.c2']" },
        segIds: ["s1.r1.c1", "s1.r1.c2"],
        kind: "table_cells",
      },
      {
        name: "the Arabic note",
        pick: { from: "[data-seg='a']", end: 12 },
        segIds: ["a"],
        kind: "arabic_only",
      },
      {
        name: "three blocks",
        pick: { from: "[data-seg='s2.i1.x']", to: "[data-seg='c']" },
        segIds: ["s2.i1.x", "s2.i2.x", "c"],
        kind: "multi_block",
      },
    ];
    for (const item of cases) {
      const result = await read(item.pick);
      assert.ok(result, item.name);
      assert.deepEqual(result.segIds, item.segIds, item.name);
      assert.ok(result.marked, `${item.name}: stays marked after the browser's selection goes`);
      const server = resolveSelection(content, result, "explain");
      assert.ok(
        server.ok,
        `${item.name}: refused (${server.ok ? "" : server.code}) for «${result.exact}»`,
      );
      assert.equal(server.kind, item.kind, item.name);
    }
    // Text that belongs to no piece (the brand in the header) is not a selection of the lesson.
    const brand = await read({ from: ".brand" });
    assert.ok(!brand || brand.segIds.length === 0);
  } finally {
    await browser.close();
  }
});

test("Japanese: a kanji and its ending are one word under the pen, and 。 ends the sentence", async (t) => {
  let browser: Browser;
  try {
    browser = await launch();
  } catch (error) {
    if (process.env.CI) throw error;
    t.skip(`Playwright is not available here: ${String(error).slice(0, 120)}`);
    return;
  }
  try {
    const page = await browser.newPage();
    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>rt::after{content:attr(data-rt)}</style><body style="margin:20px;font-size:30px;line-height:2"><p class="sheet" id="line" data-seg="x"><span lang="ja"><ruby>学校<rt data-rt="がっこう"></rt></ruby>\u200bへ\u200b\u200b<ruby>行<rt data-rt="い"></rt></ruby>きます。<ruby>本<rt data-rt="ほん"></rt></ruby>\u200bを\u200b\u200b<ruby>読<rt data-rt="よ"></rt></ruby>みます。</span></p></body>`,
    );
    const { outputFiles } = await build({
      entryPoints: [`${ROOT}src/components/rita-study/tech-select.ts`],
      bundle: true,
      format: "iife",
      globalName: "TechSelect",
      alias: { "@": `${ROOT}src` },
      write: false,
      logLevel: "silent",
    });
    await page.addScriptTag({ content: outputFiles[0].text });
    await page.evaluate(() => {
      const { TechSelect } = window as unknown as {
        TechSelect: { attachTechSelect: (options: object) => () => void };
      };
      TechSelect.attachTechSelect({
        doc: document,
        layer: document.getElementById("line"),
        toSheet: (x: number, y: number) => ({ x, y }),
        onChange: () => {},
      });
    });
    /** Presses beside the middle of one letter and lets go beside the middle of another. */
    const drag = (from: string, to: string, taps = 0) =>
      page.evaluate(
        (p: { from: string; to: string; taps: number }) => {
          const line = document.getElementById("line") as HTMLElement;
          const middle = (letter: string) => {
            const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const at = (node as Text).data.indexOf(letter);
              if (at < 0) continue;
              const range = document.createRange();
              range.setStart(node, at);
              range.setEnd(node, at + 1);
              const box = range.getBoundingClientRect();
              return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
            }
            throw new Error(letter);
          };
          const send = (type: string, x: number, y: number) =>
            line.dispatchEvent(
              new PointerEvent(type, {
                pointerId: 7,
                pointerType: "pen",
                clientX: x,
                clientY: y,
                bubbles: true,
              }),
            );
          const a = middle(p.from);
          const b = middle(p.to);
          for (let i = 0; i < p.taps; i++) {
            send("pointerdown", a.x, a.y);
            send("pointerup", a.x, a.y);
          }
          if (!p.taps) {
            send("pointerdown", a.x - 4, a.y);
            send("pointermove", b.x + 4, b.y);
            send("pointerup", b.x + 4, b.y);
          }
          return {
            text: String(document.getSelection()).replaceAll("\u200b", ""),
            boxes: document.querySelectorAll("#st-fx .b").length,
          };
        },
        { from, to, taps } as never,
      );
    assert.deepEqual(await drag("学", "校"), { text: "学校", boxes: 1 });
    assert.deepEqual(await drag("行", "行"), { text: "行きます", boxes: 1 });
    assert.deepEqual(await drag("き", "行"), { text: "行きます", boxes: 1 }, "from its ending");
    assert.deepEqual(await drag("校", "へ"), { text: "学校へ", boxes: 2 });
    assert.equal((await drag("行", "行", 2)).text, "学校へ行きます。");
    assert.equal((await drag("読", "読", 2)).text, "本を読みます。");
  } finally {
    await browser.close();
  }
});
