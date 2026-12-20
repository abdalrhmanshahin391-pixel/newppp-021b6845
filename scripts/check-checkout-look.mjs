// The checkout page with Dodo Payments, offline: the real CheckoutDesign with sample plans, the
// Emith top-up and extra call time. Sign-in and the server calls are fixtures; nothing reaches the network or Dodo.
// Checks that the order opens in test mode with the "Continue to secure payment" button, that the
// button asks the server for a Dodo checkout with the right item, quantity, email and code and then
// goes to the address it returns, and that a paying learner sees "Change your plan" instead.
// Saves screenshots at 390 and 1280 to output/checkout-preview; fails on page errors, sideways
// scrolling or remote requests.
// Run: PLAYWRIGHT_MODULE=… node scripts/check-checkout-look.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/checkout-preview");
await mkdir(out, { recursive: true });

const plan = (slug, name, cents, seconds, requests, months = 1) => ({
  slug,
  name,
  tagline: "",
  price_cents: cents,
  yearly_cents: 0,
  once_cents: 0,
  billing_months: months,
  billing_kind: "monthly",
  published: true,
  currency: "USD",
  free_talk_seconds: seconds,
  free_talk_period: "daily",
  max_emith_requests: requests,
});
const PLANS = [
  plan("uzyra", "Uzywa", 2300, 1800, 500),
  plan("uzyra_plus", "Uzywa Plus", 3000, 2400, 750),
  plan("uzyra_pro", "Uzywa Pro", 4000, 3000, 1000),
  plan("uzyra_max", "Uzywa Max", 5000, 3600, 1500),
  plan("study_7m", "Uzywa Lite, 7 months", 4900, 0, 1000, 7),
];

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {CheckoutDesign} from './src/components/checkout/CheckoutDesign';
const params=new URLSearchParams(location.search);
window.qaData={plans:${JSON.stringify(PLANS)},paying:params.get('paying')==='1',noCalls:params.get('nocalls')==='1',calls:[]};
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <QueryClientProvider client={client}><Outlet/></QueryClientProvider>});
const checkout=createRoute({getParentRoute:()=>rootRoute,path:'/checkout',validateSearch:(s)=>s,component:()=>{const s=new URLSearchParams(location.search);return <CheckoutDesign slug={s.get('plan')||''} pack={s.get('pack')||''} time={s.get('time')||''} qty={Number(s.get('qty')||1)}/>}});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([checkout,stub('/'),stub('/pricing'),stub('/login'),stub('/settings'),stub('/terms'),stub('/privacy-policy'),stub('/refund-policy'),stub('/contact'),stub('/dodo-fixture')])});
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
      name: "offline-checkout-boundaries",
      setup(b) {
        b.onResolve(
          { filter: /(^@tanstack\/react-start$|[\\/]useAuth$|\.functions$)/ },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          if (path.endsWith("useAuth"))
            return {
              contents: `export function useAuth(){return {user:{id:'u1',email:'learner@example.com'},profile:null,loading:false,isAdmin:false}}`,
            };
          return {
            contents: `
const wait=()=>new Promise(r=>setTimeout(r,20));
const q=()=>window.qaData;
export async function listPlans(){await wait();return structuredClone(q().plans)}
export async function listEmithPacks(){await wait();return [{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD',max_quantity:20,active:true}]}
export async function myEmithTopUp(){await wait();return {canBuy:true,bought:0}}
export async function listCallTimePacks(){await wait();return [{slug:'call_hour',name:'Call time top-up',seconds:3600,price_cents:300,currency:'USD',max_quantity:20}]}
export async function myCallTimeTopUp(){await wait();return {canBuy:!q().noCalls,boughtSeconds:0}}
export async function checkoutInfo(input){await wait();q().calls.push(['checkoutInfo',input.data]);return {ok:true,environment:'sandbox',currentPlan:q().paying&&input.data.kind==='plan'?'uzyra':null}}
export async function startCheckout(input){await wait();q().calls.push(['startCheckout',input.data]);sessionStorage.setItem('qaStarted',JSON.stringify(input.data));return {ok:true,url:'/dodo-fixture'}}
export async function switchMyPlan(input){await wait();q().calls.push(['switchMyPlan',input.data]);return input.data.planSlug==='uzyra'?{ok:true,done:false,dueTodayCents:0,currency:'USD',samePlan:true}:{ok:true,done:!input.data.preview,dueTodayCents:350,currency:'USD'}}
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
for (const token of (
  await readFile(resolve(root, "src/components/checkout/CheckoutDesign.tsx"), "utf8")
).match(/[\w!:/.[\]#%(),+-]+/g) ?? [])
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
  console.log("Offline checkout preview: " + origin + "/checkout?plan=uzyra");
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

async function shot(page, name) {
  await page.screenshot({ path: resolve(out, `${engine}-${name}.png`), fullPage: true });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await page.screenshot({ type: "jpeg", quality: 62, fullPage: true });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}

try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [],
      remote = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    const noSidewaysOn = async (p, what) =>
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${engine} ${width} ${what} sideways scroll`,
      );
    const noSideways = async (what) =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${engine} ${width} ${what} sideways scroll`,
      );

    // A plan: the order, then the button to Dodo's page, in test mode.
    await page.goto(origin + "/checkout?plan=uzyra_plus");
    const pay = page.getByRole("button", { name: "Continue to secure payment" });
    await pay.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    assert.match(await page.locator(".co-redirect-note").innerText(), /Test mode/);
    assert.match(await page.locator(".co-powered").innerText(), /Dodo Payments/);
    assert.equal(await page.getByText(/Paddle/).count(), 0, "no Paddle left on the page");
    await noSideways("plan");
    await shot(page, `${width}-plan`);
    // A promotion code goes with the learner to Dodo's page.
    // On phones the order's lines fold behind "Details".
    const addCode = page.getByRole("button", { name: "Add promotion code" });
    if (!(await addCode.isVisible())) await page.getByRole("button", { name: "Details" }).click();
    await addCode.click();
    await page.getByRole("textbox", { name: "Promotion code" }).fill("welcome10");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.getByText("Code WELCOME10 will be applied on the payment page.").waitFor();
    await pay.click();
    await page.waitForURL(/\/dodo-fixture$/);
    assert.deepEqual(JSON.parse(await page.evaluate(() => sessionStorage.getItem("qaStarted"))), {
      kind: "plan",
      slug: "uzyra_plus",
      quantity: 1,
      email: "learner@example.com",
      discountCode: "WELCOME10",
    });
    await page.close();

    // An Emith top-up: four steps of 250 requests.
    const page3 = await browser.newPage({ viewport: { width, height: 900 } });
    page3.on("pageerror", (error) => errors.push(error.message));
    page3.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await page3.goto(origin + "/checkout?pack=emith_250&qty=4");
    await page3.getByRole("button", { name: "Continue to secure payment" }).waitFor();
    await page3.evaluate(() => document.fonts.ready);
    await page3.waitForTimeout(400);
    await shot(page3, `${width}-topup`);
    await page3.getByRole("button", { name: "Continue to secure payment" }).click();
    await page3.waitForURL(/\/dodo-fixture$/);
    assert.deepEqual(JSON.parse(await page3.evaluate(() => sessionStorage.getItem("qaStarted"))), {
      kind: "pack",
      slug: "emith_250",
      quantity: 4,
      email: "learner@example.com",
    });
    await page3.close();

    // Extra call time: three hours, $9, sent to Dodo as three steps of the hour.
    const page5 = await browser.newPage({ viewport: { width, height: 900 } });
    page5.on("pageerror", (error) => errors.push(error.message));
    page5.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await page5.goto(origin + "/checkout?time=call_hour&qty=3");
    await page5.getByRole("button", { name: "Continue to secure payment" }).waitFor();
    await page5.getByRole("heading", { level: 1, name: "Add call time" }).waitFor();
    // On phones the order's details are folded under "Details".
    const fold = page5.getByRole("button", { name: "Details" });
    if (await fold.isVisible()) await fold.click();
    await page5.getByText("3 hours of calls").waitFor();
    assert.match(await page5.locator(".co-price-num").innerText(), /\$9\.00/);
    await page5.evaluate(() => document.fonts.ready);
    await page5.waitForTimeout(400);
    await noSidewaysOn(page5, "call time");
    await shot(page5, `${width}-calltime`);
    await page5.getByRole("button", { name: "1 hour more" }).click();
    await page5.getByText("4 hours of calls").waitFor();
    await page5.getByRole("button", { name: "Continue to secure payment" }).click();
    await page5.waitForURL(/\/dodo-fixture$/);
    assert.deepEqual(JSON.parse(await page5.evaluate(() => sessionStorage.getItem("qaStarted"))), {
      kind: "time",
      slug: "call_hour",
      quantity: 4,
      email: "learner@example.com",
    });
    await page5.close();

    // A learner whose plan has no calls (Books Reader, Uzywa Lite): told why, and cannot pay.
    const page6 = await browser.newPage({ viewport: { width, height: 900 } });
    page6.on("pageerror", (error) => errors.push(error.message));
    await page6.goto(origin + "/checkout?time=call_hour&nocalls=1");
    await page6.getByText("Extra call time is for plans with calls.").waitFor();
    await page6.waitForTimeout(300);
    assert.equal(
      await page6.getByRole("button", { name: "Continue to secure payment" }).count(),
      0,
    );
    await shot(page6, `${width}-calltime-nocalls`);
    await page6.close();

    // A learner who already pays: the plan changes instead of a second subscription.
    const page4 = await browser.newPage({ viewport: { width, height: 900 } });
    page4.on("pageerror", (error) => errors.push(error.message));
    await page4.goto(origin + "/checkout?plan=uzyra_pro&paying=1");
    await page4.getByRole("heading", { name: "Change your plan" }).waitFor();
    await page4.getByText("Due today: $3.50").waitFor();
    assert.equal(
      await page4.getByRole("button", { name: "Continue to secure payment" }).count(),
      0,
    );
    await page4.waitForTimeout(300);
    await shot(page4, `${width}-switch`);
    await page4.close();

    assert.deepEqual(errors, [], `${engine} ${width} page errors`);
    assert.deepEqual(remote, [], `${engine} ${width} remote requests`);
  }
  console.log(`Checkout preview checked in ${engine}; screenshots in output/checkout-preview.`);
} finally {
  await browser.close();
  server.close();
}
