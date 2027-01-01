// French and Spanish cards that nobody recorded, said by the learner's own device: the site's real
// worker, runtime, dictionaries and voices in real browser engines. Both languages speak with one
// model, so the second must not fetch or open it again. Keeps what was said for check.py to judge.
//   MODEL=en.onnx PLAYWRIGHT_MODULE=… node scripts/voice-engine/check-romance.mjs <output folder>
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { build } from "esbuild";

const root = process.cwd();
const out = resolve(root, process.argv[2]);
await mkdir(out, { recursive: true });
const model = await readFile(process.env.MODEL);
const LINES = [
  ["fr", "Et toi, tu vas où demain soir?"],
  ["fr", "J'étudie la médecine depuis cinq ans."],
  ["fr", "la grenouille"],
  ["es", "¿Dónde está mi móvil nuevo?"],
  ["es", "Estudio medicina desde hace cinco años."],
  ["es", "la jirafa"],
];
const worker = await build({
  bundle: true,
  platform: "browser",
  format: "esm",
  write: false,
  entryPoints: [resolve(root, "src/lib/voice/maker.worker.ts")],
});
const types = { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm" };
let fetched = 0;
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://x");
  const send = (type, body) => response.setHeader("content-type", type).end(body);
  const stretch = /^\/api\/voice\/model-en\/(\d+)-(\d+)$/.exec(pathname);
  try {
    if (pathname === "/") return send("text/html", "<!doctype html><title>voice</title>");
    if (pathname === "/worker.js") return send("text/javascript", worker.outputFiles[0].text);
    if (stretch) {
      fetched += 1;
      return send("application/octet-stream", model.subarray(+stretch[1], +stretch[2] + 1));
    }
    const file = await readFile(resolve(root, `public${pathname}`));
    return send(types[extname(pathname)] ?? "application/octet-stream", file);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const engines = (await import(process.env.PLAYWRIGHT_MODULE)).default;
for (const engine of ["webkit", "chromium"]) {
  const browser = await engines[engine].launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(() => {
    const worker = new Worker("/worker.js", { type: "module" });
    window.__say = (id, lang, text) =>
      new Promise((done) => {
        const from = performance.now();
        const hear = ({ data }) => {
          if (data.id !== id || data.kind === "progress") return;
          worker.removeEventListener("message", hear);
          const { audio, ...rest } = data;
          done({ ...rest, audio: audio && Array.from(audio), took: performance.now() - from });
        };
        worker.addEventListener("message", hear);
        worker.postMessage({ id, lang, text });
      });
  });
  fetched = 0;
  for (const [i, [lang, text]] of LINES.entries()) {
    const before = fetched;
    const said = await page.evaluate(([i, l, t]) => window.__say(i, l, t), [i + 1, lang, text]);
    assert.equal(said.kind, "done", `${engine}: ${text}: ${said.reason}`);
    const seconds = said.audio.length / said.rate;
    assert.ok(seconds > 0.4 && seconds < 8, `${engine}: ${text} is ${seconds}s long`);
    if (i) assert.equal(fetched, before, `${engine}: the voice is fetched once for both languages`);
    const samples = Int16Array.from(said.audio, (x) => Math.max(-1, Math.min(1, x)) * 32767);
    const name = resolve(out, `${lang}-${engine}-${i}`);
    await writeFile(`${name}.s16`, Buffer.from(samples.buffer));
    await writeFile(`${name}.txt`, text);
    console.log(
      `${engine} ${lang} ${text}`,
      `${seconds.toFixed(1)}s in ${(said.took / 1000).toFixed(1)}s,`,
      `words timed: ${said.words?.length ?? "no"}`,
    );
  }
  await browser.close();
}
server.close();
