// Uzywa's own books, opened for real: the whole site runs (Vite's server) with a made-up database
// (own-books-stand-in.mjs), and the reader opens the true PDFs through the site's own server route.
// Nothing reaches the real project. Checks, at iPad, phone and laptop size:
//  - a subscriber opens a book that is not locked, and its first page is really drawn;
//  - whoever bought the locked book opens it without a subscription;
//  - a subscriber who did not buy it gets «Buy the book» with its price, and no reader;
//  - without a subscription or a purchase, the book stays behind the subscribers' note;
//  - a French, a Spanish, an Armenian, a Japanese and a Korean story book of the library open at a chapter, and a
//    passage that crosses a line (with its accents, ’ and unbreakable spaces, or — and ¿, or other letters)
//    can be selected for Emith;
//  - the server refuses the file to a signed-out visitor and to a subscriber who did not buy it,
//    gives the true file to its buyer, and the old public address has no PDF.
// Run: PLAYWRIGHT_MODULE=… [BROWSER=webkit] node scripts/check-own-books.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { answer, BOOKS, HOST, tokenOf, USERS, userRow } from "./own-books-stand-in.mjs";

const root = process.cwd();
const out = resolve(root, "output/own-books");
await mkdir(out, { recursive: true });
const PORT = Number(process.env.PORT || 4391);
const origin = `http://127.0.0.1:${PORT}`;

const site = spawn(
  process.execPath,
  [
    "--import",
    pathToFileURL(resolve(root, "scripts/own-books-stand-in.mjs")).href,
    resolve(root, "node_modules/vite/bin/vite.js"),
    "dev",
    "--host",
    "127.0.0.1",
    "--port",
    String(PORT),
    "--strictPort",
  ],
  {
    cwd: root,
    env: { ...process.env, OWN_BOOKS_STAND_IN: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let log = "";
for (const stream of [site.stdout, site.stderr]) stream.on("data", (part) => (log += part));

const file = (id, headers = {}) => fetch(`${origin}/api/books/file?book=${id}`, { headers });
const as = (user) => ({ Authorization: `Bearer ${tokenOf(user)}` });

try {
  // The server is up once it answers (its first answer compiles the site).
  const until = Date.now() + 120_000;
  for (;;) {
    if (site.exitCode !== null) throw new Error("the site's server stopped");
    const up = await file(BOOKS.open).then(
      (r) => r.status === 401,
      () => false,
    );
    if (up) break;
    if (Date.now() > until) throw new Error("the site's server did not start");
    await new Promise((done) => setTimeout(done, 1000));
  }

  // ---- the file itself -------------------------------------------------------------------------
  const refused = await file(BOOKS.locked, as(USERS.subscriber));
  assert.equal(refused.status, 402, "a subscription does not open a locked book");
  assert.equal((await refused.json()).code, "book_not_bought");
  assert.equal((await file(BOOKS.open, as(USERS.buyer))).status, 402, "no plan, not bought");
  assert.equal((await file("33333333-3333-4333-8333-333333333333", as(USERS.buyer))).status, 404);
  const given = await file(BOOKS.locked, as(USERS.buyer));
  assert.equal(given.status, 200, "its buyer gets it");
  assert.equal(given.headers.get("content-type"), "application/pdf");
  assert.match(given.headers.get("cache-control") ?? "", /no-store/);
  assert.deepEqual(
    Buffer.from(await given.arrayBuffer()),
    await readFile(resolve(root, "src/server-files/own-books/de-woerter-alltag.pdf")),
    "the whole true file",
  );
  const old = await fetch(`${origin}/starter-books/de-woerter-alltag.pdf`);
  assert.notEqual(
    Buffer.from(await old.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
  console.log("The server gives a book only to who may open it.");

  // ---- the reader --------------------------------------------------------------------------------
  const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
  const engine = process.env.BROWSER || "chromium";
  const browser = await pw[engine].launch({ headless: true });
  const SCREENS = [
    ["ipad", { viewport: { width: 834, height: 1194 }, hasTouch: true, deviceScaleFactor: 2 }],
    ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 }],
    ["laptop", { viewport: { width: 1280, height: 800 } }],
  ];
  // A story book of each language: the page opened, a heading on it, and a passage of its text.
  const STORIES = [
    [
      "french",
      3,
      "Chapitre 1",
      "Aujourd\u2019hui, je fais une soupe",
      "mal au pied",
      "Aujourd’hui,jefaisunesoupe,ditMamie.Maisjen’aipasdelégumesetj’aimalaupied",
    ],
    [
      "spanish",
      4,
      "Capítulo 2",
      "—¿Necesitas ayuda?",
      "usted muy amable.",
      "—¿Necesitasayuda?—Sí,porfavor.Esustedmuyamable.",
    ],
    ["armenian", 4, "կատուն է", "Նա արդեն մեկ", "ձուկ է կերել։", "Նաարդենմեկկիլոգրամձուկէկերել։"],
    [
      "japanese",
      3,
      "空は まだ",
      "ここは 小さい",
      "木が あります。",
      "ここは小さい町のコンビニです。店の前に大きい木があります。",
    ],
    [
      "korean",
      3,
      "작은 가게",
      "오늘은 금요일이에요",
      "고파요.",
      "오늘은금요일이에요.수업이끝났어요.오마르는배가고파요.",
    ],
  ];
  const open = async (screen, user, book, at = "") => {
    const context = await browser.newContext(screen);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(
      (url) => url.hostname !== "127.0.0.1",
      async (route) => {
        const request = route.request();
        const address = request.url();
        if (!/^https?:/.test(address)) return route.continue();
        if (!HOST.test(new URL(address).hostname)) return route.abort();
        const cors = {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "*",
        };
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
        const headers = new Headers(await request.allHeaders());
        const { status, body } = answer(address, headers, request.postData() ?? "");
        return route.fulfill({ status, headers: cors, json: body ?? null });
      },
    );
    const token = tokenOf(user);
    await page.addInitScript(
      ({ session }) => {
        // supabase-js keeps the session under the first part of the project's host name.
        for (const ref of ["c--bd068ec8-7921-456a-a2a6-a0f40ea0be07-prod", "aeawoexywnyankbeqkmz"])
          localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session));
      },
      {
        session: {
          access_token: token,
          refresh_token: "stand-in",
          token_type: "bearer",
          expires_in: 86_400,
          expires_at: Math.floor(Date.now() / 1000) + 86_400,
          user: userRow(user),
        },
      },
    );
    const started = Date.now();
    await page.goto(`${origin}/books/${book}/read${at}`, { waitUntil: "domcontentloaded" });
    return { page, context, errors, started };
  };
  const shot = async (page, name) => {
    await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
    if (process.env.PRINT_PREVIEW) {
      const jpg = await page.screenshot({ type: "jpeg", quality: 60, scale: "css" });
      console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
    }
  };
  /** Waits until the opening screen has gone and the page on show has ink on it. */
  const drawn = (page) =>
    page.waitForFunction(
      () => {
        if (document.querySelector(".bov") || !document.querySelector(".bkr-stage")) return false;
        const seen = [...document.querySelectorAll(".bkr-stage canvas, .bkr-stage img")].filter(
          (el) => el.getBoundingClientRect().width > 150,
        );
        return seen.some((el) => {
          const small = document.createElement("canvas");
          small.width = small.height = 60;
          const pen = small.getContext("2d");
          try {
            pen.drawImage(el, 0, 0, 60, 60);
            const px = pen.getImageData(0, 0, 60, 60).data;
            let ink = 0;
            for (let i = 0; i < px.length; i += 4)
              if (px[i + 3] > 200 && px[i] + px[i + 1] + px[i + 2] < 600) ink += 1;
            return ink > 20;
          } catch {
            return false;
          }
        });
      },
      null,
      { timeout: 90_000 },
    );

  try {
    // One visit to each screen that is not counted: Vite's server prepares the packages as it meets
    // them and reloads the page meanwhile, which the published site never does.
    for (const [user, book, sign] of [
      [USERS.subscriber, BOOKS.open, ".bkr-stage canvas, .bkr-stage img"],
      [USERS.subscriber, BOOKS.locked, 'a[href*="/checkout"]'],
      [USERS.buyer, BOOKS.open, '[data-service-lock="page"]'],
    ]) {
      const { page, context } = await open(SCREENS[0][1], user, book);
      await page.locator(sign).first().waitFor({ timeout: 120_000 });
      await page.waitForTimeout(3000);
      await context.close();
    }

    for (const [name, screen] of SCREENS) {
      for (const [who, book, what] of [
        ["subscriber", "open", "a subscriber, not locked"],
        ["buyer", "locked", "its buyer, locked, no plan"],
      ]) {
        const { page, context, errors, started } = await open(screen, USERS[who], BOOKS[book]);
        try {
          await drawn(page);
        } catch (error) {
          console.log("Text:", (await page.locator("body").innerText()).slice(0, 600));
          console.log("Errors:", errors);
          await shot(page, `${name}-${who}-failed`);
          throw error;
        }
        console.log(`${engine} ${name}: ${what}: page drawn after ${Date.now() - started} ms`);
        await page.waitForTimeout(600);
        await shot(page, `${name}-${who}-reads`);
        assert.deepEqual(errors, [], `${name} ${who}: page errors`);
        await context.close();
      }
      for (const [lang, page, heading, from, to, whole] of STORIES) {
        const story = await open(screen, USERS.subscriber, BOOKS[lang], `?page=${page}`);
        await drawn(story.page);
        const text = story.page.locator(".bkr-text");
        await text.getByText(heading, { exact: false }).first().waitFor({ timeout: 30_000 });
        const picked = await story.page.evaluate(
          async ([from, to]) => {
            localStorage.removeItem("uzyra-book-tip");
            const layer = document.querySelector(".bkr-text");
            const walk = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
            const range = document.createRange();
            for (let node = walk.nextNode(); node; node = walk.nextNode()) {
              const start = node.data.indexOf(from);
              if (start >= 0) range.setStart(node, start);
              const end = node.data.indexOf(to);
              if (end >= 0) range.setEnd(node, end + to.length);
            }
            const selection = getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            await new Promise((done) => setTimeout(done, 800));
            // The reader puts its tip away once it has kept a selection it found on the page.
            return { said: String(selection), kept: localStorage.getItem("uzyra-book-tip") };
          },
          [from, to],
        );
        assert.equal(picked.said.replace(/\s+/g, ""), whole);
        assert.equal(picked.kept, "1", `${name}: the reader takes the ${lang} sentence`);
        await shot(story.page, `${name}-${lang}-reads`);
        assert.deepEqual(story.errors, [], `${name} ${lang}: page errors`);
        await story.context.close();
      }
      const shop = await open(screen, USERS.subscriber, BOOKS.locked);
      // In the learner's own language, Arabic unless they chose English.
      const buy = shop.page.getByRole("link", { name: /Buy the book|اشتري الكتاب/ });
      await buy.waitFor({ timeout: 60_000 });
      assert.match(await buy.innerText(), /\$9/);
      assert.match((await buy.getAttribute("href")) ?? "", /\/checkout\?.*book=woerter_alltag/);
      assert.equal(await shop.page.locator(".bkr-stage").count(), 0, "no reader before buying");
      await shot(shop.page, `${name}-buy-first`);
      await shop.context.close();
      const none = await open(screen, USERS.buyer, BOOKS.open);
      await none.page.locator('[data-service-lock="page"]').waitFor({ timeout: 60_000 });
      await none.context.close();
    }
    console.log(`Uzywa's own books open for the right readers (${engine}).`);
  } finally {
    await browser.close();
  }
} catch (error) {
  console.log("The site's server said:\n" + log.slice(-4000));
  throw error;
} finally {
  site.kill();
}
