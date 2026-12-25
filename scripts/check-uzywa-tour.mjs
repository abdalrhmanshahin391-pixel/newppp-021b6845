// The tour of Uzywa: the ink strip above the real header (ProHeader) and the ten slides it opens,
// on a plain page with fixture account data (no account, voice provider or database).
// Checks, on a phone, an iPad both ways and a laptop, in Arabic and English: the strip shows and
// opens the tour as a window in the middle of the page (never the whole screen), the slides turn with the button, the keys (flipped right to left) and a swipe,
// nothing spills off the screen or runs under the controls, Esc closes it and gives focus back,
// the strip still shows on the next visit (for a member only its × hides it; for a signed-out
// visitor the × hides it for that visit only), and a signed-out visitor sees the tour open by
// itself two seconds after the page loads, on every visit, even with the cookie banner showing,
// and never on the sign-in page.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, relative, extname, normalize } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/uzywa-tour");
await mkdir(out, { recursive: true });

const STUBS = {
  "@/hooks/useAuth": `export const useAuth=()=>({user:window.__anon?null:{id:'u1',email:'sara@example.com'},profile:{username:'sara',full_name:'Sara Ahmad'},isAdmin:false,isRealAdmin:false,viewAsLearner:false,isGolden:false,loading:false});export const setViewAsLearner=()=>{};`,
  "@/integrations/supabase/client": `export const supabase={auth:{signOut:async()=>{}}};`,
  "@/integrations/supabase/lazy": `export const getSupabase=async()=>({auth:{signOut:async()=>{}}});`,
  "@/lib/auth-dialog": `export const openWelcome=()=>{};`,
  "@/hooks/usePlan": `export const usePlan=()=>({data:{plan:{max_flashcards:200,max_ai_questions:50,max_summaries:10,max_todo_tasks:100,max_calendar_items:100,max_groups:3},usage:{flashcards:150,ai_questions:48,summaries:10,todo_tasks:5,calendar_items:3,groups:0},grants:{},offer_name:null,offer_expires_at:null},planName:'Free',isAdmin:false});`,
  "@/hooks/useVoiceTime": `export const useVoiceTime=()=>({seconds:240,isError:false,data:{resetsAt:'2026-12-01T00:00:00Z',limitSeconds:600,unlimited:false,period:'2026-11'}});`,
  "@/hooks/useDailyStreak": `export const useDailyStreak=()=>({data:{today:'2026-12-19',days:['2026-12-18','2026-12-19'],current:2,best:2,activeToday:true,celebrate:null,tracked:true},isPending:false,isError:false,refetch:()=>{}});`,
  "@/hooks/useGroqRequests": `export const useGroqRequests=()=>({isError:false,data:{unlimited:false,plan:'uzyra',used:120,limit:1000,left:880,period:'2026-11',resetsAt:'2026-12-01T00:00:00Z'}});`,
  "@/hooks/useEmithPack": `export const useEmithPack=()=>({pack:{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD'},href:'/checkout?pack=emith_250'});`,
  "@/hooks/useEmithAdminTest": `export const useEmithAdminTest=()=>({show:false,on:false,pending:false,toggle:()=>{}});`,
  "@/hooks/useUsageOffers": `export const useEmithTopUp=()=>({canBuy:false,pack:null,href:null});export const useCallTimeTopUp=()=>({canBuy:false,pack:null,href:null});export const useStartingPrice=()=>'$17';`,
  "@/hooks/useLearningLanguage": `export const VOICE_SESSION_ERROR='voice-session';
const languages=[{code:'en',name_native:'English',name_ar:'الإنجليزية'},{code:'de',name_native:'Deutsch',name_ar:'الألمانية'}];
export const useLearningLanguage=()=>({code:'en',language:languages[0],languages,ready:true,pending:null,error:null,setLanguage:async()=>true});`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@/lib/avatars": `export const avatarTone=()=>'#5b6b8c';export const useAvatarUrl=()=>null;`,
  "react-i18next": `export const useTranslation=()=>({t:(k)=>({'nav.settings':'Settings','cms.header.logout':'Log out','cms.header.roleAdmin':'Admin','cms.header.roleUser':'Member'}[k]||k),i18n:{language:window.__lang||'en'}});`,
  "@tanstack/react-router": `import {createElement} from 'react';export const Link=({to,search,onClick,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',onClick:(e)=>{e.preventDefault();onClick&&onClick(e)},...r},children);export const useNavigate=()=>()=>{};export const useRouter=()=>({history:{push:()=>{}}});export const useRouterState=({select})=>select({location:{pathname:'/games'}});`,
  "@/components/StartLearningLink": `import {createElement} from 'react';export const StartLearningLink=({children,onOpen,...r})=>createElement('a',{href:'/learn',onClick:(e)=>{e.preventDefault();window.__started=true;onOpen&&onOpen()},...r},children);`,
  "@/components/InstallAppButton": `export const InstallAppButton=()=>null;`,
  "@/hooks/useSiteNews": `export const useSiteNews=()=>({items:[],unread:0,loading:false,error:null,retry:()=>{},markRead:()=>{}});export const invalidateSiteNews=()=>{};`,
};

const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {ProHeader} from './src/components/home/procreate/ProHeader';
import {TourLauncher} from './src/components/tour/TourStrip';
function Page(){return <><ProHeader variant="solid"/><main style={{padding:'80px 24px',height:'140vh',fontFamily:'sans-serif'}}><h1 style={{fontSize:36}}>Games</h1><p>Page content under the bar.</p></main>{window.__anon?<dialog open className="uz-cookies" style={{position:'fixed',bottom:16,left:16}}>Cookies on Uzywa</dialog>:null}<TourLauncher/></>}
createRoot(document.getElementById('app')).render(<Page/>);
`;
const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  loader: { ".webp": "file", ".jpg": "file", ".png": "file", ".svg": "file", ".woff2": "file" },
  assetNames: "assets/[name]-[hash]",
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        const names = Object.keys(STUBS).map((n) => n.replace(/[/@.-]/g, "\\$&"));
        b.onResolve({ filter: new RegExp(`^(${names.join("|")})$`) }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: STUBS[args.path],
          loader: "tsx",
          resolveDir: root,
        }));
      },
    },
  ],
});
const bundledCss = result.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set(entry.match(/[\w!:/.[\]#%(),+-]+/g));
for (const directory of [
  "src/components/header",
  "src/components/home/procreate",
  "src/components/language",
  "src/components/brand",
  "src/components/tour",
  "src/components",
]) {
  for (const name of await readdir(resolve(root, directory))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, directory, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const css = compiler.build([...tokens]) + bundledCss + `body{margin:0;background:#fff}`;

const TYPES = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(result.outputFiles.find((f) => f.path.endsWith(".js")).text);
  }
  const asset = result.outputFiles.find(
    (f) => "/" + relative(resolve(out, "bundle"), f.path).replaceAll("\\", "/") === url.pathname,
  );
  if (asset) {
    res.setHeader("Content-Type", TYPES[extname(asset.path)] ?? "application/octet-stream");
    return res.end(asset.contents);
  }
  // Emith's pictures come from public/, as on the site.
  const file = normalize(resolve(root, "public", "." + decodeURIComponent(url.pathname)));
  if (
    url.pathname.startsWith("/media/") &&
    file.startsWith(resolve(root, "public")) &&
    existsSync(file)
  ) {
    res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
    return res.end(await readFile(file));
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const ar = url.searchParams.get("lang") === "ar";
  const anon = url.searchParams.get("anon") === "1";
  res.end(
    `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/client.css"><body><div id="app"></div><script>window.__lang="${ar ? "ar" : "en"}";window.__anon=${anon};</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log(origin);
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const errors = [];

const shot = async (page, name, print) => {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (print && process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "phone-small", width: 360, height: 640, touch: true },
  { name: "ipad", width: 834, height: 1194, touch: true },
  { name: "ipad-wide", width: 1194, height: 834, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];
const SLIDES = 10;

/** Nothing of the slide sits outside the window, under the controls or over another part. */
const layout = (page) =>
  page.evaluate(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const tour = document.querySelector(".uzt");
    const art = box(".uzt-art");
    const artInner = box(".uzt-art > *");
    const copy = box(".uzt-copy");
    const bottom = box(".uzt-bottom");
    const top = box(".uzt-top");
    const t = tour.getBoundingClientRect();
    const issues = [];
    if (tour.scrollWidth > tour.clientWidth + 1) {
      const wide = [...tour.querySelectorAll("*")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width && (r.left < t.left - 1 || r.right > t.right + 1) && !el.closest(".uzt-sky")
          );
        })
        .slice(0, 4)
        .map((el) => el.tagName.toLowerCase() + "." + String(el.className).split(" ")[0]);
      issues.push("tour is wider than its window: " + (wide.join(" ") || "?"));
    }
    for (const [name, r] of [
      ["art", artInner],
      ["copy", copy],
      ["bottom", bottom],
    ]) {
      if (!r) continue;
      if (r.left < t.left - 1 || r.right > t.right + 1) issues.push(`${name} spills sideways`);
      if (r.top < t.top - 1 || r.bottom > t.bottom + 1)
        issues.push(`${name} spills out of the window`);
    }
    if (copy && bottom && copy.bottom > bottom.top + 1) issues.push("copy runs under the controls");
    if (artInner && top && artInner.top < top.bottom - 1) issues.push("drawing runs under the top");
    if (artInner && copy && art) {
      const wide =
        getComputedStyle(document.querySelector(".uzt-slide")).gridTemplateColumns.split(" ")
          .length > 1;
      if (!wide && artInner.bottom > copy.top + 1) issues.push("drawing overlaps the words");
    }
    return issues;
  });

/** The tour is a window: smaller than the screen on both sides, in the middle, page shaded. */
const windowed = (page) =>
  page.evaluate(() => {
    const t = document.querySelector("dialog.uzt").getBoundingClientRect();
    const issues = [];
    if (t.width >= innerWidth - 8 || t.height >= innerHeight - 8) issues.push("fills the screen");
    if (Math.abs(t.left - (innerWidth - t.right)) > 2) issues.push("not centred across");
    if (Math.abs(t.top - (innerHeight - t.bottom)) > 2)
      issues.push(
        `not centred down (top ${Math.round(t.top)}, bottom gap ${Math.round(innerHeight - t.bottom)}, ` +
          `screen ${innerWidth}x${innerHeight}, page ${document.documentElement.scrollWidth} wide, ` +
          `zoom ${window.visualViewport?.scale ?? 1}, animations ${document.getAnimations().length})`,
      );
    if (t.width > 642 || t.height > 682) issues.push(`too big: ${t.width}x${t.height}`);
    return issues;
  });

const current = (page) =>
  page
    .locator('.uzt-steps button[aria-current="step"]')
    .evaluate((el) => [...el.closest("ol").querySelectorAll("button")].indexOf(el));

try {
  for (const size of SIZES) {
    for (const lang of ["ar", "en"]) {
      const ar = lang === "ar";
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch && size.width < 800,
        recordVideo:
          size.name === "phone" && lang === "ar"
            ? { dir: resolve(out, "video"), size: { width: size.width, height: size.height } }
            : undefined,
      });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${size.name} ${lang}: ${e.message}`));
      await page.goto(`${origin}/?lang=${lang}`);
      await page.locator(".rh-bar").waitFor();
      await page.locator('.uz-tour-strip[data-shown="true"]').waitFor();
      await page.waitForTimeout(700);
      const tag = `${size.name}-${lang}`;
      await shot(page, `${tag}-strip`, size.name !== "phone-small");
      const stripBox = await page.locator(".uz-tour-strip-row").boundingBox();
      assert.ok(stripBox && stripBox.height >= 40, `${tag}: the strip shows`);

      // Open from the strip.
      const opener = page.locator(".uz-tour-strip-open");
      await opener.focus();
      await page.keyboard.press("Enter");
      await page.locator("dialog.uzt[open]").waitFor();
      // Measure the window where it settles, not mid-way through its 0.55s rise.
      await page
        .locator("dialog.uzt")
        .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))));
      assert.equal(await current(page), 0);
      {
        const issues = await windowed(page);
        assert.deepEqual(issues, [], `${tag} window: ${issues.join(", ")}`);
      }

      const printAll =
        (size.name === "phone" && lang === "ar") ||
        (size.name === "ipad" && lang === "ar") ||
        (size.name === "laptop" && lang === "en") ||
        (size.name === "laptop" && lang === "ar");
      for (let i = 0; i < SLIDES; i += 1) {
        await page.waitForTimeout(400);
        // Let the slide's entrance finish (the endless ones, like the voice wave, keep going).
        await page.evaluate(() =>
          Promise.all(
            document
              .getAnimations()
              .filter((a) => a.effect?.getTiming().iterations !== Infinity)
              .map((a) => a.finished.catch(() => {})),
          ),
        );
        await page.waitForTimeout(150);
        const issues = await layout(page);
        assert.deepEqual(issues, [], `${tag} slide ${i + 1}: ${issues.join(", ")}`);
        await shot(page, `${tag}-slide-${String(i + 1).padStart(2, "0")}`, printAll || i === 0);
        if (i < SLIDES - 1) {
          // Turn the page three different ways.
          if (i % 3 === 0) await page.locator("button.uzt-primary").click();
          else if (i % 3 === 1) await page.keyboard.press(ar ? "ArrowLeft" : "ArrowRight");
          else {
            const stage = await page.locator(".uzt-stage").boundingBox();
            const y = stage.y + stage.height * 0.5;
            const from = stage.x + stage.width * (ar ? 0.25 : 0.75);
            const to = stage.x + stage.width * (ar ? 0.75 : 0.25);
            await page.mouse.move(from, y);
            await page.mouse.down();
            await page.mouse.move(to, y, { steps: 6 });
            await page.mouse.up();
          }
          await page.waitForFunction((n) => {
            const b = document.querySelector('.uzt-steps button[aria-current="step"]');
            return b && [...b.closest("ol").querySelectorAll("button")].indexOf(b) === n;
          }, i + 1);
        }
      }
      // Back one with the other arrow key, then on to the end again.
      await page.keyboard.press(ar ? "ArrowRight" : "ArrowLeft");
      assert.equal(await current(page), SLIDES - 2, `${tag}: the arrow key goes back`);
      await page.keyboard.press("End");
      assert.equal(await current(page), SLIDES - 1);
      assert.equal(
        await page.locator(".uzt-end a.uzt-primary").count(),
        1,
        "start learning on the last slide",
      );

      // Esc closes and gives the focus back to what opened the tour.
      await page.keyboard.press("Escape");
      await page.locator("dialog.uzt").waitFor({ state: "detached" });
      await page.waitForFunction(
        () => document.activeElement?.classList.contains("uz-tour-strip-open"),
        null,
        { timeout: 3000 },
      );
      // Seen to the end: the strip still shows on the next visit (only its × hides it).
      await page.reload();
      await page.locator(".rh-bar").waitFor();
      await page.locator('.uz-tour-strip[data-shown="true"]').waitFor({ timeout: 3000 });
      // The tour is on the books page's black with its field of white marks.
      if (size.name === "laptop" && lang === "en") {
        await page.locator(".uz-tour-strip-open").click();
        await page.locator("dialog.uzt[open] canvas.uz-splash-field").waitFor();
        const bg = await page
          .locator("dialog.uzt")
          .evaluate((el) => getComputedStyle(el).backgroundColor);
        assert.equal(bg, "rgb(12, 12, 16)", "the tour is black like the books page");
        assert.equal(
          (await page.locator(".uzt-mark-art svg path").count()) > 0,
          true,
          "the mark on slide one",
        );
        await page.locator(".uzt-close").click();
        await page.locator("dialog.uzt").waitFor({ state: "detached" });
      }

      // Still reachable from the menus: Resources on a wide screen, the menu sheet on a phone.
      if (size.width >= 1024) {
        await page.locator(".ub-menu button").click();
        await page.locator('.uz-mp-pane[data-mp-pane="resources"] button[data-mp-item]').click();
      } else {
        await page.locator(".rh-burger").click();
        await page.locator("dialog.rh-sheet-wrap[open] .rh-sheet-links button").click();
      }
      await page.locator("dialog.uzt[open]").waitFor();
      await page.locator(".uzt-close").click();
      await page.locator("dialog.uzt").waitFor({ state: "detached" });
      await context.close();
    }
  }

  // A signed-out visitor: the × hides the strip for this visit only; the next visit shows it again.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`close anon: ${e.message}`));
    await page.goto(`${origin}/?lang=en&anon=1`);
    await page.locator('.uz-tour-strip[data-shown="true"]').waitFor();
    await page.locator(".uz-tour-strip-close").click();
    await page.locator('.uz-tour-strip[data-shown="false"]').waitFor();
    await page.waitForTimeout(2600);
    assert.equal(await page.locator("dialog.uzt").count(), 0, "closed strip: no tour this visit");
    await page.reload();
    await page.locator('.uz-tour-strip[data-shown="true"]').waitFor({ timeout: 3000 });
    await context.close();
  }

  // A signed-in member: the × on the strip hides it for good.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`close: ${e.message}`));
    await page.goto(`${origin}/?lang=en`);
    await page.locator('.uz-tour-strip[data-shown="true"]').waitFor();
    await page.locator(".uz-tour-strip-close").click();
    await page.locator('.uz-tour-strip[data-shown="false"]').waitFor();
    await page.reload();
    await page.waitForTimeout(800);
    assert.equal(await page.locator('.uz-tour-strip[data-shown="true"]').count(), 0);
    await context.close();
  }

  // A signed-out visitor: the tour opens by itself two seconds after the page, as a window, once.
  for (const size of SIZES) {
    for (const lang of ["ar", "en"]) {
      const tag = `${size.name}-${lang}`;
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch && size.width < 800,
      });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`auto ${tag}: ${e.message}`));
      // Not on the sign-in page.
      await page.goto(`${origin}/login?lang=${lang}&anon=1`);
      await page.locator(".rh-bar").waitFor();
      await page.waitForTimeout(3200);
      assert.equal(await page.locator("dialog.uzt").count(), 0, `${tag}: no tour on /login`);
      // On any other page, after about two seconds.
      const started = Date.now();
      await page.goto(`${origin}/?lang=${lang}&anon=1`);
      await page.locator("dialog.uzt[open]").waitFor({ timeout: 6000 });
      const waited = Date.now() - started;
      assert.ok(waited >= 1900, `${tag}: opened after ${waited}ms, before two seconds`);
      await page.waitForTimeout(900);
      const issues = [...(await windowed(page)), ...(await layout(page))];
      assert.deepEqual(issues, [], `${tag} auto: ${issues.join(", ")}`);
      await shot(page, `${tag}-auto`, true);
      // Pressing the shade around the window closes it.
      const t = await page.locator("dialog.uzt").boundingBox();
      await page.mouse.click(Math.max(2, t.x / 2), Math.max(2, t.y / 2));
      await page.locator("dialog.uzt").waitFor({ state: "detached" });
      // Once per visit: the next visit opens it again, with the strip back too.
      await page.reload();
      await page.locator(".rh-bar").waitFor();
      await page.locator("dialog.uzt[open]").waitFor({ timeout: 6000 });
      await page.locator('.uz-tour-strip[data-shown="true"]').waitFor({ timeout: 3000 });
      await context.close();
    }
  }
  // A signed-in member never sees it open by itself (the main run above starts signed in too).
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await page.goto(`${origin}/?lang=ar`);
    await page.locator(".rh-bar").waitFor();
    await page.waitForTimeout(3200);
    assert.equal(await page.locator("dialog.uzt").count(), 0, "signed in: no tour by itself");
    await context.close();
  }

  assert.deepEqual(errors, [], "no page errors");
  console.log(JSON.stringify({ engine, acceptance: "passed" }));
} finally {
  await browser.close();
  server.close();
}
