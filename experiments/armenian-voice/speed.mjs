// How long each way of shrinking the model takes in real browser engines, through the site's own worker's
// runtime (one thread), and how long WebKit takes to open its stores beside a big one.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const [, , ...files] = process.argv;
const { default: pw } = await import(process.env.PLAYWRIGHT_MODULE);
const types = { mjs: "text/javascript", js: "text/javascript", wasm: "application/wasm" };
const worker = `
const load=(async()=>{const ort=await import("/voice-engine/ort.wasm.min.mjs");ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths="/voice-engine/";return ort})();
self.onmessage=async({data})=>{try{const ort=await load;let t=performance.now();
 const model=new Uint8Array(await(await fetch(data.file)).arrayBuffer());const got=performance.now()-t;t=performance.now();
 const s=await ort.InferenceSession.create(model,{executionProviders:["wasm"]});const open=performance.now()-t;
 const times=[];for(const n of [44,44,48,52]){const ids=BigInt64Array.from([0,...Array.from({length:n},(_,i)=>i%7?43+(i*5)%20:16),0],BigInt);
  t=performance.now();const out=await s.run({input_ids:new ort.Tensor("int64",ids,[1,ids.length]),style:new ort.Tensor("float32",new Float32Array(256).fill(0.05),[1,256]),from:new ort.Tensor("int64",BigInt64Array.of(BigInt(n-11)),[1])});
  times.push([Math.round(performance.now()-t),(out.waveform.data.length/24000).toFixed(1)]);}
 self.postMessage({got,open,times})}catch(e){self.postMessage({error:String(e)})}}`;
const server = createServer(async (q, r) => {
  const name = q.url.slice(1);
  try {
    if (!name) return r.setHeader("content-type", "text/html").end("<!doctype html>");
    if (name === "w.js") return r.setHeader("content-type", "text/javascript").end(worker);
    r.setHeader("content-type", types[name.split(".").pop()] ?? "application/octet-stream");
    r.end(await readFile(files.includes(name) ? name : `public/${name}`));
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((d) => server.listen(0, d));
const at = `http://127.0.0.1:${server.address().port}/`;
for (const engine of (process.env.ENGINES ?? "webkit chromium").split(" ")) {
  const browser = await pw[engine].launch();
  for (const file of files) {
    const page = await (await browser.newContext()).newPage();
    await page.goto(at);
    const said = await page.evaluate((file) => new Promise((go) => {
      const w = new Worker("/w.js", { type: "module" });
      w.onmessage = (e) => (w.terminate(), go(e.data));
      w.postMessage({ file: "/" + file });
    }), file);
    console.log("==", engine, file, JSON.stringify(said));
    await page.close();
  }
  const context = await browser.newContext();
  let page = await context.newPage();
  await page.goto(at);
  console.log("== stores", engine, JSON.stringify(await page.evaluate(async () => {
    const t = performance.now();
    const big = await caches.open("model");
    for (let i = 0; i < 47; i += 1) await big.put("/m" + i, new Response(new Uint8Array(1_900_000)));
    await (await caches.open("small")).put("/s", new Response(new Uint8Array(60_000)));
    const db = await new Promise((go) => { const o = indexedDB.open("d"); o.onupgradeneeded = () => o.result.createObjectStore("c"); o.onsuccess = () => go(o.result); });
    await new Promise((go) => { const x = db.transaction("c", "readwrite"); x.objectStore("c").put(new Uint8Array(60_000).buffer, "s"); x.oncomplete = go; });
    return { filled: performance.now() - t };
  })));
  for (const first of ["cache", "db"]) {
    await page.close();
    page = await context.newPage();
    await page.goto(at);
    console.log("== stores", engine, first, "first", JSON.stringify(await page.evaluate(async (first) => {
      const out = {};
      const cache = async () => { const t = performance.now(); await (await (await caches.open("small")).match("/s")).arrayBuffer(); out.cache = performance.now() - t; };
      const db = async () => { const t = performance.now(); const d = await new Promise((go) => { const o = indexedDB.open("d"); o.onsuccess = () => go(o.result); }); await new Promise((go) => { const g = d.transaction("c").objectStore("c").get("s"); g.onsuccess = go; }); out.db = performance.now() - t; };
      const all = async () => { const t = performance.now(); const big = await caches.open("model"); await Promise.all(Array.from({ length: 47 }, async (_, i) => (await big.match("/m" + i)).arrayBuffer())); out.model = performance.now() - t; };
      if (first === "db") { await db(); await Promise.all([all(), db()]); } else { await cache(); await Promise.all([all(), cache()]); }
      return out;
    }, first)));
  }
  await browser.close();
}
server.close();
