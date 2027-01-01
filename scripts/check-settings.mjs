// Actual Settings routes/components. Auth, storage and provider calls use explicit offline fixtures.
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/settings-preview");
await mkdir(out, { recursive: true });
const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {LanguageProvider} from './src/components/LanguageProvider';
import {Route as Settings} from './src/routes/settings';
import {Route as Profile} from './src/routes/profile';
import {Route as MyPlan} from './src/routes/my-plan';
const params=new URLSearchParams(location.search), lang=params.get('lang')==='ar'?'ar':'en', scenario=params.get('scenario');
const user={id:'11111111-1111-4111-8111-111111111111',email:'laith@example.com',user_metadata:{},app_metadata:{provider:'email',providers:['email']}};
const profile={id:user.id,full_name:scenario==='long'?'Laith اسم طويل '.repeat(20):'Laith Ahmad',username:'laith',phone:'+962790000000',email:user.email,bio:'Learning English and German.',avatar_url:null};
const plan={id:'plan',name:scenario==='long'?'Student membership '.repeat(24):'Student Plus',price_cents:1200,billing_kind:'monthly',rich_cards:true,todo_full:true,feature_lecture_qgen:true,feature_archive_qgen:true,feature_all_in_one:true,max_flashcards:100,max_summaries:0,max_ai_questions:100,max_archive_questions:null,max_all_in_one_lectures:20};
window.qaData={user,profile,signedOut:scenario==='signedout',delay:scenario==='loading'?1200:40,fail:scenario==='error'?['myPlanUsage','getMySubscription','getMySavedPaymentMethods','listMyInvoices']:[],calls:[],authCalls:0,saveFailed:false,billingFailure:null,plan:{plan,usage:{flashcards:40,summaries:0,ai_questions:12,archive_questions:5,all_in_one_lectures:3,todo_tasks:0,calendar_items:0,all_in_one_questions:0,groups:0},grants:{flashcards:20},offer_name:'Extra study credits',offer_expires_at:'2030-12-01T00:00:00Z'},subscription:{id:'sub-row',user_id:user.id,paddle_subscription_id:'sub_fixture',paddle_customer_id:'cus_fixture',status:'active',current_period_end:'2030-12-01T00:00:00Z',cancel_at_period_end:false},cards:[{id:'22222222-2222-4222-8222-222222222222',user_id:user.id,card_brand:'visa',card_last4:'4242',card_exp_month:12,card_exp_year:2030}],invoices:[{id:'pay_fixture2',date:'2030-11-01T00:00:00Z',status:'paid',totalCents:2300,currency:'USD',invoiceNumber:'2030-1001',description:'Uzywa monthly'},{id:'pay_fixture1',date:'2030-10-01T00:00:00Z',status:'refunded',totalCents:2300,currency:'USD',invoiceNumber:'2030-0901',description:'Uzywa monthly'}]};
if(scenario==='free'){window.qaData.subscription=null;window.qaData.cards=[];window.qaData.invoices=[];plan.name='Free';plan.price_cents=0;window.qaData.plan.offer_name=null;}
if(scenario==='oauth')user.app_metadata={provider:'google',providers:['google']};
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <LanguageProvider initialLang={lang}><QueryClientProvider client={client}><Outlet/></QueryClientProvider></LanguageProvider>});
const settings=Settings.update({id:'/settings',path:'/settings',getParentRoute:()=>rootRoute});
const profileRoute=Profile.update({id:'/profile',path:'/profile',getParentRoute:()=>rootRoute});
const planRoute=MyPlan.update({id:'/my-plan',path:'/my-plan',getParentRoute:()=>rootRoute});
const home=createRoute({getParentRoute:()=>rootRoute,path:'/',component:()=> <h1>Preview home</h1>});
const login=createRoute({getParentRoute:()=>rootRoute,path:'/login',component:()=> <h1>Preview sign in</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([settings,profileRoute,planRoute,home,login])});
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
  external: ["/fonts/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-settings-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|[\\/]useLearningLanguage$|[\\/]useAuth$|[\\/]useSiteSettings$|[\\/]SiteHeader$|[\\/]avatars$|[\\/]robot-check-key$|[\\/]legacy-client$|\.functions$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        // The site is always in English; ?lang=ar shows the Arabic words, right to left.
        b.onLoad({ filter: /[\\/]lib[\\/]ui-language\.ts$/ }, async ({ path }) => ({
          loader: "ts",
          contents: (await readFile(path, "utf8")).replace(
            'SITE_LANGUAGE: UiLanguage = "en"',
            'SITE_LANGUAGE: UiLanguage = new URLSearchParams(location.search).get("lang") === "ar" ? "ar" : "en"',
          ),
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          // The languages a learner can pick, as an admin keeps them in the database.
          if (path.endsWith("useLearningLanguage"))
            return {
              resolveDir: root,
              contents: `import {useState} from 'react';
const row=(code,name_en,name_native,name_ar,flag_country,sort)=>({code,name_en,name_native,name_ar,flag_country,sort,direction:'ltr',speech_code:code,voice_enabled:true,enabled:true});
const all=[row('en','English','English','الإنجليزية','gb',10),row('de','German','Deutsch','الألمانية','de',20),row('es','Spanish','Español','الإسبانية','es',30),row('fr','French','Français','الفرنسية','fr',40),row('hy','Armenian','Հայերեն','الأرمنية','am',50),row('ja','Japanese','日本語','اليابانية','jp',60),row('ko','Korean','한국어','الكورية','kr',70)];
export const VOICE_SESSION_ERROR='voice-session-active';export const LANGUAGES_QUERY_KEY=['learning-languages'];
export const useLearningLanguage=()=>{const [code,set]=useState('de');const [error,setError]=useState(null);return {code,language:all.find(one=>one.code===code)??null,languages:all,pending:null,error,ready:true,setLanguage:async next=>{if(window.qaData.inCall){setError(VOICE_SESSION_ERROR);return false}setError(null);set(next);(window.qaData.learns??=[]).push(next);return true}}};`,
            };
          if (path.endsWith("useAuth"))
            return {
              contents: `export function useAuth(){const q=window.qaData;return {user:q.signedOut?null:q.user,profile:q.signedOut?null:q.profile,loading:false,isRealAdmin:false,isGolden:false,isCommittee:false}};export const refreshAuthProfile=async()=>{};`,
            };
          // Any key will do: the page that needs one brings its own stand-in for Cloudflare.
          if (path.endsWith("robot-check-key"))
            return { contents: "export const ROBOT_CHECK_SITE_KEY='settings-key';" };
          if (path.endsWith("useSiteSettings"))
            return { contents: "export const useSiteSettings=()=>({offers_page_enabled:true});" };
          if (path.endsWith("SiteHeader"))
            return {
              loader: "tsx",
              resolveDir: root,
              contents: `import React from 'react';export function SiteHeader(){return <header className="qa-settings-header"><strong>UZYWA</strong><span>Offline design preview</span></header>}`,
            };
          if (path.endsWith("avatars"))
            return {
              contents: `export const useAvatarUrl=path=>path?'/avatar.svg':null;export const uploadAvatar=async()=> 'fixture/avatar.png';export const removeAvatar=async()=>{};`,
            };
          if (path.endsWith("legacy-client"))
            return {
              contents: `export const supabase={from(){let field,value,payload;const chain={select(){return chain},eq(f,v){field=f;value=v;return chain},neq(){return chain},maybeSingle:async()=>({data:field==='username'&&value==='taken'?{id:'someone-else'}:null,error:null}),upsert:async data=>{if(window.qaData.saveFailed)return {error:{message:'offline failure'}};window.qaData.profile={...window.qaData.profile,...data};return {error:null}},update(data){payload=data;return chain},single:async()=>{window.qaData.profile={...window.qaData.profile,...payload};return {data:{id:window.qaData.user.id},error:null}}};return chain},auth:{resetPasswordForEmail:async(email,options)=>{(window.qaData.resetCalls||(window.qaData.resetCalls=[])).push({email,redirectTo:options&&options.redirectTo,captchaToken:options&&options.captchaToken});return {error:null}},updateUser:async data=>{window.qaData.authCalls++;return data.current_password==='wrong'?{error:{message:'current password incorrect'}}:{error:null}}}};`,
            };
          const names = [
            "myPlanUsage",
            "getMySubscription",
            "getMySavedPaymentMethods",
            "cancelSubscription",
            "removeSavedPaymentMethod",
            "createCustomerPortalSession",
            "myFreeTalkBudget",
            "myEmithRequests",
            "listEmithPacks",
            "listMyInvoices",
            "getMyInvoiceUrl",
            "resumeSubscription",
            "startCardUpdate",
            "myEmithTopUp",
            "listCallTimePacks",
            "myCallTimeTopUp",
            "listPlans",
          ];
          return {
            contents: names
              .map(
                (name) =>
                  `export async function ${name}(input){const q=window.qaData;q.calls.push('${name}');await new Promise(r=>setTimeout(r,q.delay));if(q.fail.includes('${name}'))throw Error('Offline fixture failure');if('${name}'==='myPlanUsage')return structuredClone(q.plan);if('${name}'==='getMySubscription')return structuredClone(q.subscription);if('${name}'==='getMySavedPaymentMethods')return structuredClone(q.cards);if('${name}'==='createCustomerPortalSession')return {url:'/portal-fixture'};if('${name}'==='listMyInvoices')return structuredClone(q.invoices);if('${name}'==='getMyInvoiceUrl')return {url:'/invoice-fixture'};if('${name}'==='startCardUpdate')return {url:'/card-fixture'};if('${name}'==='resumeSubscription'){if(q.subscription)q.subscription.cancel_at_period_end=false;return {ok:true}}if('${name}'==='myFreeTalkBudget')return {enabled:true,unlimited:false,plan:'uzyra',limitSeconds:1800,availableSeconds:1500,remainingSeconds:1500,period:'2030-11-30',resetsAt:'2030-12-01T00:00:00Z',serverNow:'2030-11-30T12:00:00Z',activeSessionId:null,activeDeadline:null};if('${name}'==='myEmithRequests')return {unlimited:false,plan:'uzyra',used:120,limit:1000,left:880,period:'2030-11',resetsAt:'2030-12-01T00:00:00Z'};if('${name}'==='listEmithPacks')return [[250,200],[500,300],[1000,500],[2000,800]].map(([n,c])=>({slug:'emith_pack_'+n,name:'Emith top-up',requests:n,price_cents:c+50,fee_cents:50,currency:'USD',max_quantity:1}));if('${name}'==='myEmithTopUp')return {canBuy:(q.plan.plan.price_cents||0)>0,bought:0};if('${name}'==='listCallTimePacks'||'${name}'==='listPlans')return [];if('${name}'==='myCallTimeTopUp')return {canBuy:false,boughtSeconds:0};if(q.billingFailure)return {ok:false,code:q.billingFailure,renewalStopped:false,cardRemoved:false};if(q.subscription)q.subscription.cancel_at_period_end=true;if('${name}'==='removeSavedPaymentMethod'){q.lastRemoveInput=input.data;q.cards=q.cards.filter(c=>c.id!==input.data.cardId);return {ok:true,renewalStopped:!!q.subscription,cardRemoved:true}}return {ok:true,renewalStopped:true,cardRemoved:false}}`,
              )
              .join("\n"),
          };
        });
      },
    },
  ],
});
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const candidates = new Set();
for (const folder of ["src/components/settings", "src/components/language"])
  for (const name of await readdir(resolve(root, folder)))
    if (name.endsWith(".tsx"))
      for (const token of (await readFile(resolve(root, folder, name), "utf8")).match(
        /[\w!:/.[\]#%(),+-]+/g,
      ) ?? [])
        candidates.add(token);
const css =
  compiler.build([...candidates]) +
  bundle.outputFiles.find((file) => file.path.endsWith(".css")).text +
  ".qa-settings-header{position:fixed;inset:0 0 auto;z-index:20;height:60px;display:flex;align-items:center;justify-content:space-between;padding:0 32px;background:#121117;color:#f2f2f5;font:14px Figtree,sans-serif}.qa-settings-header strong{letter-spacing:.2em}.qa-settings-header span{font-size:12px}";
if (process.argv.includes("--print-bundle")) {
  const { gzipSync } = await import("node:zlib");
  for (const [name, text] of [
    ["js", bundle.outputFiles.find((f) => f.path.endsWith(".js")).text],
    ["css", css],
  ])
    for (const part of gzipSync(text)
      .toString("base64")
      .match(/.{1,60000}/g))
      process.stdout.write(`BUNDLE ${name} ${part}\n`);
  await new Promise((done) => process.stdout.write("", done));
  process.exit(0);
}
if (process.argv.includes("--build-only")) {
  console.log("Offline Settings bundle compiled.");
  process.exit(0);
}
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
  if (url.pathname === "/portal-fixture") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end("<h1>Offline payment portal</h1>");
  }
  if (url.pathname === "/avatar.svg") {
    res.setHeader("Content-Type", "image/svg+xml");
    return res.end(
      '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56"><rect width="56" height="56" fill="#e7eefd"/><text x="28" y="36" text-anchor="middle" fill="#121117" font-size="24">L</text></svg>',
    );
  }
  // The site's own Latin fonts: the stylesheet asks for them at /assets/fonts/ (src/assets/fonts).
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      const body = await readFile(resolve(root, "src/assets/fonts", name));
      res.setHeader("Content-Type", "font/woff2");
      return res.end(body);
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (
    url.pathname.startsWith("/flags/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname.startsWith("/images/")
  ) {
    const base = resolve(root, "public"),
      path = resolve(base, "." + url.pathname);
    if (!path.startsWith(base + sep)) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      const types = { ".woff2": "font/woff2", ".webp": "image/webp", ".svg": "image/svg+xml" };
      res.setHeader("Content-Type", types[extname(path)] ?? "image/png");
      return res.end(await readFile(path));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    '<!doctype html><html class="rita-app"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body><div id="app"></div><script src="/client.js"></script></body></html>',
  );
});
await new Promise((done) =>
  server.listen(process.argv.includes("--serve") ? 4179 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log("Offline Settings preview: " + origin + "/settings");
  await new Promise(() => {});
}
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const tabs = {
  account: ["Account", "الحساب"],
  languages: ["Languages", "اللغات"],
  plan: ["Plan", "الخطة"],
  billing: ["Billing", "الدفع"],
};
const findings = [];
const tab = (page, key, lang = "en") =>
  page.locator(".set-tabs a").filter({ hasText: tabs[key][lang === "ar" ? 1 : 0] });
async function open(page, key, lang = "en") {
  await tab(page, key, lang).click();
  await page
    .locator(`.set-tabs a[aria-current="page"]`, { hasText: tabs[key][lang === "ar" ? 1 : 0] })
    .waitFor();
  await page.waitForFunction(
    () => document.querySelectorAll(".set-groups .settings-loading").length === 0,
  );
}
/** A row by its bold name, and what it is set to. */
const row = (page, name) =>
  page.locator(".set-row").filter({ has: page.locator(".set-row-label", { hasText: name }) });
const valueOf = (page, name) => row(page, name).locator(".set-row-value").innerText();
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
async function screenshot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(out, engine + "-" + name + ".png"), fullPage: true });
  // Small copies of a few sections in the job log (PRINT_PREVIEW=1), for readers who can't
  // download the artifact.
  if (
    process.env.PRINT_PREVIEW &&
    /-(languages|window|plan|account|billing|reset-sent)$/.test(name) &&
    engine === "chromium"
  ) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60, fullPage: true });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
}
const SIZES = [
  ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true }],
  ["ipad", { viewport: { width: 1194, height: 834 }, hasTouch: true }],
  ["ipad-portrait", { viewport: { width: 834, height: 1194 }, hasTouch: true }],
  ["computer", { viewport: { width: 1440, height: 900 } }],
];
/** Every tab at one size: nothing wider than the screen, rows big enough to tap, nothing fetched. */
async function looks([size, view], lang) {
  const page = await browser.newPage({
    ...view,
    reducedMotion: "reduce",
    timezoneId: "Asia/Amman",
  });
  const tag = `${lang}-${size}`;
  const errors = [],
    remote = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (req) => {
    if (!req.url().startsWith(origin) && !req.url().startsWith("data:")) remote.push(req.url());
  });
  await page.goto(`${origin}/settings?section=account&lang=${lang}`);
  await page.locator(".set-row").first().waitFor();
  for (const key of Object.keys(tabs)) {
    await open(page, key, lang);
    const found = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth - innerWidth,
      dir: document.querySelector("main").getAttribute("dir"),
      small: [...document.querySelectorAll(".set-tabs a, .set-row:is(a, button), .set-row button")]
        .filter((node) => node.getBoundingClientRect().height < 44)
        .map((node) => node.textContent),
      cut: [...document.querySelectorAll(".set-row, .set-tabs a")]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.textContent),
    }));
    assert.ok(found.wide <= 1, `${engine} ${tag} ${key}: ${found.wide}px too wide`);
    assert.equal(found.dir, lang === "ar" ? "rtl" : "ltr");
    assert.deepEqual(found.small, [], `${tag} ${key}: too small to tap`);
    assert.deepEqual(found.cut, [], `${tag} ${key}: runs out of its row`);
    await screenshot(page, `${tag}-${key}`);
  }
  // The three languages, each with its window.
  await open(page, "languages", lang);
  for (const [at, name] of ["yours", "explains", "learning"].entries()) {
    await page.locator(".set-row").nth(at).click();
    const list = page.getByRole("dialog");
    await list.waitFor();
    const rows = await list.locator('[role="option"]').evaluateAll((all) =>
      all.map((node) => ({
        code: node.dataset.value,
        height: node.getBoundingClientRect().height,
      })),
    );
    assert.ok(
      rows.every((one) => one.height >= 56),
      `${tag} ${name}: rows to tap`,
    );
    assert.equal(await list.locator('[aria-selected="true"]').count(), 1, `${tag}: one is chosen`);
    const box = await list.boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.viewport.width, tag);
    assert.ok(box.y + box.height <= view.viewport.height + 1, `${tag} ${name}: inside the screen`);
    if (at < 2) assert.ok(rows.length > 130, `${tag}: every language`);
    await screenshot(page, `${tag}-${name}-window`);
    await page.keyboard.press("Escape");
    await list.waitFor({ state: "detached" });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(remote, [], "fixtures stay offline");
  findings.push({ tag, errors });
  await page.close();
}

async function languages() {
  const page = await browser.newPage({
    viewport: { width: 1194, height: 834 },
    reducedMotion: "reduce",
    timezoneId: "Asia/Amman",
  });
  await page.goto(origin + "/settings?section=languages");
  const list = page.getByRole("dialog");
  const first = () =>
    list
      .locator('[role="option"]')
      .evaluateAll((all) => all.slice(0, 3).map((node) => node.dataset.value));
  // The most common first; an Arabic speaker in Jordan sees the Jordanian flag.
  await row(page, "Your language").click();
  assert.deepEqual(await first(), ["ar", "en", "fr"]);
  assert.match(
    await list.locator('[data-value="ar"] img').getAttribute("src"),
    /\/flags\/round\/jo\.webp$/,
  );
  // One tap chooses, saves and closes, and the focus is back on the row.
  await list.locator('[data-value="tr"]').click();
  await list.waitFor({ state: "detached" });
  assert.equal(await valueOf(page, "Your language"), "Türkçe");
  assert.equal(await stored(page, "rita_learner_language"), "tr");
  assert.equal(await stored(page, "rita_explanation_language"), "tr");
  assert.equal(await valueOf(page, "Uzywa explains in"), "Türkçe");
  assert.ok(await page.evaluate(() => document.activeElement?.classList.contains("set-row")));
  // The explanation language is its own choice: any language, or as the learner speaks.
  await row(page, "Uzywa explains in").click();
  assert.equal((await first())[0], "automatic");
  // By the keyboard alone: type, arrows, Enter.
  const search = page.getByRole("combobox", { name: "Search languages" });
  const active = () =>
    page.evaluate(
      () =>
        document.getElementById(
          document.querySelector('[role="combobox"]').getAttribute("aria-activedescendant"),
        )?.dataset.value ?? null,
    );
  await search.fill("spansh");
  const before = await active();
  assert.match(before, /^es/);
  await search.press("ArrowDown");
  assert.notEqual(await active(), before);
  await search.press("ArrowUp");
  assert.equal(await active(), before);
  await search.fill("فرنسي");
  assert.equal(await active(), "fr");
  await search.press("Enter");
  await list.waitFor({ state: "detached" });
  assert.equal(await stored(page, "rita_explanation_language"), "fr");
  assert.equal(await stored(page, "rita_learner_language"), "tr", "the learner's own stays");
  // It opens at the language chosen, however far down it is; Escape changes nothing.
  await row(page, "Your language").click();
  await search.fill("Gàidhlig");
  await search.press("Enter");
  await list.waitFor({ state: "detached" });
  await row(page, "Your language").click();
  await list.locator('[data-value="gd"]').waitFor();
  const seen = await list.evaluate((box) => {
    const at = box.querySelector('[data-value="gd"]').getBoundingClientRect();
    const view = box.querySelector(".uz-lw-list").getBoundingClientRect();
    return at.top >= view.top && at.bottom <= view.bottom + 1;
  });
  assert.ok(seen, "the chosen language is in view");
  await search.fill("zzzz");
  await list.getByText(/No language found/).waitFor();
  await page.keyboard.press("Escape");
  await list.waitFor({ state: "detached" });
  assert.equal(await stored(page, "rita_learner_language"), "gd");
  // The language being learned: a short list, by the arrows; never the learner's own.
  await row(page, "Learning").click();
  assert.equal(await list.locator('[role="option"]').count(), 7);
  assert.equal(await page.getByRole("combobox").count(), 0, "seven languages need no search");
  await page.waitForFunction(() => document.activeElement?.dataset.value === "de");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await list.waitFor({ state: "detached" });
  assert.equal(await valueOf(page, "Learning"), "Español");
  assert.deepEqual(await page.evaluate(() => window.qaData.learns), ["es"]);
  await page.evaluate(() => (window.qaData.inCall = true));
  await row(page, "Learning").click();
  await list.locator('[data-value="fr"]').click();
  await page.getByRole("alert").filter({ hasText: "End your conversation" }).waitFor();
  assert.equal(await valueOf(page, "Learning"), "Español");
  await list.waitFor({ state: "detached" });
  await row(page, "Your language").click();
  await list.locator('[data-value="de"]').click();
  await list.waitFor({ state: "detached" });
  await page.reload();
  assert.equal(await valueOf(page, "Your language"), "Deutsch", "kept after a reload");
  await row(page, "Learning").click();
  await list.waitFor();
  assert.equal(await list.locator('[data-value="de"]').count(), 0, "nobody learns their own");
  await page.close();
}

async function account() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(origin + "/profile");
  await page.locator(".set-row").first().waitFor();
  assert.match(page.url(), /settings\?section=account/);
  const box = page.getByRole("dialog");
  const field = page.locator("#settings-field");
  const save = page.getByRole("button", { name: "Save", exact: true });
  // Each detail in its own window; nothing to save until something changes.
  for (const [name, value, column] of [
    ["Full name", "Laith A. Ahmad", "full_name"],
    ["Username", "laith.a", "username"],
    ["Phone number", "+962791111111", "phone"],
    ["About you", "أتعلّم الألمانية", "bio"],
  ]) {
    await row(page, name).click();
    assert.equal(await save.isDisabled(), true, name);
    await field.fill(value);
    // A tap outside does not throw away what was typed.
    await page.mouse.click(20, 700);
    assert.equal(await field.inputValue(), value);
    await save.click();
    await box.waitFor({ state: "detached" });
    await page.getByRole("status").filter({ hasText: "Your profile has been saved." }).waitFor();
    assert.equal(await valueOf(page, name), value);
    assert.equal(await page.evaluate((key) => window.qaData.profile[key], column), value);
  }
  const kept = await page.evaluate(() => window.qaData.profile);
  assert.deepEqual(
    [kept.full_name, kept.username, kept.phone, kept.bio],
    ["Laith A. Ahmad", "laith.a", "+962791111111", "أتعلّم الألمانية"],
    "changing one keeps the others",
  );
  await row(page, "Username").click();
  await field.fill("taken");
  await save.click();
  await page.getByRole("alert").filter({ hasText: "That username is already taken" }).waitFor();
  await page.keyboard.press("Escape");
  await box.waitFor({ state: "detached" });
  assert.equal(await valueOf(page, "Username"), "laith.a");
  await page.evaluate(() => (window.qaData.saveFailed = true));
  await row(page, "Full name").click();
  await field.fill("Not saved");
  await save.click();
  await page.getByRole("alert").filter({ hasText: "wasn’t saved" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await valueOf(page, "Full name"), "Laith A. Ahmad");

  // The password, in one window.
  await row(page, /^Password$/).click();
  const current = page.locator("#settings-current-password");
  const eye = page.locator(".settings-password").first().getByRole("button");
  await current.fill("fixture-current");
  await eye.click();
  assert.equal(await current.getAttribute("type"), "text");
  await eye.click();
  await page.locator("#settings-new-password").fill("fixture-password");
  await page.locator("#settings-confirm-password").fill("different-password");
  const change = box.getByRole("button", { name: "Change password", exact: true });
  await change.click();
  await page.getByRole("alert").filter({ hasText: "don’t match" }).waitFor();
  assert.equal(await page.evaluate(() => window.qaData.authCalls), 0);
  await page.locator("#settings-confirm-password").fill("fixture-password");
  await current.fill("wrong");
  await change.click();
  await page.getByRole("alert").filter({ hasText: "isn’t correct" }).waitFor();
  await current.fill("fixture-current");
  await change.click();
  await page.getByRole("status").filter({ hasText: "Your password has been changed." }).waitFor();
  await box.waitFor({ state: "detached" });
  await row(page, /^Password$/).click();
  assert.equal(await page.locator("#settings-new-password").inputValue(), "");
  await page.keyboard.press("Escape");

  // The robot check loads only when a reset link is asked for, and its token goes with the request.
  await page.route("https://challenges.cloudflare.com/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "window.turnstile={render:(box,o)=>(setTimeout(()=>o.callback('settings-token'),60),'w'),reset(){},remove(){}}",
    }),
  );
  assert.equal(await page.evaluate(() => "turnstile" in window), false);
  // Forgot your password? emails the account's own reset link and stays on Settings.
  await page.getByRole("button", { name: "Email me a link", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "We sent a reset link to" }).waitFor();
  assert.match(page.url(), /settings/);
  const resets = await page.evaluate(() => window.qaData.resetCalls);
  assert.equal(resets.length, 1);
  assert.equal(resets[0].email, "laith@example.com");
  assert.match(resets[0].redirectTo, /\/reset-password$/);
  assert.equal(resets[0].captchaToken, "settings-token");
  await screenshot(page, "en-1280-reset-sent");
  await page.close();
}

async function planAndBilling() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(origin + "/my-plan");
  await page.locator('.set-tabs a[aria-current="page"]', { hasText: "Plan" }).waitFor();
  assert.match(page.url(), /section=plan/);
  // The Emith top-up row names every pack with its price.
  await page
    .getByText(
      "250 for $2.50, 500 for $3.50, 1,000 for $5.50, 2,000 for $8.50 ($0.50 service fee included)",
    )
    .waitFor();
  await row(page, "Call time").getByText("00:25:00").waitFor();
  await row(page, "Emith requests").getByText("880 left").waitFor();
  await row(page, "Next renewal").getByText("1 December 2030").waitFor();
  // An old link to Usage lands on what is left, and one to Security on the password.
  await page.setViewportSize({ width: 390, height: 600 });
  for (const [section, id] of [
    ["usage", "settings-usage"],
    ["security", "settings-security"],
  ]) {
    await page.goto(`${origin}/settings?section=${section}`);
    await page.waitForFunction((wanted) => {
      const top = document.getElementById(wanted)?.getBoundingClientRect().top;
      return top !== undefined && top > 60 && top < 400;
    }, id);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin + "/settings?section=billing");
  await row(page, "Cancel subscription").waitFor();
  const confirm = page.getByRole("alertdialog");
  const yes = confirm.getByRole("button", { name: "Yes, cancel subscription", exact: true });
  await page.evaluate(() => (window.qaData.billingFailure = "provider_failed"));
  await row(page, "Cancel subscription").click();
  await yes.click();
  await page.getByRole("alert").filter({ hasText: "could not confirm" }).waitFor();
  await screenshot(page, "billing-provider-failure");
  assert.equal(await page.evaluate(() => window.qaData.subscription.cancel_at_period_end), false);
  await page.evaluate(() => (window.qaData.billingFailure = null));
  await row(page, "Cancel subscription").click();
  await yes.click();
  await page.getByRole("status").filter({ hasText: "Your subscription is cancelled." }).waitFor();
  await row(page, "Resume subscription").click();
  await page.getByRole("status").filter({ hasText: "Your subscription is back on" }).waitFor();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await confirm.getByRole("button", { name: "Remove card", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Your card was removed" }).waitFor();
  assert.deepEqual(await page.evaluate(() => Object.keys(window.qaData.lastRemoveInput)), [
    "cardId",
  ]);
  await row(page, "Billing address").click();
  await page.getByRole("heading", { name: "Offline payment portal", exact: true }).waitFor();
  await page.close();
}

async function states() {
  const visit = async (query, view = { width: 390, height: 844 }) => {
    const page = await browser.newPage({ viewport: view, reducedMotion: "reduce" });
    await page.goto(`${origin}/settings?${query}`);
    return page;
  };
  const free = await visit("section=billing&scenario=free");
  await free.getByText("No cards saved on your account.", { exact: false }).waitFor();
  assert.equal(await row(free, "Cancel subscription").count(), 0);
  await screenshot(free, "free-empty");
  await open(free, "plan");
  await free.getByText("Top-ups are for subscribers.").waitFor();
  await free.close();
  const oauth = await visit("section=security&scenario=oauth");
  await oauth.getByText("You sign in with another service.").waitFor();
  assert.equal(await oauth.getByText("Change your password").count(), 0);
  await screenshot(oauth, "oauth");
  await oauth.close();
  const failure = await visit("section=plan&scenario=error");
  await failure.getByRole("alert").first().waitFor();
  await screenshot(failure, "error");
  await failure.evaluate(() => (window.qaData.fail = []));
  await failure.getByRole("button", { name: "Try again", exact: true }).first().click();
  await row(failure, "Student Plus").waitFor();
  await failure.close();
  const loading = await visit("section=plan&scenario=loading");
  await loading.locator(".settings-loading").waitFor();
  await screenshot(loading, "loading");
  await loading.close();
  const long = await visit("section=plan&scenario=long");
  await row(long, "Student membership").waitFor();
  const wide = () => long.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  assert.equal(await wide(), false);
  await screenshot(long, "long");
  await open(long, "account");
  assert.equal(await wide(), false);
  await long.close();
  const signedOut = await visit("section=billing&scenario=signedout");
  await signedOut.getByRole("heading", { name: "Preview sign in", exact: true }).waitFor();
  assert.deepEqual(await signedOut.evaluate(() => window.qaData.calls), []);
  await signedOut.close();
}

try {
  // Side by side, a few at a time.
  await Promise.all(SIZES.map((size) => looks(size, "en")));
  // The site is in English; the Arabic words are kept right, from the right.
  await Promise.all(SIZES.slice(0, 2).map((size) => looks(size, "ar")));
  await Promise.all([languages(), account(), planAndBilling(), states()]);
  await writeFile(resolve(out, engine + "-checks.json"), JSON.stringify(findings, null, 2));
  console.log(
    engine + ": Settings rows, language windows, saving, old links and billing feedback passed.",
  );
} catch (error) {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      await screenshot(page, "failure").catch(() => {});
      console.error(
        await page
          .locator("body")
          .innerText()
          .catch(() => "Page closed"),
      );
    }
  throw error;
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
}
