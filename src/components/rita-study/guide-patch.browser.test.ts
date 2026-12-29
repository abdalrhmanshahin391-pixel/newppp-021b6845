// The next slide's translations put into the page the learner is reading, in a real browser: only
// the pieces whose words changed are touched, and a piece they selected keeps its words until it is
// let go. Needs Playwright with Chromium, like selection.browser.test.ts.
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { renderGuideHtml } from "../../lib/guides/guide-html.ts";
import { SAMPLE_GUIDES } from "../../lib/guides/guide-samples.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const before = SAMPLE_GUIDES[1].content;
const after = { ...before, intro: "एक", callout: "दो" };

const draw = (content: typeof before, waiting: boolean) =>
  renderGuideHtml(content, {
    anchors: true,
    screen: true,
    reader: {
      code: "hi",
      own: new Map(waiting ? [] : [["i", "whole"] as const, ["c", "whole"] as const]),
      late: new Set(waiting ? ["i", "c"] : []),
      waiting,
    },
  });

test("new words go into the page in place, and a selected piece waits", async (t) => {
  const name = process.env.PLAYWRIGHT_MODULE || "playwright";
  let browser;
  try {
    const { chromium } = await import(name);
    browser = await chromium.launch();
  } catch (error) {
    if (process.env.CI) throw error;
    t.skip(`Playwright is not available here: ${String(error).slice(0, 120)}`);
    return;
  }
  try {
    const bundle = await build({
      entryPoints: [`${ROOT}src/components/rita-study/guide-patch.ts`],
      bundle: true,
      format: "iife",
      globalName: "GuidePatch",
      write: false,
      logLevel: "silent",
    });
    const page = await browser.newPage();
    // In a frame without script, patched from outside it, as on the study page.
    await page.setContent('<iframe id="f" sandbox="allow-same-origin"></iframe>');
    await page.evaluate(
      (html: string) => {
        (document.getElementById("f") as HTMLIFrameElement).srcdoc = html;
      },
      draw(before, true),
    );
    await page.waitForFunction(() =>
      Boolean(
        (document.getElementById("f") as HTMLIFrameElement).contentDocument?.querySelector(
          "[data-seg]",
        ),
      ),
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(
      (html: string) => {
        const { patchGuide } = (window as never as { GuidePatch: typeof import("./guide-patch") })
          .GuidePatch;
        const doc = (document.getElementById("f") as HTMLIFrameElement).contentDocument!;
        const piece = (seg: string) => doc.querySelector<HTMLElement>(`[data-seg="${seg}"]`)!;
        const cell = piece("s1.r1.c1").firstChild;
        const callout = piece("c").textContent;
        const range = doc.createRange();
        range.selectNodeContents(piece("c"));
        const first = patchGuide(doc, html, range);
        const held = piece("c").textContent === callout && range.toString() === callout;
        const intro = piece("i").textContent;
        const second = patchGuide(doc, html, null);
        return {
          first,
          held,
          intro,
          introLang: piece("i").lang,
          introWaits: piece("i").hasAttribute("data-wait"),
          second,
          callout: piece("c").textContent,
          third: patchGuide(doc, html, null),
          sameCell: piece("s1.r1.c1").firstChild === cell,
          other: patchGuide(doc, "<p>another page</p>", null),
        };
      },
      draw(after, false),
    );
    assert.deepEqual(result, {
      first: "held",
      held: true,
      intro: "एक",
      introLang: "hi",
      introWaits: false,
      second: "changed",
      callout: "दो",
      third: "same",
      sameCell: true,
      other: "other",
    });
  } finally {
    await browser.close();
  }
});
