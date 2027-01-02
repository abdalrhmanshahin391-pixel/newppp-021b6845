// The checkout page with Dodo Payments, offline: the real CheckoutDesign with sample plans, the
// Emith top-up and extra call time. Sign-in and the server calls are fixtures; nothing reaches the network or Dodo.
// Checks that the order opens in test mode with Dodo's payment form inside the white half (a
// stand-in for Dodo's frame here, drawn by the fixture: the real form only loads with a real Dodo
// session), that the page asks the server for a Dodo checkout with the right item, quantity and
// code and loads it inline, that the totals the form reports (tax, discount) show in the summary,
// that a form that cannot load leaves "Continue to secure payment" to Dodo's own page, and that a
// paying learner sees "Change your plan" instead.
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
window.qaData={plans:${JSON.stringify(PLANS)},paying:params.get('paying')==='1',noCalls:params.get('nocalls')==='1',free:params.get('free')==='1',noFrame:params.get('noframe')==='1',calls:[]};
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <QueryClientProvider client={client}><Outlet/></QueryClientProvider>});
const checkout=createRoute({getParentRoute:()=>rootRoute,path:'/checkout',validateSearch:(s)=>s,component:()=>{const s=new URLSearchParams(location.search);return <CheckoutDesign slug={s.get('plan')||''} pack={s.get('pack')||''} time={s.get('time')||''} book={s.get('book')||''} qty={Number(s.get('qty')||1)}/>}});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([checkout,stub('/'),stub('/pricing'),stub('/login'),stub('/settings'),stub('/terms'),stub('/privacy-policy'),stub('/refund-policy'),stub('/contact'),stub('/dodo-fixture'),stub('/books')])});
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
          {
            filter:
              /(^@tanstack\/react-start$|^dodopayments-checkout$|[\\/]useBookStore$|[\\/]useAuth$|\.functions$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          // Dodo's checkout script, offline: records what the page asks for and draws a labelled
          // stand-in for Dodo's form, then reports what Dodo's form reports (opened, totals).
          if (path === "dodopayments-checkout")
            return {
              contents: `
let cfg=null,open=false;
export const DodoPayments={
  Initialize(c){cfg=c;window.qaData.calls.push(['Initialize',{mode:c.mode,displayType:c.displayType}])},
  Checkout:{
    open(o){
      window.qaData.calls.push(['open',o]);
      if(window.qaData.noFrame) throw new Error('offline');
      const box=document.getElementById(o.elementId);
      box.innerHTML='<div class="qa-dodo"><p class="qa-dodo-tag">Dodo Payments form (stand-in in this offline preview)</p><label>Email<span>learner@example.com</span></label><label>Card information<span>1234 1234 1234 1234</span><span class="qa-row"><span>MM / YY</span><span>CVC</span></span></label><label>Country<span>Jordan</span></label><button type="button">'+(o.options&&o.options.payButtonText||'Pay')+'</button></div>';
      open=true;
      const code=(o.checkoutUrl.match(/code=([A-Z0-9_-]+)/)||[])[1];
      const sub=Number((o.checkoutUrl.match(/cents=(\\d+)/)||[])[1]||0);
      const discount=code?Math.round(sub*0.1):0;
      setTimeout(()=>{cfg.onEvent({event_type:'checkout.opened'});cfg.onEvent({event_type:'checkout.breakdown',data:{message:{subTotal:sub,discount,tax:0,total:sub-discount,finalTotal:sub-discount,currency:'USD',finalTotalCurrency:'USD'}}})},30);
    },
    isOpen(){return open},
    close(){open=false},
  },
};`,
            };
          // Two of our books: one for sale at a sample price, one already bought.
          if (path.endsWith("useBookStore"))
            return {
              contents: `
const row=(slug,title,alt)=>({title,alt_title:alt,level:'A2',pages:71,cover_path:'/book-covers/'+slug+'.webp'});
const items=[
  {offer:{slug:'woerter_alltag',bookId:'b1',priceCents:900,currency:'USD',locked:true,owned:false},row:row('de-woerter-alltag','Wörter für jeden Tag','معاني الحياة اليومية بالألماني')},
  {offer:{slug:'woerter_arbeit',bookId:'b2',priceCents:900,currency:'USD',locked:true,owned:true},row:row('de-woerter-arbeit','Wörter für die Arbeit','معاني الشغل والعمل بالألماني')},
];
export const useBookStore=()=>({loading:false,items,refetch(){}});`,
            };
          if (path.endsWith("useAuth"))
            return {
              contents: `export function useAuth(){return {user:{id:'u1',email:'learner@example.com'},profile:null,loading:false,isAdmin:false}}`,
            };
          return {
            contents: `
const wait=()=>new Promise(r=>setTimeout(r,20));
const q=()=>window.qaData;
export async function listPlans(){await wait();return structuredClone(q().plans)}
export async function listEmithPacks(){await wait();return [[250,200],[500,300],[1000,500],[2000,800]].map(([n,c])=>({slug:'emith_pack_'+n,name:'Emith top-up',requests:n,price_cents:c+50,fee_cents:50,currency:'USD',max_quantity:1}))}
export async function myEmithTopUp(){await wait();return {canBuy:!q().free,bought:0}}
export async function listCallTimePacks(){await wait();return [{slug:'call_hour',name:'Call time top-up',seconds:3600,price_cents:300,currency:'USD',max_quantity:20}]}
export async function myCallTimeTopUp(){await wait();return {canBuy:!q().noCalls,boughtSeconds:0}}
export async function checkoutInfo(input){await wait();q().calls.push(['checkoutInfo',input.data]);return {ok:true,environment:'sandbox',currentPlan:q().paying&&input.data.kind==='plan'?'uzyra':null}}
const pack={emith_pack_250:250,emith_pack_500:350,emith_pack_1000:550,emith_pack_2000:850};
const price=(d)=>d.kind==='pack'?pack[d.slug]*d.quantity:d.kind==='plan'?(q().plans.find(p=>p.slug===d.slug)||{price_cents:0}).price_cents:d.kind==='book'?900:300*d.quantity;
export async function startCheckout(input){await wait();q().calls.push(['startCheckout',input.data]);sessionStorage.setItem('qaStarted',JSON.stringify(input.data));return {ok:true,mode:'test',url:'/dodo-fixture?cents='+price(input.data)+(input.data.discountCode?'&code='+input.data.discountCode:'')}}
export async function adminSendOneToDodo(input){await wait();q().calls.push(['adminSendOneToDodo',input.data]);return {sync:{done:['created'],failed:[]}}}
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
  if (/^\/(fonts|media|book-covers)\//.test(url.pathname)) {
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
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><style>.qa-dodo{display:grid;gap:14px;padding:18px;border:1px dashed #a1a1aa;border-radius:10px;font:15px/1.4 sans-serif;color:#121212}.qa-dodo-tag{margin:0;color:#6b6b73;font-size:12px}.qa-dodo label{display:grid;gap:6px;color:#6b6b73;font-size:13px}.qa-dodo label>span{padding:13px 14px;border:1px solid #e4e4e7;border-radius:10px;background:#f6f6f7;color:#a1a1aa;font-size:15px}.qa-dodo .qa-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0!important;border:0!important;background:none!important}.qa-dodo .qa-row span{padding:13px 14px;border:1px solid #e4e4e7;border-radius:10px;background:#f6f6f7}.qa-dodo button{height:50px;border:0;border-radius:10px;background:#121212;color:#fff;font-size:16px}</style></head><body style="margin:0"><div id="app"></div><script src="/client.js"></script></body></html>',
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

    const lastCall = (p, name) =>
      p.evaluate((n) => window.qaData.calls.filter((c) => c[0] === n).at(-1)?.[1] ?? null, name);
    const formShown = (p) => p.locator('#co-dodo[data-state="open"] .qa-dodo').waitFor();

    // A plan: the order, then Dodo's form inside the page, in test mode.
    await page.goto(origin + "/checkout?plan=uzyra_plus");
    await formShown(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    assert.match(await page.locator(".co-agree").innerText(), /Test mode/);
    assert.match(await page.locator(".co-powered").innerText(), /Dodo Payments/);
    assert.equal(await page.getByText(/Paddle/).count(), 0, "no Paddle left on the page");
    assert.deepEqual(await lastCall(page, "Initialize"), { mode: "test", displayType: "inline" });
    const opened = await lastCall(page, "open");
    assert.equal(opened.elementId, "co-dodo");
    assert.equal(opened.options.payButtonText, "Subscribe");
    assert.deepEqual(await lastCall(page, "startCheckout"), {
      kind: "plan",
      slug: "uzyra_plus",
      quantity: 1,
    });
    assert.equal(
      await page.getByRole("button", { name: "Continue to secure payment" }).count(),
      0,
      "no button to Dodo's own page while the form shows",
    );
    await noSideways("plan");
    await shot(page, `${width}-plan`);
    // The totals Dodo's form works out show in the summary.
    // On phones the order's lines fold behind "Details".
    const addCode = page.getByRole("button", { name: "Add promotion code" });
    if (!(await addCode.isVisible())) await page.getByRole("button", { name: "Details" }).click();
    assert.match(await page.locator(".co-total").first().innerText(), /\$30\.00/);
    // A promotion code opens the form again with the code, and the discount shows.
    await addCode.click();
    await page.getByRole("textbox", { name: "Promotion code" }).fill("welcome10");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.getByText("Code WELCOME10 is applied.").waitFor();
    await page.getByText("−$3.00").first().waitFor();
    assert.match(await page.locator(".co-total").first().innerText(), /\$27\.00/);
    assert.deepEqual(await lastCall(page, "startCheckout"), {
      kind: "plan",
      slug: "uzyra_plus",
      quantity: 1,
      discountCode: "WELCOME10",
    });
    await page.close();

    // When the form cannot load, the same checkout opens as Dodo's own page instead.
    const page2 = await browser.newPage({ viewport: { width, height: 900 } });
    page2.on("pageerror", (error) => errors.push(error.message));
    await page2.goto(origin + "/checkout?plan=uzyra&noframe=1");
    const pay = page2.getByRole("button", { name: "Continue to secure payment" });
    await pay.waitFor();
    await page2.getByText("The payment form did not load here.").waitFor();
    await shot(page2, `${width}-plan-fallback`);
    await pay.click();
    await page2.waitForURL(/\/dodo-fixture\?cents=2300$/);
    await page2.close();

    // An Emith top-up: the pack from the pricing page, then another one picked here.
    const page3 = await browser.newPage({ viewport: { width, height: 900 } });
    page3.on("pageerror", (error) => errors.push(error.message));
    page3.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await page3.goto(origin + "/checkout?pack=emith_pack_500");
    await formShown(page3);
    await page3.evaluate(() => document.fonts.ready);
    await page3.waitForTimeout(400);
    await noSidewaysOn(page3, "top-up");
    await shot(page3, `${width}-topup`);
    assert.deepEqual(await lastCall(page3, "startCheckout"), {
      kind: "pack",
      slug: "emith_pack_500",
      quantity: 1,
    });
    assert.equal((await lastCall(page3, "open")).options.payButtonText, "Pay");
    assert.match(await page3.locator(".co-price-num").innerText(), /\$3\.50/);
    // The fee is told before paying, also on a phone where the details are folded.
    assert.ok(await page3.getByText("The price includes a $0.50 service fee.").isVisible());
    // All four show without opening "Details", also on a phone; picking one opens its own checkout.
    assert.equal(await page3.getByRole("radio").count(), 4);
    for (const [name, slug, price] of [
      ["250 requests for $2.50", "emith_pack_250", "$2.50"],
      ["1,000 requests for $5.50", "emith_pack_1000", "$5.50"],
      ["2,000 requests for $8.50", "emith_pack_2000", "$8.50"],
    ]) {
      await page3.getByRole("radio", { name, exact: true }).click();
      await page3.waitForFunction(
        (s) => window.qaData.calls.some((c) => c[0] === "startCheckout" && c[1].slug === s),
        slug,
      );
      await formShown(page3);
      assert.deepEqual(await lastCall(page3, "startCheckout"), { kind: "pack", slug, quantity: 1 });
      assert.equal(await page3.locator(".co-price-num").innerText(), price);
      const folded = page3.getByRole("button", { name: "Details", expanded: false });
      if (await folded.isVisible()) await folded.click();
      await page3.waitForFunction(
        (p) => document.querySelector(".co-total")?.textContent?.includes(p),
        price,
      );
      // The service fee has a line of its own, and the pack's own price is beside its name.
      assert.equal(await page3.locator(".co-line").first().innerText(), "Service fee\n$0.50");
      assert.equal(
        await page3.locator(".co-item-price").innerText(),
        `$${(Number(price.slice(1)) - 0.5).toFixed(2)}`,
      );
    }
    // An old link (250 a step) opens on the nearest of today's packs, one of it.
    await page3.goto(origin + "/checkout?pack=emith_250&qty=4");
    await formShown(page3);
    assert.deepEqual(await lastCall(page3, "startCheckout"), {
      kind: "pack",
      slug: "emith_pack_1000",
      quantity: 1,
    });
    await page3.close();

    // One of our own books: its cover and price, one copy; a book already bought is not sold again.
    const bookPage = await browser.newPage({ viewport: { width, height: 900 } });
    bookPage.on("pageerror", (error) => errors.push(error.message));
    bookPage.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await bookPage.goto(origin + "/checkout?book=woerter_alltag");
    await formShown(bookPage);
    await bookPage.getByRole("heading", { level: 1, name: "Buy the book" }).waitFor();
    const more = bookPage.getByRole("button", { name: "Details" });
    if (await more.isVisible()) await more.click();
    await bookPage.getByText("Wörter für jeden Tag").waitFor();
    assert.match(await bookPage.locator(".co-price-num").innerText(), /\$9\.00/);
    assert.deepEqual(await lastCall(bookPage, "startCheckout"), {
      kind: "book",
      slug: "woerter_alltag",
      quantity: 1,
    });
    await bookPage.evaluate(() => document.fonts.ready);
    await bookPage.waitForTimeout(400);
    await noSidewaysOn(bookPage, "book");
    await shot(bookPage, `${width}-book`);
    await bookPage.goto(origin + "/checkout?book=woerter_arbeit");
    await bookPage.getByText("This book is already yours.").waitFor();
    assert.equal(
      await lastCall(bookPage, "startCheckout"),
      null,
      "a bought book opens no checkout",
    );
    await bookPage.close();

    // Extra call time: three hours, $9, sent to Dodo as three steps of the hour.
    const page5 = await browser.newPage({ viewport: { width, height: 900 } });
    page5.on("pageerror", (error) => errors.push(error.message));
    page5.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await page5.goto(origin + "/checkout?time=call_hour&qty=3");
    await formShown(page5);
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
    // The form opens again for four hours.
    await page5.waitForFunction(() =>
      window.qaData.calls.some((c) => c[0] === "startCheckout" && c[1].quantity === 4),
    );
    await formShown(page5);
    assert.deepEqual(await lastCall(page5, "startCheckout"), {
      kind: "time",
      slug: "call_hour",
      quantity: 4,
    });
    await page5.close();

    // A learner whose plan has no calls (Books Reader, Uzywa Lite): told why, and cannot pay.
    const page6 = await browser.newPage({ viewport: { width, height: 900 } });
    page6.on("pageerror", (error) => errors.push(error.message));
    await page6.goto(origin + "/checkout?time=call_hour&nocalls=1");
    await page6.getByRole("heading", { name: "Extra call time is for plans with calls" }).waitFor();
    await page6.waitForTimeout(300);
    assert.equal(
      await page6.getByRole("button", { name: "Continue to secure payment" }).count(),
      0,
    );
    assert.equal(await lastCall(page6, "startCheckout"), null, "no checkout is opened");
    assert.equal(await page6.locator("#co-dodo").isVisible(), false);
    await shot(page6, `${width}-calltime-nocalls`);
    await page6.close();

    // A learner on the free plan who opens an Emith top-up link: no form, only the way to a plan.
    const page7 = await browser.newPage({ viewport: { width, height: 900 } });
    page7.on("pageerror", (error) => errors.push(error.message));
    await page7.goto(origin + "/checkout?pack=emith_pack_250&free=1");
    await page7.getByRole("heading", { name: "Top-ups are for subscribers" }).waitFor();
    await page7.waitForTimeout(300);
    assert.equal(
      await page7.getByRole("button", { name: "Continue to secure payment" }).count(),
      0,
    );
    assert.ok(await page7.getByRole("link", { name: "See the plans" }).isVisible());
    assert.equal(await lastCall(page7, "startCheckout"), null, "no checkout is opened");
    assert.equal(await page7.locator("#co-dodo").isVisible(), false);
    await shot(page7, `${width}-emith-free`);
    await page7.close();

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
    assert.equal(await lastCall(page4, "startCheckout"), null, "no second subscription");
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
