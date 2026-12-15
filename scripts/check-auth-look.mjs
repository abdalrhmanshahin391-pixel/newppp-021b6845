// The welcome, sign-in, sign-up, reset-request and new-password pages, offline: the real routes,
// frame and panels, with the account service, Google, the identity check and the site language as
// fixtures; nothing reaches the network. It walks every flow (empty and wrong sign-in, a good one,
// the three sign-up steps with a taken username and the unticked box, the reset email, a reset page
// opened without its link, Google blocked), in English and Arabic, and saves screenshots at 390,
// 834, 1194 and 1280 to output/auth-preview. It fails on page errors, sideways scrolling, remote
// requests, a missing Emith, a light page, or a flow that does not end where it should.
// Run: PLAYWRIGHT_MODULE=… node scripts/check-auth-look.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/auth-preview");
await mkdir(out, { recursive: true });

const ROUTES = ["start", "login", "register", "forgot-password", "reset-password"];
const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
${ROUTES.map((r, i) => `import {Route as R${i}} from './src/routes/${r}';`).join("\n")}
const rootRoute=createRootRoute({component:()=> <Outlet/>});
const pages=[${ROUTES.map((r, i) => `R${i}.update({id:'/${r}',path:'/${r}',getParentRoute:()=>rootRoute})`).join(",")}];
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1 data-stub={path}>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([...pages,stub('/'),stub('/learn'),stub('/terms'),stub('/privacy-policy'),stub('/refund-policy')])});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
`;

// The fixtures: a pretend account service where "right-password" signs in, "taken" is a used
// username, and every call answers after a short wait (so the busy states show).
const FIXTURES = {
  "@tanstack/react-start": "export const useServerFn=f=>f;",
  "react-i18next": `export function useTranslation(){const lang=new URLSearchParams(location.search).get('lang')||'en';return {i18n:{language:lang},t:k=>k}}`,
  useAuth: "export function useAuth(){return {user:null,profile:null,loading:false,isAdmin:false}}",
  "auth.functions": `export async function checkIdentityAvailability({data}){await new Promise(r=>setTimeout(r,150));return {username:data.username==='taken',phone:false}}`,
  "google-sign-in": `export async function startGoogleSignIn(){await new Promise(r=>setTimeout(r,150));return {status:'failed',problem:'popup'}}
export function takeGoogleProblem(){return null}`,
  "legacy-client": `
const wait=(ms=250)=>new Promise(r=>setTimeout(r,ms));
const q=()=>{const c={select:()=>c,eq:()=>c,maybeSingle:async()=>({data:null,error:null})};return c};
export const supabase={
  from:()=>q(),
  auth:{
    async signInWithPassword({password}){await wait();return password==='right-password'?{data:{},error:null}:{data:{},error:{message:'Invalid login credentials'}}},
    async getSession(){return {data:{session:window.qaSession??null}}},
    async getUser(){return {data:{user:null}}},
    async signUp(){await wait();return {data:{},error:null}},
    async resend(){await wait();return {error:null}},
    async resetPasswordForEmail(){await wait();return {error:null}},
    async updateUser(){await wait();return {error:null}},
    async signOut(){return {error:null}},
    onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},
  },
};`,
};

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
      name: "offline-auth-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|^react-i18next$|[\\/]useAuth$|[\\/]auth\.functions$|[\\/]google-sign-in$|[\\/]legacy-client$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          const key = Object.keys(FIXTURES).find((k) => path === k || path.endsWith(k));
          return { contents: FIXTURES[key] };
        });
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const candidates = new Set();
const files = [
  ...ROUTES.map((r) => `src/routes/${r}.tsx`),
  ...(await readdir(resolve(root, "src/components/auth")))
    .filter((n) => n.endsWith(".tsx"))
    .map((n) => "src/components/auth/" + n),
  "src/components/brand/UzyraWordmark.tsx",
];
for (const file of files)
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css =
  compiler.build([...candidates]) +
  bundle.outputFiles.find((file) => file.path.endsWith(".css")).text;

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
  server.listen(process.argv.includes("--serve") ? 4181 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log("Offline sign-in preview: " + origin + "/start?lang=ar");
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

const SIZES = [
  [390, 844],
  [834, 1194],
  [1194, 834],
  [1280, 800],
];

async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [],
    remote = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
  });
  page.done = () => {
    assert.deepEqual(errors, [], `${engine} ${width} page errors`);
    assert.deepEqual(remote, [], `${engine} ${width} remote requests`);
    return page.close();
  };
  return page;
}

/** Emith: the round portal on the welcome page, large and frameless on the forms. */
const EMITH = ":is(.ua-orb, [data-emith])";

async function settle(page) {
  await page.locator(`${EMITH} img[data-on]`).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

/** The pose Emith shows now. */
const pose = (page) =>
  page.evaluate((emith) => {
    const img = document.querySelector(`${emith} img[data-on]`);
    return img?.getAttribute("src")?.match(/emith-(\w+)\.webp/)?.[1] ?? null;
  }, EMITH);

async function shot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

async function looks(page, label) {
  const facts = await page.evaluate(
    (emith) => ({
      sideways: document.documentElement.scrollWidth > innerWidth + 1,
      bg: getComputedStyle(document.querySelector(".ua")).backgroundColor,
      emith: (() => {
        const r = document.querySelector(emith)?.getBoundingClientRect();
        return r ? r.width > 40 && r.height > 40 : false;
      })(),
      // Emith never sits on the card, and clears the top bar (on the welcome page her head stands 0.2
      // × the disc above the portal).
      room: (() => {
        const el = document.querySelector(emith);
        const o = el?.getBoundingClientRect();
        const head = el?.classList.contains("ua-orb") ? 0.2 : 0;
        const f = document.querySelector(".ua-form")?.getBoundingClientRect();
        const bar = document.querySelector(".ua-top")?.getBoundingClientRect();
        if (!o) return "no Emith";
        if (bar && o.top - o.width * head < bar.bottom - 1) return "under the top bar";
        if (f && o.bottom > f.top + 1 && o.left < f.right && o.right > f.left)
          return "over the card";
        return "ok";
      })(),
      // Never the backpack picture.
      backpack: !!document.querySelector('img[src*="emith-wave"]'),
      text: getComputedStyle(document.querySelector("h1")).color,
    }),
    EMITH,
  );
  assert.equal(facts.sideways, false, `${label}: sideways scroll`);
  assert.equal(facts.bg, "rgb(12, 12, 16)", `${label}: black page`);
  assert.equal(facts.emith, true, `${label}: Emith is on the page`);
  assert.equal(facts.room, "ok", `${label}: Emith has her own room`);
  assert.equal(facts.backpack, false, `${label}: no backpack picture`);
  assert.equal(facts.text, "rgb(245, 245, 247)", `${label}: white headline`);
}

try {
  // 1. Every page at every size, in both languages.
  for (const lang of ["ar", "en"])
    for (const [width, height] of SIZES) {
      const page = await open(width, height);
      for (const route of ["start", "login", "register", "forgot-password"]) {
        await page.goto(`${origin}/${route}?lang=${lang}`);
        await settle(page);
        await looks(page, `${engine} ${lang} ${width} /${route}`);
        assert.equal(
          await page.evaluate(() => document.querySelector(".ua").getAttribute("dir")),
          lang === "ar" ? "rtl" : "ltr",
        );
        await shot(page, `${lang}-${width}x${height}-${route}`);
      }
      await page.done();
    }

  for (const lang of ["ar", "en"]) {
    const ar = lang === "ar";
    const page = await open(390, 844);

    // 2. Sign in: empty, wrong, then right; Emith thinks over a mistake.
    await page.goto(`${origin}/login?lang=${lang}`);
    await settle(page);
    assert.equal(await pose(page), "stand", "Emith stands by the sign-in card");
    // She shuts her eyes while a password is typed, and a tap plays her next pose.
    await page.locator("input[autocomplete=current-password]").focus();
    await page.waitForTimeout(300);
    assert.equal(await pose(page), "listen", "Emith closes her eyes for the password");
    await page.locator("input[type=email]").focus();
    await page.waitForTimeout(300);
    assert.equal(await pose(page), "stand", "Emith looks again after the password");
    await page.locator("[data-emith]").click();
    await page.waitForTimeout(300);
    assert.notEqual(await pose(page), "stand", "a tap plays Emith's next pose");
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-alert").waitFor();
    assert.match(
      await page.locator(".ua-alert").innerText(),
      ar ? /اكتب إيميلك/ : /fill in your email/,
    );
    await page.waitForTimeout(500);
    assert.equal(await pose(page), "think", "Emith thinks over a mistake");
    await page.locator("input[type=email]").fill("learner@example.com");
    await page.locator("input[autocomplete=current-password]").fill("nope");
    await page.locator("form button[type=submit]").click();
    await page.locator("form button[type=submit][aria-busy=true] .ua-spin").waitFor();
    await page.locator(".ua-alert", { hasText: ar ? "ما بيتطابقوا" : "don't match" }).waitFor();
    await shot(page, `${lang}-flow-signin-wrong`);
    // The eye shows the password and hides it again.
    await page.locator(".ua-eye").click();
    assert.equal(
      await page.locator("input[autocomplete=current-password]").getAttribute("type"),
      "text",
    );
    await page.locator(".ua-eye").click();
    await page.locator("input[autocomplete=current-password]").fill("right-password");
    await page.locator("form button[type=submit]").click();
    await page.waitForURL("**/learn");

    // 3. Google blocked: a plain note, the button usable again.
    await page.goto(`${origin}/login?lang=${lang}`);
    await settle(page);
    await page.locator(".ua-google").click();
    await page.locator(".ua-alert", { hasText: ar ? "منع نافذة" : "blocked the Google" }).waitFor();
    assert.equal(await page.locator(".ua-google").isDisabled(), false);

    // 4. Sign up: a taken username, a suggestion, the three steps, the box, the email sent.
    await page.goto(`${origin}/register?lang=${lang}`);
    await settle(page);
    const step = () => page.locator(".ua-progress").getAttribute("aria-valuenow");
    assert.equal(await pose(page), "idea", "Emith has a bright idea on sign-up's first step");
    await page.locator("input[autocomplete=name]").fill("Shady Test");
    await page.locator("input[autocomplete=username]").fill("taken");
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-chip").first().waitFor();
    await shot(page, `${lang}-flow-signup-taken`);
    await page.locator(".ua-chip").first().click();
    assert.notEqual(await page.locator("input[autocomplete=username]").inputValue(), "taken");
    await page.locator("form button[type=submit]").click();
    await page.waitForFunction(
      () => document.querySelector(".ua-progress")?.getAttribute("aria-valuenow") === "2",
    );
    await page.waitForTimeout(400);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("type")),
      "email",
      "the next step's first field has the cursor",
    );
    assert.equal(await pose(page), "teach", "Emith teaches through sign-up's second step");
    await page.locator("input[type=email]").fill("not-an-email");
    await page.locator("input[type=tel]").fill("0791234567");
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-alert").waitFor();
    assert.equal(await step(), "2", "a bad email stays on step 2");
    await page.locator("input[type=email]").fill("learner@example.com");
    await page.locator("form button[type=submit]").click();
    await page.waitForFunction(
      () => document.querySelector(".ua-progress")?.getAttribute("aria-valuenow") === "3",
    );
    await page.waitForTimeout(400);
    await page.locator("input[autocomplete=new-password]").fill("long-enough-1");
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-alert", { hasText: ar ? "خطوة أخيرة" : "One last step" }).waitFor();
    await shot(page, `${lang}-flow-signup-box`);
    await page.locator(".ua-check").check();
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-sent").waitFor();
    await page.waitForTimeout(500);
    assert.equal(await pose(page), "cheer", "Emith cheers when the email is on its way");
    await shot(page, `${lang}-flow-signup-sent`);
    // Back goes back a step, keeping what was typed.
    await page.goto(`${origin}/register?lang=${lang}`);
    await settle(page);
    await page.locator("input[autocomplete=name]").fill("Shady Test");
    await page.locator("input[autocomplete=username]").fill("shady_t");
    await page.locator("form button[type=submit]").click();
    await page.waitForFunction(
      () => document.querySelector(".ua-progress")?.getAttribute("aria-valuenow") === "2",
    );
    await page.locator(".ua-bar .ua-btn--ghost").click();
    await page.waitForFunction(
      () => document.querySelector(".ua-progress")?.getAttribute("aria-valuenow") === "1",
    );
    assert.equal(await page.locator("input[autocomplete=username]").inputValue(), "shady_t");

    // 5. Forgot: empty, then sent.
    await page.goto(`${origin}/forgot-password?lang=${lang}`);
    await settle(page);
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-alert").waitFor();
    await page.locator("input[type=email]").fill("learner@example.com");
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-sent").waitFor();
    await shot(page, `${lang}-flow-forgot-sent`);

    // 6. Sign in ↔ sign up ↔ forgot switch pages in place.
    await page.goto(`${origin}/login?lang=${lang}`);
    await settle(page);
    await page.locator(".ua-switch .ua-link").click();
    await page.waitForURL("**/register**");
    await page.locator(".ua-progress").waitFor();
    await page.locator(".ua-switch .ua-link").click();
    await page.waitForURL("**/login**");

    // 7. The new-password page opened without its link: says so, and cannot save.
    await page.goto(`${origin}/reset-password?lang=${lang}`);
    await settle(page);
    await page.locator(".ua-alert[role=status]").waitFor();
    assert.equal(await page.locator("form button[type=submit]").isDisabled(), true);
    await shot(page, `${lang}-flow-reset-nolink`);

    // 8. The welcome page's two pills go to the two forms.
    await page.goto(`${origin}/start?lang=${lang}`);
    await settle(page);
    await page.locator(".ua-actions .ua-btn--primary").click();
    await page.waitForURL("**/register**");
    await page.goto(`${origin}/start?lang=${lang}`);
    await settle(page);
    await page.locator(".ua-actions .ua-btn--ghost").click();
    await page.waitForURL("**/login**");

    await page.done();
  }
  console.log(`Sign-in pages checked in ${engine}; screenshots in output/auth-preview.`);
} finally {
  await browser.close();
  server.close();
}
