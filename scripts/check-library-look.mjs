// The library page (/books), offline: the real route, page and shelves, with the starter books
// (supabase/starter-books) served by a pretend database, so the page takes its usual fallback path
// (no phase 2 calls). Sign-in, the header and the site language are fixtures; nothing reaches the
// network. Saves screenshots at 390, 834, 1194 and 1280, in English and Arabic, to
// output/library-preview (LABEL=before saves them under a "before-" name, for a run on main's code).
// Fails on page errors, sideways scrolling, remote requests, a missing shelf or book of the week,
// and, on the dark page, a page that is not the sign-in page's black or a desert scene that is
// missing, empty, still when it should move, moving under reduced motion, or in the search's way.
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
const DB = {
  book_categories: starter.categories.map((c, i) => ({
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
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <QueryClientProvider client={client}><Outlet/></QueryClientProvider>});
const books=Books.update({id:'/books',path:'/books',getParentRoute:()=>rootRoute});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([books,stub('/'),stub('/books/$slug'),stub('/books/read/$id'),stub('/notebook'),stub('/pricing')])});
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
function rpc(){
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
  useLearningLanguage: `export function useLanguageRegistry(){const all=[{code:'en',name_ar:'الإنجليزية',name_en:'English',name_native:'English',enabled:true},{code:'de',name_ar:'الألمانية',name_en:'German',name_native:'Deutsch',enabled:true}];return {all,enabled:all,fromDb:false,isLoading:false,refetch(){}}}`,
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

try {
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
      // The sign-in page's black under the desert scene (before it, a cup of tea).
      if (await page.locator(".lb-dark").count()) {
        assert.equal(
          await page.evaluate(
            () => getComputedStyle(document.querySelector(".lb-dark")).backgroundColor,
          ),
          "rgb(12, 12, 16)",
          `${name}: black page`,
        );
        if (await page.locator(".ls-scene").count()) await checkScene(page, name);
        else assert.equal(await page.locator(".lt-tea svg").count(), 1, `${name}: cup of tea`);
      }
      await page.screenshot({ path: resolve(out, `${name}-top.png`) });
      await page.screenshot({ path: resolve(out, `${name}-full.png`), fullPage: true });
      // Small copies that can be printed into the job log (PRINT_PREVIEW=1), for readers who
      // can't download the artifact.
      if (process.env.PRINT_PREVIEW)
        for (const full of engine === "chromium" ? [false, true] : [false]) {
          const jpg = await page.screenshot({ type: "jpeg", quality: 60, fullPage: full });
          console.log(`PREVIEW ${name}-${full ? "full" : "top"} ${jpg.toString("base64")}`);
        }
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
