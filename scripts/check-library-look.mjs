// The library page (/books), offline: the real route, page and shelves, with the starter books
// (supabase/starter-books) served by a pretend database, so the page takes its usual fallback path
// (no phase 2 calls). Sign-in, the header and the site language are fixtures; nothing reaches the
// network. Saves screenshots at 390, 834, 1194 and 1280, in English and Arabic, to
// output/library-preview (LABEL=before saves them under a "before-" name, for a run on main's code).
// Fails on page errors, sideways scrolling, remote requests, a missing shelf or book of the week,
// and, on the dark page, a page that is not the sign-in page's black or a desert scene that is
// missing, empty, still when it should move, moving under reduced motion, or in the search's way.
// Then the same page with the German, French, Spanish, Armenian, Japanese and Korean story books in it, for a learner of
// each: a learner of French, Spanish, Armenian, Japanese or Korean finds all thirty of their books and no other (also on
// Easy Readers, which has more books than the page asks for), a book's sheet opens, and no shelf is
// empty for a learner of German (the newest books are all Korean).
// Run: PLAYWRIGHT_MODULE=… node scripts/check-library-look.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, access } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(process.env.OUT_DIR || resolve(root, "output/library-preview")),
  label = process.env.LABEL ? process.env.LABEL + "-" : "";
await mkdir(out, { recursive: true });

// The starter library as database rows.
const starter = JSON.parse(
  await readFile(resolve(root, "supabase/starter-books/books.json"), "utf8"),
);
const exists = (path) =>
  access(path).then(
    () => true,
    () => false,
  );
const books = [];
for (const [i, b] of starter.books.entries())
  books.push({
    id: b.slug,
    title: b.title,
    alt_title: b.alt_title ?? "",
    author: b.author ?? "",
    isbn: null,
    description: b.description ?? "",
    category_id: b.category,
    level: b.level,
    language: "en",
    pages: b.pages ?? null,
    year: b.year ?? null,
    cover_path: (await exists(resolve(root, "public/book-covers", b.slug + ".webp")))
      ? `/book-covers/${b.slug}.webp`
      : null,
    file_path: null,
    featured: false,
    published: true,
    status: "published",
    rights_checked: true,
    featured_from: null,
    featured_until: null,
    sort: i,
    created_at: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
  });
// The vocabulary shelf (three books written by Uzywa), two of them on the paid side.
const vocab = JSON.parse(
  await readFile(resolve(root, "supabase/german-vocab-books/books.json"), "utf8"),
);
for (const [i, b] of vocab.books.entries())
  books.push({
    ...books[0],
    id: b.slug,
    title: b.title,
    alt_title: b.alt_title,
    author: b.author,
    description: b.description,
    category_id: b.category,
    level: b.level,
    language: "de",
    pages: b.pages,
    year: b.year,
    cover_path: `/book-covers/${b.slug}.webp`,
    file_path: `/starter-books/${b.slug}.pdf`,
    sort: i,
    created_at: new Date(Date.UTC(2026, 11, 21 + i)).toISOString(),
  });
// The story books by Uzywa, for a learner of each language (?learner=ko, ja, hy, es, fr or de). On the site
// they came after the other shelves, each language all at once, the Korean ones last.
const readers = { de: [], fr: [], es: [], hy: [], ja: [], ko: [] };
const CAME = {
  de: { folder: "german", sort: 100, day: Date.UTC(2026, 11, 12) },
  fr: { folder: "french", sort: 200, day: Date.UTC(2026, 11, 25) },
  es: { folder: "spanish", sort: 300, day: Date.UTC(2026, 11, 26) },
  hy: { folder: "armenian", sort: 400, day: Date.UTC(2026, 11, 27) },
  ja: { folder: "japanese", sort: 500, day: Date.UTC(2026, 11, 28) },
  ko: { folder: "korean", sort: 600, day: Date.UTC(2026, 11, 29) },
};
for (const [lang, came] of Object.entries(CAME)) {
  const file = `supabase/${came.folder}-books/books.json`;
  const shelf = await readFile(resolve(root, file), "utf8").catch(() => null);
  for (const [i, b] of (shelf ? JSON.parse(shelf).books : []).entries())
    readers[lang].push({
      ...books[0],
      id: b.slug,
      title: b.title,
      alt_title: b.alt_title,
      author: b.author,
      description: b.description,
      category_id: b.category,
      level: b.level,
      language: lang,
      pages: b.pages,
      year: b.year,
      cover_path: `/book-covers/${b.slug}.webp`,
      file_path: `/starter-books/${b.slug}.pdf`,
      sort: came.sort + i,
      created_at: new Date(came.day).toISOString(),
    });
}
const store = ["de-woerter-alltag", "de-woerter-arbeit"].map((slug) => ({
  slug: slug.slice(3).replaceAll("-", "_"),
  price_cents: null,
  currency: "USD",
  locked: false,
  owned: false,
  book: books.find((b) => b.id === slug),
}));
const DB = {
  book_categories: [...starter.categories, ...vocab.categories].map((c, i) => ({
    id: c.key,
    name_ar: c.name_ar,
    name_en: c.name_en,
    color: c.color,
    icon: c.icon,
    sort: i,
  })),
  books,
  book_tags: [],
  book_tag_links: [],
  book_secondary_categories: [],
  book_shelves_now: [
    {
      id: "start",
      name_ar: "كتب تبدأ فيها",
      name_en: "Good first books",
      visible: true,
      starts_at: null,
      ends_at: null,
      sort: 0,
    },
  ],
  book_shelf_items: books.slice(0, 9).map((b, position) => ({
    shelf_id: "start",
    book_id: b.id,
    position,
  })),
  book_featured_now: [
    { id: books.find((b) => /wonderland/.test(b.id) && b.cover_path)?.id ?? books[0].id },
  ],
  book_stats: [],
};

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Route as Books} from './src/routes/books';
window.qaDb=${JSON.stringify(DB)};
if(new URLSearchParams(location.search).has('learner')){
  window.qaDb.books.push(...${JSON.stringify([...readers.de, ...readers.fr, ...readers.es, ...readers.hy, ...readers.ja, ...readers.ko])});
  window.qaDb.book_categories.push({id:'easy',name_ar:'قصص سهلة',name_en:'Easy Readers',color:'green',icon:'book',sort:9});
}
// The paid side as it starts (open, no price), or with a sample price and the lock on (?store=buy).
const buying=new URLSearchParams(location.search).get('store')==='buy';
window.qaStore=${JSON.stringify(store)}.map((o,i)=>buying?{...o,price_cents:500,locked:true,owned:i===1}:o);
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <QueryClientProvider client={client}><Outlet/></QueryClientProvider>});
const books=Books.update({id:'/books',path:'/books',getParentRoute:()=>rootRoute});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([books,stub('/'),stub('/books/$slug'),stub('/books/read/$id'),stub('/notebook'),stub('/pricing'),stub('/checkout')])});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
`;

// A pretend database: tables answer with the rows above (a missing table answers like one that
// was never made), and every function call answers "missing", so the page uses its fallback.
const FAKE_SUPABASE = `
const db=()=>window.qaDb;
const wait=()=>new Promise(r=>setTimeout(r,30));
function query(table){
  let single=false;
  const answer=async()=>{await wait();const rows=db()[table];
    if(!rows) return {data:null,error:{code:'42P01',message:'relation "'+table+'" does not exist'}};
    const data=structuredClone(rows);return {data:single?(data[0]??null):data,error:null,count:data.length}};
  const b=new Proxy({},{get(_,key){
    if(key==='then') return (ok,no)=>answer().then(ok,no);
    if(key==='maybeSingle'||key==='single') return ()=>{single=true;return b};
    return ()=>b;
  }});
  return b;
}
function rpc(name){
  if(name==='book_store') return Promise.resolve({data:structuredClone(window.qaStore),error:null});
  const answer=async()=>{await wait();return {data:null,error:{code:'PGRST202',message:'Could not find the function'}}};
  const b=new Proxy({},{get(_,key){if(key==='then') return (ok,no)=>answer().then(ok,no);return ()=>b}});
  return b;
}
const auth={
  getSession:async()=>({data:{session:null},error:null}),
  getUser:async()=>({data:{user:null},error:null}),
  onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
};
const storage={from:()=>({getPublicUrl:(p)=>({data:{publicUrl:'/book-covers/'+p}}),createSignedUrl:async()=>({data:null,error:{message:'offline'}})})};
const channel=()=>{const c={on:()=>c,subscribe:()=>c,unsubscribe:()=>{}};return c};
export const supabase={from:query,rpc,auth,storage,channel,removeChannel:()=>{}};
`;

const FIXTURES = {
  "@tanstack/react-start": "export const useServerFn=f=>f;",
  "react-i18next": `export function useTranslation(){const lang=window.__ui||'en';return {i18n:{language:lang,changeLanguage(){}},t:k=>k}}`,
  useAuth:
    "export function useAuth(){return {user:null,profile:null,loading:false,isAdmin:false}}\nexport async function refreshAuthProfile(){}",
  "legacy-client": FAKE_SUPABASE,
  lazy: FAKE_SUPABASE + "\nexport async function getLegacySupabase(){return supabase}",
  useLearningLanguage: `export function useLanguageRegistry(){const all=[{code:'en',name_ar:'الإنجليزية',name_en:'English',name_native:'English',enabled:true},{code:'de',name_ar:'الألمانية',name_en:'German',name_native:'Deutsch',enabled:true},{code:'fr',name_ar:'الفرنسية',name_en:'French',name_native:'Français',enabled:true},{code:'es',name_ar:'الإسبانية',name_en:'Spanish',name_native:'Español',enabled:true},{code:'hy',name_ar:'الأرمنية',name_en:'Armenian',name_native:'Հայերեն',enabled:true},{code:'ja',name_ar:'اليابانية',name_en:'Japanese',name_native:'日本語',enabled:true},{code:'ko',name_ar:'الكورية',name_en:'Korean',name_native:'한국어',enabled:true}];return {all,enabled:all,fromDb:false,isLoading:false,refetch(){}}}`,
};

const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "/assets/*", "/media/*", "/book-covers/*"],
  loader: { ".woff2": "file" },
  assetNames: "assets/fonts/[name]",
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-library-boundaries",
      setup(b) {
        // Vite's "?url" imports (the PDF worker): an address that this preview never opens.
        b.onResolve({ filter: /\?url$/ }, (args) => ({ path: args.path, namespace: "asset-url" }));
        b.onLoad({ filter: /.*/, namespace: "asset-url" }, () => ({
          contents: 'export default "/offline-asset";',
        }));
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|^react-i18next$|[\\/]useAuth$|[\\/]useLearningLanguage$|[\\/]supabase[\\/]legacy-client$|[\\/]supabase[\\/]lazy$|[\\/]SiteHeader$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path.endsWith("SiteHeader"))
            // A stand-in for the site's white header (the real one is unchanged).
            return {
              loader: "tsx",
              resolveDir: root,
              contents: `import React from 'react';export function SiteHeader(){return <header className="rh-bar sticky top-0 z-50" style={{background:'#fff',height:64,display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 24px',borderBottom:'1px solid #eee'}}><strong style={{letterSpacing:'.32em',fontSize:15}}>UZYWA</strong><nav style={{display:'flex',gap:28}} className="qa-nav"><span>Start learning</span><span>Games</span><span style={{textDecoration:'underline',textUnderlineOffset:8}}>Library</span><span>Pricing</span></nav><span>EN</span></header>}`,
            };
          const key = Object.keys(FIXTURES).find(
            (name) => path === name || path.endsWith("/" + name),
          );
          return { contents: FIXTURES[key] };
        });
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const candidates = new Set();
const dirs = ["src/components/books", "src/components/books/mine", "src/components/page-hero"];
const files = ["src/routes/books.tsx"];
for (const dir of dirs)
  for (const name of await readdir(resolve(root, dir)))
    if (name.endsWith(".tsx")) files.push(dir + "/" + name);
for (const file of files)
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const outText = (end) => bundle.outputFiles.find((file) => file.path.endsWith(end));
const css =
  compiler.build([...candidates]) +
  (outText(".css")?.text ?? "") +
  "@media (max-width:1023px){.qa-nav{display:none!important}}";
const fontsFromBundle = new Map(
  bundle.outputFiles
    .filter((file) => file.path.endsWith(".woff2"))
    .map((file) => [file.path.split(sep).pop(), file.contents]),
);

const types = {
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".json": "application/json",
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(outText(".js").text);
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
      return res.end(
        fontsFromBundle.get(name) ?? (await readFile(resolve(root, "src/assets/fonts", name))),
      );
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (/^\/(fonts|media|book-covers)\//.test(url.pathname)) {
    const base = resolve(root, "public"),
      path = resolve(base, "." + decodeURIComponent(url.pathname));
    if (!path.startsWith(base + sep)) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      res.setHeader("Content-Type", types[extname(path)] ?? "application/octet-stream");
      return res.end(await readFile(path));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const lang = url.searchParams.get("ui") === "ar" ? "ar" : "en";
  res.end(
    `<!doctype html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script>window.__ui="${lang}"</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) =>
  server.listen(process.argv.includes("--serve") ? 4181 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log("Offline library preview: " + origin + "/books  (?ui=ar for Arabic)");
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const sizes = [
  [390, 844],
  [834, 1194],
  [1194, 834],
  [1280, 800],
];

/** What the scene shows: how much of it is the robe's brown, white line and blue book, and a sum that
 * changes when anything moves. */
const look = (page) =>
  page.evaluate(() => {
    const el = document.querySelector(".ls-scene");
    const { data } = el.getContext("2d").getImageData(0, 0, el.width, el.height);
    let brown = 0,
      white = 0,
      blue = 0,
      sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (Math.abs(r - 108) < 6 && Math.abs(g - 68) < 6 && Math.abs(b - 48) < 6) brown++;
      if (r > 225 && g > 225 && b > 215) white++;
      if (r < 60 && g > 90 && g < 125 && b > 220) blue++;
      sum = (sum * 31 + r + g * 3 + b * 7) >>> 0;
    }
    return { brown, white, blue, sum };
  });

async function checkScene(page, name) {
  await page.locator('.ls-scene[data-ready="true"]').waitFor({ timeout: 15000 });
  // It draws itself in within seconds (a machine with no graphics chip takes longer), then his robe
  // moves.
  const from = Date.now();
  let first = await look(page);
  while (Date.now() - from < 15000 && first.brown < 1500) {
    await page.waitForTimeout(500);
    first = await look(page);
  }
  const drawn = Date.now() - from;
  await page.waitForTimeout(1500);
  first = await look(page);
  if (first.brown <= 1500 && process.env.PRINT_PREVIEW) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log(`PREVIEW failed-${name} ${jpg.toString("base64")}`);
  }
  assert.ok(
    first.brown > 1500 && first.white > 800 && first.blue > 60,
    `${name}: ${JSON.stringify(first)}`,
  );
  const pace = await page.evaluate(
    () =>
      new Promise((done) => {
        let n = 0;
        const from = performance.now();
        const next = (now) => {
          n++;
          if (now - from > 1500) done(Math.round((n * 1000) / (now - from)));
          else requestAnimationFrame(next);
        };
        requestAnimationFrame(next);
      }),
  );
  assert.notEqual((await look(page)).sum, first.sum, `${name}: the scene moves`);
  const box = await page.evaluate(() => {
    const at = (q) => document.querySelector(q).getBoundingClientRect();
    return { words: at(".ph-kicker").top, place: at(".ls-place").bottom, search: at(".bk-search") };
  });
  assert.ok(box.words >= box.place - 1, `${name}: the words begin under the scene`);
  assert.ok(box.search.bottom < page.viewportSize().height, `${name}: the search is in view`);
  console.log(
    `${name}: scene ${JSON.stringify(first)}, drawn after ${drawn}ms, ${pace} pictures a second`,
  );
}

/** Reduced motion: one finished picture that stays as it is. */
async function checkStill() {
  if (label) return;
  const page = await browser.newPage({
    viewport: { width: 834, height: 1194 },
    reducedMotion: "reduce",
  });
  await page.goto(`${origin}/books?ui=en`);
  await page.locator('.ls-scene[data-ready="true"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  const first = await look(page);
  await page.waitForTimeout(900);
  assert.ok(first.brown > 1500, "reduced motion: he is there");
  assert.equal((await look(page)).sum, first.sum, "reduced motion: nothing moves");
  await page.close();
}

/** The library of a learner of Korean, Japanese, Armenian, Spanish, French or German, with all their story books in it. */
async function checkLearners() {
  if (label) return;
  for (const [learner, ui, width, height] of [
    ["ko", "ar", 390, 844],
    ["ko", "ar", 834, 1194],
    ["ko", "en", 1280, 800],
    ["ja", "ar", 390, 844],
    ["ja", "ar", 834, 1194],
    ["ja", "en", 1280, 800],
    ["hy", "ar", 390, 844],
    ["hy", "ar", 834, 1194],
    ["hy", "en", 1280, 800],
    ["es", "ar", 390, 844],
    ["es", "ar", 834, 1194],
    ["es", "en", 1280, 800],
    ["fr", "ar", 390, 844],
    ["fr", "en", 834, 1194],
    ["fr", "en", 1280, 800],
    ["de", "en", 1280, 800],
  ]) {
    const name = `${engine}-learner-${learner}-${ui}-${width}`;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((l) => localStorage.setItem("uzywa_active_language", l), learner);
    await page.goto(`${origin}/books?ui=${ui}&learner=${learner}`);
    await page.locator('[data-lang-note="only"]').waitFor({ timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    const shelves = await page.locator(".bk-shelf").evaluateAll((all) =>
      all.map((shelf) => ({
        name: shelf.querySelector(".bk-shelf-title").textContent.trim(),
        titles: [...shelf.querySelectorAll(".bk-item-title")].map((el) => el.textContent.trim()),
      })),
    );
    console.log(`${name}: ${shelves.map((s) => `${s.name} ${s.titles.length}`).join(", ")}`);
    for (const shelf of shelves) assert.ok(shelf.titles.length, `${name}: ${shelf.name} is empty`);
    const own = new Set(readers[learner].map((b) => b.title));
    const seen = new Set(shelves.flatMap((s) => s.titles));
    for (const title of own) assert.ok(seen.has(title), `${name}: ${title} is on a shelf`);
    if (learner !== "de")
      for (const title of seen) assert.ok(own.has(title), `${name}: ${title} is not ${learner}`);
    // Every cover drawn once the reader gets to it: a cover off the screen waits to be loaded.
    const blank = await page.evaluate(async () => {
      const missing = [];
      for (const item of document.querySelectorAll(".bk-shelf .bk-item")) {
        item.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const until = Date.now() + 5000;
        const drawn = () => item.querySelector("img")?.naturalWidth > 0;
        while (!drawn() && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
        if (!drawn()) missing.push(item.querySelector(".bk-item-title").textContent);
      }
      for (const row of document.querySelectorAll(".bk-row"))
        row.scrollTo({ left: 0, behavior: "instant" });
      scrollTo({ top: 0, behavior: "instant" });
      return missing;
    });
    assert.deepEqual(blank, [], `${name}: every cover shows`);
    await page.waitForTimeout(500);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `${name}: sideways scroll`,
    );
    const keep = async (what, full) => {
      await page.screenshot({ path: resolve(out, `${name}-${what}.png`), fullPage: full });
      if (process.env.PRINT_PREVIEW && engine === "chromium") {
        const jpg = await page.screenshot({ type: "jpeg", quality: 72, fullPage: full });
        console.log(`PREVIEW ${name}-${what} ${jpg.toString("base64")}`);
      }
    };
    await keep("full", true);
    const first = readers[learner][0].title;
    await page.locator(".bk-item", { hasText: first }).first().click();
    await page.locator("#bk-sheet-title", { hasText: first }).waitFor();
    await page.waitForTimeout(500);
    await keep("sheet", false);
    assert.deepEqual(errors, [], `${name}: page errors`);
    await page.close();
  }
}

try {
  await checkLearners();
  for (const lang of ["en", "ar"])
    for (const [width, height] of sizes) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [],
        remote = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("request", (r) => {
        if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
      });
      await page.goto(`${origin}/books?ui=${lang}`);
      await page.locator("h1").first().waitFor();
      const logs = [];
      page.on("console", (m) => logs.push(`${m.type()}: ${m.text()}`));
      try {
        await page.locator(".bk-feature").waitFor({ timeout: 15000 });
      } catch (error) {
        // Say what the page shows instead, so a failure can be read from the log.
        console.log("Page errors:", errors);
        console.log("Console:", logs.slice(0, 30));
        console.log("Text:", (await page.locator("main").innerText()).slice(0, 1500));
        const jpg = await page.screenshot({ type: "jpeg", quality: 55, fullPage: true });
        console.log(`PREVIEW failed-${lang}-${width} ${jpg.toString("base64")}`);
        throw error;
      }
      await page.evaluate(() => document.fonts.ready);
      // Let the cards come in as they would on a slow scroll, then go back to the top.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 90));
        }
        scrollTo(0, 0);
      });
      await page.waitForTimeout(1500);
      const name = `${label}${engine}-${lang}-${width}`;
      assert.ok((await page.locator(".bk-shelf").count()) >= 3, `${name}: shelves`);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${name}: sideways scroll`,
      );
      // The sign-in page's black under the desert scene.
      if (await page.locator(".lb-dark").count()) {
        assert.equal(
          await page.evaluate(
            () => getComputedStyle(document.querySelector(".lb-dark")).backgroundColor,
          ),
          "rgb(12, 12, 16)",
          `${name}: black page`,
        );
        await checkScene(page, name);
      }
      // The regular side: its button is the white one, and no paid book is on a shelf.
      const ways = page.locator(".pw-way");
      assert.equal(await ways.count(), 2, `${name}: two buttons`);
      assert.equal(await ways.nth(0).getAttribute("aria-pressed"), "true", `${name}: regular`);
      const shelved = await page.locator(".bk-shelf .bk-item-title").allInnerTexts();
      assert.ok(shelved.length > 10, `${name}: books on the shelves`);
      assert.deepEqual(
        shelved.filter((title) => /jeden Tag|die Arbeit/.test(title)),
        [],
        `${name}: paid books apart`,
      );
      await page.screenshot({ path: resolve(out, `${name}-top.png`) });
      await page.screenshot({ path: resolve(out, `${name}-full.png`), fullPage: true });
      // Small copies that can be printed into the job log (PRINT_PREVIEW=1), for readers who
      // can't download the artifact.
      if (process.env.PRINT_PREVIEW)
        for (const full of engine === "chromium" ? [false, true] : [false]) {
          const jpg = await page.screenshot({ type: "jpeg", quality: 60, fullPage: full });
          console.log(`PREVIEW ${name}-${full ? "full" : "top"} ${jpg.toString("base64")}`);
        }
      // The paid side, reached by its button: open first, then with a sample price and the lock on
      // (buy one, open the other).
      const look = async (what) => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1800);
        assert.equal(
          await page.locator(".bk-shelf .bk-item").count(),
          2,
          `${name}: ${what}: books`,
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
          false,
          `${name}: ${what}: sideways scroll`,
        );
        // The same black page as the regular side, and every tag whole on the page.
        assert.equal(await page.locator(".ls-scene").count(), 1, `${name}: ${what}: same page`);
        const tags = await page.locator(".pt, .pw-thumb").evaluateAll((all) =>
          all.map((el) => {
            const box = el.getBoundingClientRect();
            return { left: box.left, right: box.right, width: box.width };
          }),
        );
        for (const box of tags)
          assert.ok(
            box.left >= 0 && box.right <= width && box.width > 40,
            `${name}: ${what}: ${JSON.stringify(box)}`,
          );
        await page.screenshot({ path: resolve(out, `${name}-${what}.png`), fullPage: true });
        if (process.env.PRINT_PREVIEW && engine === "chromium") {
          const jpg = await page.screenshot({ type: "jpeg", quality: 78, fullPage: true });
          console.log(`PREVIEW ${name}-${what} ${jpg.toString("base64")}`);
        }
      };
      await ways.nth(1).click();
      await page.waitForURL(/view=paid/);
      assert.equal(await ways.nth(1).getAttribute("aria-pressed"), "true", `${name}: paid`);
      await page.locator(".pt-note").first().waitFor();
      assert.equal(await page.locator(".pt").count(), 0, `${name}: no price while it opens`);
      await look("paid-open");
      await ways.nth(0).click();
      await page.locator(".bk-feature").waitFor();
      // A search finds a paid book too, with its price on it.
      await page.goto(`${origin}/books?ui=${lang}&store=buy&q=jeden`);
      await page.locator('.bk-results .pt[data-state="buy"]').waitFor();
      await page.goto(`${origin}/books?ui=${lang}&store=buy&view=paid`);
      await page.locator('.pt[data-state="buy"]').waitFor();
      assert.equal(
        await page.locator('.pt[data-state="buy"]').innerText(),
        "$5",
        `${name}: the price`,
      );
      assert.equal(await page.locator('.pt[data-state="yours"]').count(), 1, `${name}: bought`);
      await look("paid-buy");
      await page.locator(".bk-shelf .bk-item").first().click();
      await page.locator(".bk-sheet .bk-price").waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: resolve(out, `${name}-paid-sheet.png`) });
      if (process.env.PRINT_PREVIEW && engine === "chromium") {
        const jpg = await page.screenshot({ type: "jpeg", quality: 66 });
        console.log(`PREVIEW ${name}-paid-sheet ${jpg.toString("base64")}`);
      }
      await page.locator(".bk-sheet .bk-btn.is-primary").click();
      // Nobody is signed in here: signing in comes first, then the checkout of this very book.
      await page.waitForURL(
        (url) => url.searchParams.get("next") === "/checkout?book=woerter_alltag",
      );
      assert.deepEqual(errors, [], `${name}: page errors`);
      assert.deepEqual(remote, [], `${name}: remote requests`);
      await page.close();
    }
  await checkStill();
  console.log(`Library preview checked in ${engine}; screenshots in ${out}.`);
} finally {
  await browser.close();
  server.close();
}
