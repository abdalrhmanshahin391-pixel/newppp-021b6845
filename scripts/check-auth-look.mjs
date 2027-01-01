// The welcome, sign-in, sign-up, reset-request and new-password pages, offline: the real routes,
// frame and panels, with the account service, Google, the identity check and the site language as
// fixtures; nothing reaches the network. It walks every flow (empty and wrong sign-in, a good one,
// the three sign-up steps with a taken username and the unticked box, the reset email, a reset page
// opened without its link, Google blocked), in English and Arabic, and saves screenshots at 390,
// 834, 1194 and 1280 to output/auth-preview. It fails on page errors, sideways scrolling, remote
// requests, a missing Emith, a light page, or a flow that does not end where it should.
// The robot check (Cloudflare Turnstile) is walked with a stand-in script that passes, asks for a
// tap, fails or does not load. ROBOT=real walks it with Cloudflare's own script and its published
// test keys instead (needs the network).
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
  // A page sets its own key before it loads; Uzywa's real key never runs in this check.
  "robot-check-key": "export const ROBOT_CHECK_SITE_KEY=window.qaRobotKey??'';",
  // With window.qaGuard the account service turns away a missing or used token, as Supabase does.
  "legacy-client": `
const used=new Set();
window.qaTokens=[];
const guard=(call,options)=>{
  const token=options?.captchaToken;
  window.qaTokens.push([call,token??null]);
  if(!window.qaGuard)return null;
  const again=used.has(token)&&!String(token).includes('DUMMY');
  used.add(token);
  return token&&!again?null:{code:'captcha_failed',message:'captcha protection: request disallowed ('+(token?'timeout-or-duplicate':'no captcha_token found')+')'};
};
const wait=(ms=250)=>new Promise(r=>setTimeout(r,ms));
const q=()=>{const c={select:()=>c,eq:()=>c,maybeSingle:async()=>({data:null,error:null})};return c};
export const supabase={
  from:()=>q(),
  auth:{
    async signInWithPassword({password,options}){await wait();const no=guard('signin',options);if(no)return {data:{},error:no};return password==='right-password'?{data:{},error:null}:{data:{},error:{message:'Invalid login credentials'}}},
    async getSession(){return {data:{session:window.qaSession??null}}},
    async getUser(){return {data:{user:null}}},
    async signUp({options}){await wait();return {data:{},error:guard('signup',options)}},
    async resend({options}){await wait();return {error:guard('resend',options)}},
    async resetPasswordForEmail(email,options){await wait();return {error:guard('reset',options)}},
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
              /(^@tanstack\/react-start$|^react-i18next$|[\\/]useAuth$|[\\/]auth\.functions$|[\\/]google-sign-in$|[\\/]robot-check-key$|[\\/]legacy-client$)/,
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

// Turnstile's own address, answered here: the key says how the check goes.
const CLOUDFLARE = "https://challenges.cloudflare.com/";
const STAND_IN = `(()=>{let made=0;const widgets=new Map();
const go=w=>{clearTimeout(w.timer);w.box.replaceChildren();w.timer=setTimeout(()=>{
  const pass=()=>w.o.callback('token-'+(++made));
  if(w.o.sitekey==='tap'){w.o['before-interactive-callback']();const b=document.createElement('button');
    b.type='button';b.className='qa-tap';b.textContent='Verify you are human';
    b.style.cssText='height:65px;width:'+(w.o.size==='compact'?'150px':'100%');
    b.onclick=()=>{b.remove();w.o['after-interactive-callback']();pass()};w.box.append(b)}
  else if(w.o.sitekey==='fail')w.o['error-callback']('300030');
  else pass();},60)};
window.turnstile={render(box,o){const id='w'+widgets.size;const w={box,o};widgets.set(id,w);go(w);return id},
  reset(id){go(widgets.get(id))},remove(id){clearTimeout(widgets.get(id).timer);widgets.get(id).box.replaceChildren()}}})()`;

/** `robot`: the check's key; `guard`: the account service insists on it; `load`: the script loads. */
async function open(width, height, { robot, guard = false, load = true } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.load = load;
  if (robot) {
    await page.addInitScript(
      ([key, on]) => {
        window.qaRobotKey = key;
        window.qaGuard = on;
      },
      [robot, guard],
    );
    if (process.env.ROBOT !== "real")
      await page.route(CLOUDFLARE + "**", (route) =>
        page.load
          ? route.fulfill({ contentType: "text/javascript", body: STAND_IN })
          : route.abort(),
      );
  }
  const errors = [],
    remote = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (robot && /^(blob:)?https:\/\/challenges\.cloudflare\.com\//.test(r.url())) return;
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
  });
  page.done = () => {
    assert.deepEqual(errors, [], `${engine} ${width} page errors`);
    assert.deepEqual(remote, [], `${engine} ${width} remote requests`);
    return page.close();
  };
  return page;
}

/** What heads the page: Emith's round portal on the welcome page, Uzywa's cube on a form's card. */
const MARK = ":is(.ua-orb, .ua-form .ua-cube)";

async function settle(page) {
  await page.locator(MARK).first().waitFor();
  if (await page.locator(".ua-orb").count())
    await page.locator(".ua-orb img[data-on]").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

async function shot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

async function looks(page, label) {
  const facts = await page.evaluate((mark) => {
    const el = document.querySelector(mark);
    const o = el?.getBoundingClientRect();
    const orb = el?.classList.contains("ua-orb");
    const bar = document.querySelector(".ua-top")?.getBoundingClientRect();
    return {
      sideways: document.documentElement.scrollWidth > innerWidth + 1,
      bg: getComputedStyle(document.querySelector(".ua")).backgroundColor,
      mark: o ? o.width >= (orb ? 100 : 40) && o.height >= (orb ? 100 : 40) : false,
      // Emith's head (0.2 × the disc above her portal) and the card's cube clear the top bar.
      room: !o
        ? "missing"
        : bar && o.top - (orb ? o.width * 0.2 : 0) < bar.bottom - 1
          ? "under the top bar"
          : "ok",
      // Never the backpack picture.
      backpack: !!document.querySelector('img[src*="emith-wave"]'),
      text: getComputedStyle(document.querySelector("h1")).color,
    };
  }, MARK);
  assert.equal(facts.sideways, false, `${label}: sideways scroll`);
  assert.equal(facts.bg, "rgb(12, 12, 16)", `${label}: black page`);
  assert.equal(facts.mark, true, `${label}: Emith or the cube is on the page`);
  assert.equal(facts.room, "ok", `${label}: Emith or the cube has its own room`);
  assert.equal(facts.backpack, false, `${label}: no backpack picture`);
  assert.equal(facts.text, "rgb(245, 245, 247)", `${label}: white headline`);
}

/** Types an email and a password on the sign-in page and presses the button. */
async function signIn(page, password) {
  await page.locator("input[type=email]").fill("learner@example.com");
  await page.locator("input[autocomplete=current-password]").fill(password);
  await page.locator("form button[type=submit]").click();
}
const tokens = (page) => page.evaluate(() => window.qaTokens);
const sideways = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const NOT_CHECKED = /couldn't check that you're not a robot|ما قدرنا نتأكد إنك مش روبوت/;

/** Walks the three sign-up steps to the last one, ready to create the account. */
async function toLastStep(page) {
  const at = (n) =>
    page.waitForFunction(
      (want) => document.querySelector(".ua-progress")?.getAttribute("aria-valuenow") === want,
      n,
    );
  await page.locator("input[autocomplete=name]").fill("Shady Test");
  await page.locator("input[autocomplete=username]").fill("shady_t");
  await page.locator("form button[type=submit]").click();
  await at("2");
  await page.locator("input[type=email]").fill("learner@example.com");
  await page.locator("input[type=tel]").fill("0791234567");
  await page.locator("form button[type=submit]").click();
  await at("3");
  await page.locator("input[autocomplete=new-password]").fill("long-enough-1");
  await page.locator(".ua-check").check();
}

/** The robot check with the stand-in: every form, and every way the check can go. */
async function robotStandIn() {
  // Passing: nothing shows, the form keeps its exact shape, and every try has its own token.
  let page = await open(390, 844);
  await page.goto(`${origin}/login`);
  await settle(page);
  const before = await page.locator("form button[type=submit]").boundingBox();
  await page.done();
  page = await open(390, 844, { robot: "pass", guard: true });
  await page.goto(`${origin}/login`);
  await settle(page);
  assert.deepEqual(
    await page.locator("form button[type=submit]").boundingBox(),
    before,
    "a passing check does not move the form",
  );
  await signIn(page, "nope");
  await page.locator(".ua-alert", { hasText: "don't match" }).waitFor();
  await signIn(page, "nope");
  await page.waitForFunction(() => window.qaTokens.length === 2);
  await page.locator(".ua-alert", { hasText: "don't match" }).waitFor();
  const tries = (await tokens(page)).map(([, token]) => token);
  assert.ok(tries.every(Boolean), "every try carries a token");
  assert.equal(new Set(tries).size, 2, "a wrong password gets a fresh token");
  await signIn(page, "right-password");
  await page.waitForURL("**/learn");

  // Sign-up, sending its email again twice, and the reset link.
  await page.goto(`${origin}/register`);
  await settle(page);
  await toLastStep(page);
  await page.locator("form button[type=submit]").click();
  await page.locator(".ua-sent").waitFor();
  for (const n of [2, 3]) {
    await page.locator(".ua-sent .ua-btn--ghost").click();
    await page.waitForFunction((want) => window.qaTokens.length === want, n);
    await page.locator(".ua-sent .ua-btn--ghost:not([disabled])").waitFor();
  }
  assert.equal(await page.locator(".ua-alert").count(), 0);
  const sent = await tokens(page);
  assert.deepEqual(
    sent.map(([call]) => call),
    ["signup", "resend", "resend"],
  );
  assert.equal(new Set(sent.map(([, token]) => token)).size, 3, "one token each");
  await page.goto(`${origin}/forgot-password`);
  await settle(page);
  await page.locator("input[type=email]").fill("learner@example.com");
  await page.locator("form button[type=submit]").click();
  await page.locator(".ua-sent").waitFor();
  assert.ok((await tokens(page))[0][1], "the reset link asks with a token");
  await page.done();

  // Asking for a tap: pressing the button first waits for it, then carries on by itself.
  for (const width of [320, 390]) {
    page = await open(width, 844, { robot: "tap", guard: true });
    await page.goto(`${origin}/login`);
    await settle(page);
    await page.locator(".robot-check-ask").waitFor();
    assert.equal(await sideways(page), false, `${width}: the box fits`);
    await signIn(page, "right-password");
    await page.waitForTimeout(600);
    assert.deepEqual(await tokens(page), [], "nothing is sent before the tap");
    await page.locator(".qa-tap").click();
    await page.waitForURL("**/learn");
    await page.done();
  }

  // The script is blocked. The form says so, and the same button works once it is not.
  for (const lang of ["en", "ar"]) {
    page = await open(390, 844, { robot: "pass", guard: true, load: false });
    await page.goto(`${origin}/login?lang=${lang}`);
    await settle(page);
    await signIn(page, "right-password");
    await page.locator(".ua-alert", { hasText: NOT_CHECKED }).waitFor();
    await shot(page, `${lang}-robot-blocked`);
    page.load = true;
    await page.locator("form button[type=submit]").click();
    await page.waitForURL("**/learn");
    await page.done();
  }
  page = await open(390, 844, { robot: "fail", guard: true });
  await page.goto(`${origin}/register`);
  await settle(page);
  await toLastStep(page);
  await page.locator("form button[type=submit]").click();
  await page.locator(".ua-alert", { hasText: NOT_CHECKED }).waitFor();
  await page.goto(`${origin}/forgot-password`);
  await settle(page);
  await page.locator("input[type=email]").fill("learner@example.com");
  await page.locator("form button[type=submit]").click();
  await page.locator(".ua-alert", { hasText: NOT_CHECKED }).waitFor();
  await page.done();

  // While the account service does not insist, nobody is locked out by a check that cannot run.
  page = await open(390, 844, { robot: "pass", load: false });
  await page.goto(`${origin}/login`);
  await settle(page);
  await signIn(page, "right-password");
  await page.waitForURL("**/learn");
  await page.done();
}

/** The same with Cloudflare's own script and published test keys: pass, fail, and ask for a tap. */
async function robotReal() {
  let page = await open(390, 844, { robot: "1x00000000000000000000AA", guard: true });
  await page.goto(`${origin}/login`);
  await settle(page);
  await signIn(page, "nope");
  await page.locator(".ua-alert", { hasText: "don't match" }).waitFor({ timeout: 30_000 });
  assert.match((await tokens(page))[0][1], /DUMMY/);
  await shot(page, "real-pass-wrong-password");
  await signIn(page, "right-password");
  await page.waitForURL("**/learn");
  await page.done();

  page = await open(390, 844, { robot: "2x00000000000000000000AB", guard: true });
  await page.goto(`${origin}/login`);
  await settle(page);
  await signIn(page, "right-password");
  await page.locator(".ua-alert", { hasText: NOT_CHECKED }).waitFor({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await shot(page, "real-fail");
  await page.done();

  for (const [width, height] of [[320, 700], ...SIZES]) {
    page = await open(width, height, { robot: "3x00000000000000000000FF", guard: true });
    await page.goto(`${origin}/login`);
    await settle(page);
    await page.locator(".robot-check-ask").waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    assert.equal(await sideways(page), false, `${width}: Cloudflare's box fits`);
    await page.locator(".robot-check").scrollIntoViewIfNeeded();
    await shot(page, `real-tap-${width}x${height}-login`);
    await signIn(page, "right-password");
    await page.waitForTimeout(800);
    assert.deepEqual(await tokens(page), [], "nothing is sent before the tap");
    // Cloudflare's box is closed to scripts, so the tap is a tap: on the square at its start.
    const box = await page.locator(".robot-check > div").last().boundingBox();
    assert.ok(box.height > 60, `${width}: Cloudflare's box is on the page`);
    await page.mouse.click(box.x + 30, box.y + (box.height > 100 ? 40 : box.height / 2));
    await page.waitForURL("**/learn", { timeout: 30_000 });
    await page.done();
  }
  page = await open(390, 844, { robot: "3x00000000000000000000FF", guard: true });
  await page.goto(`${origin}/register`);
  await settle(page);
  await toLastStep(page);
  await page.locator(".robot-check-ask").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, "real-tap-390x844-register");
  await page.goto(`${origin}/login?lang=ar`);
  await settle(page);
  await page.locator(".robot-check-ask").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, "real-tap-390x844-login-ar");
  await page.done();
}

try {
  if (process.env.ROBOT === "real") {
    await robotReal();
    console.log(`Cloudflare's own robot check walked in ${engine}.`);
  } else {
    await robotStandIn();
    await everyPage();
    console.log(`Sign-in pages checked in ${engine}; screenshots in output/auth-preview.`);
  }
} finally {
  await browser.close();
  server.close();
}

async function everyPage() {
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
    await page.locator("form button[type=submit]").click();
    await page.locator(".ua-alert").waitFor();
    assert.match(
      await page.locator(".ua-alert").innerText(),
      ar ? /اكتب إيميلك/ : /fill in your email/,
    );
    await page.waitForTimeout(500);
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
}
