// The pricing page, offline: the real route and its cards, with sample plans shaped like the live
// ones (Free, Uzywa, Plus, Pro, Max, Books Reader, the three Uzywa Lite plans, the Emith
// top-up, extra call time), first "With voice", then "Without voice". The two add-on cards are also
// saved on their own. Then Emith's two films beside the title. Sign-in, the header and the server calls are fixtures; nothing reaches the network. Saves screenshots at 390, 768, 1194 and
// 1280 to output/pricing-preview and fails on page errors, sideways scrolling or remote requests.
// Run: PLAYWRIGHT_MODULE=… node scripts/check-pricing-look.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/pricing-preview");
await mkdir(out, { recursive: true });

const plan = (slug, name, tagline, cents, seconds, period, requests, extra = {}) => ({
  slug,
  name,
  tagline,
  price_cents: cents,
  yearly_cents: 0,
  once_cents: 0,
  billing_months: 1,
  billing_kind: "monthly",
  published: true,
  currency: "USD",
  free_talk_seconds: seconds,
  free_talk_period: period,
  max_emith_requests: requests,
  ...extra,
});
const PLANS = [
  // The free start (Dec 28 2026): everything open, 10 minutes and 15 requests, given once.
  plan("starter", "Free", "Your first steps with Uzywa", 0, 600, "lifetime", 15, {
    emith_period: "lifetime",
    services_open: true,
  }),
  plan(
    "uzyra",
    "Uzywa",
    "Talk with Uzywa every day, and every study tool.",
    2300,
    1800,
    "daily",
    500,
    {
      highlight: true,
    },
  ),
  plan("uzyra_plus", "Uzywa Plus", "More time with Uzywa every day.", 3000, 2400, "daily", 750),
  plan("uzyra_pro", "Uzywa Pro", "For learners who talk every day.", 4000, 3000, "daily", 1000),
  plan("uzyra_max", "Uzywa Max", "A full hour with Uzywa every day.", 5000, 3600, "daily", 1500),
  plan(
    "books_reader",
    "Books Reader",
    "For readers: Uzywa beside every page, 10,000 times a month.",
    1700,
    0,
    "daily",
    10000,
  ),
  // Uzywa Lite: lessons, books and Emith in writing, for 3 months, 7 months, a year.
  ...[
    ["study_3m", "Uzywa Lite, 3 months", 2500, 3],
    ["study_7m", "Uzywa Lite, 7 months", 4900, 7],
    ["study_12m", "Uzywa Lite, 1 year", 7900, 12],
  ].map(([slug, name, cents, months]) =>
    plan(slug, name, "Lessons, books and Emith in writing. No voice.", cents, 0, "daily", 300, {
      billing_months: months,
      feature_whiteboard: false,
    }),
  ),
];

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Route as Pricing} from './src/routes/pricing';
import {LanguageProvider} from './src/components/LanguageProvider';
const params=new URLSearchParams(location.search);
window.qaData={plans:${JSON.stringify(PLANS)},signedIn:params.get('user')==='1'};
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <LanguageProvider initialLang={params.get('lang')==='ar'?'ar':'en'}><QueryClientProvider client={client}><Outlet/></QueryClientProvider></LanguageProvider>});
const pricing=Pricing.update({id:'/pricing',path:'/pricing',getParentRoute:()=>rootRoute});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([pricing,stub('/'),stub('/register'),stub('/study'),stub('/checkout'),stub('/settings')])});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
`;

const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "/assets/*", "/media/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-pricing-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|[\\/]useAuth$|[\\/]useSiteSettings$|[\\/]ProHeader$|\.functions$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          if (path.endsWith("useAuth"))
            return {
              contents: `export function useAuth(){const q=window.qaData;return {user:q.signedIn?{id:'u1',email:'learner@example.com'}:null,profile:null,loading:false,isAdmin:false}}`,
            };
          if (path.endsWith("useSiteSettings"))
            return { contents: "export const useSiteSettings=()=>({credit_packs_enabled:false});" };
          if (path.endsWith("ProHeader"))
            // A stand-in for the site's white header pill (the real one is unchanged).
            return {
              loader: "tsx",
              resolveDir: root,
              contents: `import React from 'react';export function ProHeader(){return <header className="rh-bar sticky z-50"><div className="rh-bar-inner uz-header-shell"><strong style={{letterSpacing:'.32em',fontSize:15}}>UZYWA</strong><nav style={{display:'flex',gap:28}} className="qa-nav"><span>Start learning</span><span>Games</span><span>Library</span><span style={{textDecoration:'underline',textUnderlineOffset:8}}>Pricing</span><span>Resources</span></nav><span>EN</span></div></header>}`,
            };
          return {
            contents: `
const wait=()=>new Promise(r=>setTimeout(r,20));
export async function listPlans(){await wait();return structuredClone(window.qaData.plans)}
export async function myPlanUsage(){await wait();return window.qaData.signedIn?{plan:window.qaData.plans[0],is_admin:false}:null}
export async function listEmithPacks(){await wait();return [[250,200],[500,300],[1000,500],[2000,800]].map(([n,c])=>({slug:'emith_pack_'+n,name:'Emith top-up',requests:n,price_cents:c+50,fee_cents:50,currency:'USD',max_quantity:1}))}
export async function listCallTimePacks(){await wait();return [{slug:'call_hour',name:'Call time top-up',seconds:3600,price_cents:300,currency:'USD',max_quantity:20}]}
export async function myCallTimeTopUp(){await wait();return {canBuy:true,boughtSeconds:0}}
export async function updateSiteSettings(){return {}}
`,
          };
        });
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const candidates = new Set();
const files = [
  "src/routes/pricing.tsx",
  ...(await readdir(resolve(root, "src/components/pricing")))
    .filter((n) => n.endsWith(".tsx"))
    .map((n) => "src/components/pricing/" + n),
];
for (const file of files)
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css =
  compiler.build([...candidates]) +
  bundle.outputFiles.find((file) => file.path.endsWith(".css")).text +
  "@media (max-width:1023px){.qa-nav{display:none!important}}";

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(bundle.outputFiles.find((file) => file.path.endsWith(".js")).text);
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      res.setHeader("Content-Type", "font/woff2");
      return res.end(await readFile(resolve(root, "src/assets/fonts", name)));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/media/")) {
    const base = resolve(root, "public"),
      path = resolve(base, "." + url.pathname);
    if (!path.startsWith(base + sep)) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      const type = { ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png" };
      res.setHeader("Content-Type", type[extname(path)] ?? "application/octet-stream");
      return res.end(await readFile(path));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script src="/client.js"></script></body></html>',
  );
});
await new Promise((done) =>
  server.listen(process.argv.includes("--serve") ? 4180 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log("Offline pricing preview: " + origin + "/pricing");
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
try {
  for (const width of [390, 768, 1194, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [],
      remote = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await page.goto(origin + "/pricing");
    await page.getByRole("heading", { level: 1, name: "Plans and pricing" }).waitFor();
    await page.locator(".pr-plan").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    // "With voice" first: the five Uzywa plans and the table, nothing without voice.
    assert.equal(await page.locator(".pr-plan").count(), 5, "five plans with voice");
    assert.equal(await page.locator(".br").count(), 0, "no Books Reader with voice");
    assert.equal(await page.locator(".pr-compare").count(), 1, "the table with voice");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `${engine} ${width} sideways scroll`,
    );
    // The two add-ons with voice: the Emith top-up, then extra call time in the same card.
    assert.equal(await page.locator(".et").count(), 2, "Emith top-up and extra call time");
    // The Emith top-up: four packs, one picked at a time, each at its whole price (the service fee in it).
    const emithCard = page.locator(".et").nth(0);
    assert.deepEqual(
      (await emithCard.locator(".et-pack").allInnerTexts()).map((t) =>
        t.replace(/\s+/g, " ").trim(),
      ),
      [
        "250 requests $2.50",
        "500 requests Save $1.50 $3.50",
        "1,000 requests Save $4.50 $5.50",
        "2,000 requests Save $11.50 $8.50",
      ],
    );
    assert.equal((await emithCard.locator(".et-price b").textContent())?.trim(), "$2.50");
    await emithCard.getByRole("radio", { name: /^2,000 requests/ }).click();
    assert.equal((await emithCard.locator(".et-price b").textContent())?.trim(), "$8.50");
    await emithCard.getByRole("radio", { name: /^2,000 requests/ }).press("ArrowUp");
    assert.equal((await emithCard.locator(".et-price b").textContent())?.trim(), "$5.50");
    assert.equal(await emithCard.getByRole("radio", { checked: true }).count(), 1, "one pack");
    assert.equal(
      await emithCard.locator(".et-packs").evaluate((el) => getComputedStyle(el).borderTopWidth),
      "0px",
      "no box around the packs",
    );
    // Every row is easy to tap and nothing in it is cut or pushed out.
    for (const row of await emithCard.locator(".et-pack").all()) {
      const fit = await row.evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        cut: el.scrollWidth > el.clientWidth + 1,
        // The price's own words stay inside the row's padding, and nothing lies over the next part.
        crowded: (() => {
          const box = (part) => {
            const range = document.createRange();
            range.selectNodeContents(part);
            return range.getBoundingClientRect();
          };
          const parts = [...el.querySelectorAll(".et-pack-size, .et-pack-save, .et-pack-price")];
          const edge = el.getBoundingClientRect().right - 10;
          return parts.some(
            (part, i) => box(part).right > (parts[i + 1] ? box(parts[i + 1]).left - 4 : edge),
          );
        })(),
      }));
      assert.ok(
        fit.height >= 44 && !fit.cut && !fit.crowded,
        `${engine} ${width} pack row ${JSON.stringify(fit)}`,
      );
    }
    const timeCard = page.locator(".et").nth(1);
    assert.equal(
      (await timeCard.getByRole("heading", { level: 2 }).textContent())?.trim(),
      "Extra call time",
    );
    await timeCard.getByRole("button", { name: "One hour more" }).click();
    await timeCard.getByRole("button", { name: "One hour more" }).click();
    assert.equal((await timeCard.locator(".et-amount b").textContent())?.trim(), "3");
    assert.equal((await timeCard.locator(".et-price b").textContent())?.trim(), "$9");
    assert.equal(await timeCard.locator('.et-bars i[data-on="true"]').count(), 3);
    await page.waitForTimeout(1000);
    for (const [name, card] of [
      ["emith", page.locator(".et").nth(0)],
      ["time", timeCard],
    ]) {
      await card.scrollIntoViewIfNeeded();
      await card.screenshot({ path: resolve(out, `${engine}-${width}-${name}.png`) });
      if (process.env.PRINT_PREVIEW && engine === "chromium") {
        const jpg = await card.screenshot({ type: "jpeg", quality: 70 });
        console.log(`PREVIEW ${width}-${name} ${jpg.toString("base64")}`);
      }
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(150);
    assert.match(
      (await page.locator(".pr-faq").textContent()) ?? "",
      /250 for \$2\.50, 500 for \$3\.50, 1,000 for \$5\.50 or 2,000 for \$8\.50 \(a \$0\.50 service fee included\)/,
    );
    assert.doesNotMatch((await page.locator("body").textContent()) ?? "", /\$3 for every 250/);
    // The free card and its answer: what is given, that it is given once, and that all is open.
    const freeCard = (await page.locator(".pr-plan").first().innerText()).replace(/\s+/g, " ");
    assert.match(freeCard, /10 min/, "the free minutes");
    assert.match(freeCard, /15 Emith requests to try/, "the free requests");
    assert.match(freeCard, /Every lesson, book and game is open/);
    assert.match(freeCard, /given once and don't renew/);
    assert.doesNotMatch(freeCard, /open with a paid plan|requests a month/);
    assert.match(
      (await page.locator(".pr-faq").textContent()) ?? "",
      /A free account opens every lesson, book and game, with 10 min of calls and 15 Emith requests to try\. They are given once per account/,
    );
    assert.match((await page.locator(".pr-compare").textContent()) ?? "", /15 once/);
    // The page is dark and the plan text is light.
    const bg = await page.evaluate(
      () => getComputedStyle(document.querySelector(".pr-dark")).backgroundColor,
    );
    assert.equal(bg, "rgb(12, 12, 16)");
    // «Not every Emith answer takes a whole request», under the voice switch, before the plans.
    const cost = page.locator(".pr-ec");
    assert.equal(await cost.count(), 1, "the Emith request box");
    assert.equal(await cost.locator(".pr-ec-row").count(), 6, "six tools with voice");
    await cost.screenshot({ path: resolve(out, `${engine}-${width}-emith-cost.png`) });
    if (process.env.PRINT_PREVIEW && engine === "chromium" && (width === 390 || width === 1280)) {
      const jpg = await cost.screenshot({ type: "jpeg", quality: 70 });
      console.log(`PREVIEW ${width}-emith-cost ${jpg.toString("base64")}`);
    }
    await page.screenshot({ path: resolve(out, `${engine}-${width}-top.png`) });
    await page.screenshot({ path: resolve(out, `${engine}-${width}-full.png`), fullPage: true });
    // Small copies that can be printed into the job log (PRINT_PREVIEW=1), for readers who can't
    // download the artifact.
    if (process.env.PRINT_PREVIEW && engine === "chromium")
      for (const full of [false, true]) {
        const jpg = await page.screenshot({ type: "jpeg", quality: 62, fullPage: full });
        console.log(`PREVIEW ${width}-${full ? "full" : "top"} ${jpg.toString("base64")}`);
      }
    // "Without voice": Books Reader and the three Uzywa Lite plans, no table, no billing switch.
    await page.getByRole("radio", { name: "Without voice" }).click();
    await page.locator('[aria-labelledby="study-terms-title"] .pr-plan').first().waitFor();
    await page.waitForTimeout(400);
    assert.equal(
      await page.locator('[aria-labelledby="study-terms-title"] .pr-plan').count(),
      3,
      "three Uzywa Lite plans",
    );
    assert.equal(await page.locator(".pr-plan").count(), 3, "only Uzywa Lite in cards");
    assert.equal(await page.locator(".br").count(), 1, "Books Reader without voice");
    assert.equal(await page.locator(".pr-compare").count(), 0, "no table without voice");
    // Without voice the plans have no calls, so no extra call time there.
    assert.equal(await page.locator(".et").count(), 1, "only the Emith top-up without voice");
    assert.equal(await page.locator(".pr-ec .pr-ec-row").count(), 5, "no call board without voice");
    assert.equal(
      await page.getByRole("radiogroup", { name: "Billing" }).count(),
      0,
      "no billing switch without voice",
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `${engine} ${width} sideways scroll without voice`,
    );
    await page.screenshot({ path: resolve(out, `${engine}-${width}-novoice-top.png`) });
    await page.screenshot({
      path: resolve(out, `${engine}-${width}-novoice-full.png`),
      fullPage: true,
    });
    if (process.env.PRINT_PREVIEW && engine === "chromium")
      for (const full of [false, true]) {
        const jpg = await page.screenshot({ type: "jpeg", quality: 62, fullPage: full });
        console.log(`PREVIEW ${width}-novoice-${full ? "full" : "top"} ${jpg.toString("base64")}`);
      }
    assert.deepEqual(errors, [], `${engine} ${width} page errors`);
    assert.deepEqual(remote, [], `${engine} ${width} remote requests`);
    // Buying goes on with the pack that is picked (signed out: to sign up, then the checkout).
    await page
      .locator(".et")
      .nth(0)
      .getByRole("radio", { name: /^500 requests/ })
      .click();
    // The price is the whole one, and the line under it says what the service fee is.
    assert.equal(await page.locator(".et").nth(0).locator(".et-price b").innerText(), "$3.50");
    assert.equal(
      await page.locator(".et").nth(0).locator(".et-price span").innerText(),
      "$3 + $0.50 service fee. Paid once, never renews",
    );
    await page.locator(".et").nth(0).getByRole("button", { name: "Top up" }).click();
    await page.getByRole("heading", { name: "Preview /register" }).waitFor();
    assert.match(decodeURIComponent(page.url()), /\/checkout\?pack=emith_pack_500/);
    await page.close();
  }
  // The site is English only (Dec 2026): an old Arabic link still opens it in English, left to right.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    await page.goto(origin + "/pricing?lang=ar");
    const cost = page.locator(".pr-ec");
    await cost.waitFor();
    assert.equal(await cost.getAttribute("dir"), "ltr", "the box in English");
    assert.equal(await page.evaluate(() => document.documentElement.dir), "ltr");
    await page.close();
  }
  // Emith beside the title (EmithPricingFilm): she stands on the card's edge, clear of the words;
  // she moves, ducks and comes back with the other film; still off the screen and with reduced motion.
  const FILM = ".pr-film svg";
  const LINES = `${FILM} g g path`;
  const openFilm = async (width, height, turn, options = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, ...options });
    await context.addInitScript(
      (last) => localStorage.setItem("uzywa-pricing-film", String(last)),
      1 - turn,
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin + "/pricing");
    await page.locator(`${FILM}[data-film="${turn}"] g g path`).first().waitFor({
      state: "attached",
    });
    const started = Date.now();
    return {
      page,
      until: (seconds) => page.waitForTimeout(Math.max(0, seconds * 1000 - (Date.now() - started))),
      close: async () => {
        assert.deepEqual(errors, [], `${engine} ${width} film page errors`);
        await context.close();
      },
    };
  };
  const keep = async (page, name) => {
    await page.screenshot({ path: resolve(out, `${engine}-film-${name}.png`) });
    if (!process.env.PRINT_PREVIEW) return;
    const jpg = await page.screenshot({ type: "jpeg", quality: 70 });
    console.log(`PREVIEW ${engine}-film-${name} ${jpg.toString("base64")}`);
  };
  const picture = (page) =>
    page.locator(LINES).evaluateAll((els) => els.map((el) => el.getAttribute("d")).join(""));
  const place = (page) =>
    page.evaluate((film) => {
      const art = document.querySelector(film).getBoundingClientRect();
      const words = [];
      for (const el of document.querySelectorAll(
        '.pr-hero h1, .pr-hero p, .pr-hero [role="radiogroup"], .pr-cube',
      )) {
        const range = document.createRange();
        range.selectNodeContents(el);
        words.push(
          ...range.getClientRects(),
          ...(el.matches("h1, p") ? [] : [el.getBoundingClientRect()]),
        );
      }
      return {
        width: art.width,
        inside: art.left >= 0 && art.right <= innerWidth,
        side: art.left + art.width / 2 > innerWidth / 2 ? "right" : "left",
        gap: document.querySelector(".pr-ec").getBoundingClientRect().top - art.bottom,
        over: words.filter(
          (w) =>
            w.width &&
            w.right > art.left + 1 &&
            w.left < art.right - 1 &&
            w.bottom > art.top + 1 &&
            w.top < art.bottom - 1,
        ).length,
        sideways: document.documentElement.scrollWidth > innerWidth + 1,
      };
    }, FILM);
  // The mug: smiling, drinking, steamed up, laughing. The balloons: waving, pulled up, laughing.
  const MOMENTS = [
    [1.4, 4.2, 6.1, 8.4],
    [1.7, 3.9, 5.9],
  ];
  const SIZES = [
    ["phone", 390, 844, ""],
    ["phone-rtl", 390, 844, "rtl"],
    ["upright", 820, 1180, ""],
    ["ipad", 1194, 834, ""],
    ["ipad-rtl", 1194, 834, "rtl"],
    ["laptop", 1440, 860, ""],
  ];
  for (const turn of [0, 1])
    await Promise.all(
      SIZES.map(async ([name, width, height, dir]) => {
        const { page, until, close } = await openFilm(width, height, turn);
        // Right to left, her place is mirrored.
        if (dir) await page.evaluate((to) => (document.documentElement.dir = to), dir);
        const look = await place(page);
        const told = `${engine} ${name}: ${JSON.stringify(look)}`;
        assert.ok(look.inside && !look.sideways && look.over === 0, told);
        assert.ok(Math.abs(look.gap + 1) < 1.5, "she stands on the card: " + told);
        assert.ok(look.width > (width < 1000 ? 250 : 500), told);
        if (width >= 768) assert.equal(look.side, dir ? "left" : "right", told);
        for (const at of name.startsWith("ipad") ? MOMENTS[turn] : MOMENTS[turn].slice(0, 1)) {
          await until(at);
          await keep(page, `${name}-${turn + 1}-${at}`);
        }
        await close();
      }),
    );
  {
    // Alone, so the machine's speed is measured on one page: how often the drawing changes.
    const { page, until, close } = await openFilm(1194, 834, 0);
    await until(2);
    const rate = await page.evaluate(
      (film) =>
        new Promise((done) => {
          const edge = document.querySelector(film + " g > path");
          const seen = [];
          const watch = new MutationObserver(() => seen.push(performance.now()));
          watch.observe(edge, { attributes: true, attributeFilter: ["d"] });
          setTimeout(() => {
            watch.disconnect();
            const gaps = seen.slice(1).map((t, i) => t - seen[i]);
            done({ pictures: seen.length / 2, longest: Math.round(Math.max(...gaps)) });
          }, 2000);
        }),
      FILM,
    );
    console.log(`${engine} film: ${rate.pictures} pictures a second, longest ${rate.longest}ms`);
    assert.ok(rate.pictures >= 15, "it moves: " + JSON.stringify(rate));
    // Off the screen she stops; back on it she goes on.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    const away = await picture(page);
    await page.waitForTimeout(500);
    assert.equal(await picture(page), away, "still while off the screen");
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(400);
    assert.notEqual(await picture(page), away, "moving again on the screen");
    // She ducks behind the card and comes back with the balloons.
    await page.waitForFunction(
      (film) => {
        const g = document.querySelector(film + " > g");
        return Number(/ (-?[\d.]+)\)/.exec(g.getAttribute("transform"))?.[1]) > 60;
      },
      FILM,
      { timeout: 20000, polling: "raf" },
    );
    await keep(page, "swap-down");
    await page.locator(`${FILM}[data-film="1"]`).waitFor({ state: "attached", timeout: 5000 });
    await page.waitForTimeout(350);
    await keep(page, "swap-up");
    await page.waitForTimeout(1200);
    await keep(page, "swap-done");
    await close();
  }
  for (const turn of [0, 1]) {
    const { page, close } = await openFilm(1194, 834, turn, { reducedMotion: "reduce" });
    const first = await picture(page);
    assert.ok(first.length > 5000, "a full picture");
    await page.waitForTimeout(700);
    assert.equal(await picture(page), first, "reduced motion: it stays still");
    await keep(page, `still-${turn + 1}`);
    await close();
  }
  console.log(`Pricing preview checked in ${engine}; screenshots in output/pricing-preview.`);
} finally {
  await browser.close();
  server.close();
}
