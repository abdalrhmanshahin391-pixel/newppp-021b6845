// The legal pages a payment provider reviews (Terms, Privacy, Refund, Copyright, Contact) and the
// offers page, offline: the real routes with the site's own stylesheet. Sign-in, the header and the
// server calls are fixtures; nothing reaches the network. Checks that one seller name is on every
// legal page, that no page scrolls sideways, and saves pictures at 390, 768 and 1280.
// Run: PLAYWRIGHT_MODULE=… [PRINT_PREVIEW=1] node scripts/check-legal-look.mjs
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/legal-preview");
await mkdir(out, { recursive: true });

const SELLER = /SELLER_NAME = "([^"]+)"/.exec(
  await readFile(resolve(root, "src/lib/legal-content.ts"), "utf8"),
)[1];

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Route as Terms} from './src/routes/terms';
import {Route as Privacy} from './src/routes/privacy-policy';
import {Route as Refund} from './src/routes/refund-policy';
import {Route as Copyright} from './src/routes/copyright';
import {Route as Contact} from './src/routes/contact';
import {Route as Offers} from './src/routes/offers';
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <QueryClientProvider client={client}><Outlet/></QueryClientProvider>});
const real=(route,path)=>route.update({id:path,path,getParentRoute:()=>rootRoute});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([real(Terms,'/terms'),real(Privacy,'/privacy-policy'),real(Refund,'/refund-policy'),real(Copyright,'/copyright'),real(Contact,'/contact'),real(Offers,'/offers'),stub('/'),stub('/pricing'),stub('/study'),stub('/settings'),stub('/login')])});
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
      name: "offline-legal-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|[\\/]useAuth$|[\\/]useSiteSettings$|[\\/]ProHeader$|[\\/]legacy-client$|\.functions$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          if (path.endsWith("useAuth"))
            return {
              contents: "export const useAuth=()=>({user:null,profile:null,loading:false});",
            };
          if (path.endsWith("useSiteSettings"))
            return { contents: "export const useSiteSettings=()=>({offers_page_enabled:true});" };
          if (path.endsWith("legacy-client"))
            return { contents: "export const supabase={rpc:async()=>({data:[],error:null})};" };
          if (path.endsWith("ProHeader"))
            // A stand-in for the site's header (the real one is unchanged).
            return {
              loader: "tsx",
              resolveDir: root,
              contents: `import React from 'react';export function ProHeader(){return <header style={{padding:'24px 40px'}}><strong style={{letterSpacing:'.32em',fontSize:15}}>UZYWA</strong></header>}`,
            };
          return {
            contents: `
export async function getPublicOfferMeta(){return {}}
export async function claimOfferAction(){return {}}
`,
          };
        });
      },
    },
  ],
});
const compiler = await compile(await readFile(resolve(root, "src/styles.css"), "utf8"), {
  base: root,
  onDependency: () => {},
});
const candidates = new Set();
for (const file of [
  "src/routes/offers.tsx",
  "src/routes/contact.tsx",
  "src/components/LegalPage.tsx",
])
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css =
  compiler.build([...candidates]) +
  (bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "");

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const send = (type, body) => {
    res.setHeader("Content-Type", type);
    res.end(body);
  };
  if (pathname === "/client.js")
    return send("text/javascript", bundle.outputFiles.find((f) => f.path.endsWith(".js")).text);
  if (pathname === "/client.css") return send("text/css", css);
  const font = /^\/assets\/fonts\/([\w.-]+\.woff2)$/.exec(pathname);
  if (font)
    try {
      return send("font/woff2", await readFile(resolve(root, "src/assets/fonts", font[1])));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  send(
    "text/html; charset=utf-8",
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script src="/client.js"></script></body></html>',
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const PAGES = [
  ["terms", "Terms of Service", true],
  ["privacy-policy", "Privacy Policy", true],
  ["refund-policy", "Refund Policy", true],
  ["copyright", "Copyright", true],
  ["contact", "Contact us", true],
  ["offers", "Current offers on Uzywa.", false],
];
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await pw.chromium.launch({ headless: true });
try {
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1280, 900],
  ])
    for (const [path, title, legal] of PAGES) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [],
        remote = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("request", (r) => {
        if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
      });
      await page.goto(`${origin}/${path}`);
      await page.getByRole("heading", { level: 1, name: title }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      const text = await page.locator("main").innerText();
      if (legal) assert.ok(text.includes(SELLER), `${path}: names the seller`);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${path} ${width} sideways scroll`,
      );
      await page.screenshot({ path: resolve(out, `${width}-${path}.png`), fullPage: true });
      if (process.env.PRINT_PREVIEW && width !== 768) {
        const jpg = await page.screenshot({ type: "jpeg", quality: 60, fullPage: true });
        console.log(`PREVIEW ${width}-${path} ${jpg.toString("base64")}`);
      }
      assert.deepEqual(errors, [], `${path} ${width} page errors`);
      assert.deepEqual(remote, [], `${path} ${width} remote requests`);
      await page.close();
    }
  console.log("legal pages ok");
} finally {
  await browser.close();
  server.close();
}
