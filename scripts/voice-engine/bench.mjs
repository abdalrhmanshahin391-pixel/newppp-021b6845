// The learner's-device voice in real browser engines: the site's own worker, runtime and dictionary
// (public/voice-engine) with the models from export_engine.py, one thread, as on an iPad. Prints how
// long each text takes and keeps the sound of the last browser for check.py.
//   node bench.mjs <folder with de.onnx, de.json, …> <maker.worker built to one file>
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const [, , folder, worker] = process.argv;
const pw = await import(process.env.PLAYWRIGHT_MODULE);
const PIECE = 1_900_000;
const TRY = {
  de: [
    "Die Straße ist schön.",
    "die Hütte",
    "Nach der Brücke ist die Kirche.",
    "Der Zug hat zehn Minuten Verspätung.",
    "Ich habe morgen eine Prüfung in Anatomie.",
    "Können Sie das bitte wiederholen?",
    "Haben Sie Schmerzen in der Brust?",
    "Der Patient wurde gestern Abend entlassen.",
    "das Krankenhaus",
    "Ich möchte bitte einen Termin beim Hausarzt machen.",
    "Wir müssen die Küche aufräumen, bevor die Gäste kommen.",
    "Trotz des schlechten Wetters sind wir spazieren gegangen.",
  ],
  en: [
    "The weather is nice today.",
    "I would like to make an appointment.",
    "Could you say that again, please?",
    "The patient was discharged yesterday evening.",
    "We should have left earlier.",
    "thorough",
  ],
};
const types = {
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
};
const models = {};
for (const lang of ["de", "en"]) {
  const model = await readFile(path.join(folder, `${lang}.onnx`));
  const about = JSON.parse(await readFile(path.join(folder, `${lang}.json`), "utf8"));
  const pieces = Math.ceil(model.length / PIECE);
  models[`/engine/${lang}.mp3`] = JSON.stringify({
    ...about,
    pieces,
    bytes: model.length,
    piece: PIECE,
  });
  for (let i = 0; i < pieces; i += 1)
    models[`/engine/${lang}-${String(i).padStart(2, "0")}.mp3`] = model.subarray(
      i * PIECE,
      (i + 1) * PIECE,
    );
}
const server = createServer(async (request, response) => {
  const name = request.url.split("?")[0];
  try {
    response.setHeader(
      "content-type",
      types[path.extname(name)] ?? (name === "/" ? "text/html" : "application/octet-stream"),
    );
    if (name === "/") return response.end("<!doctype html><title>voice</title>");
    if (models[name]) return response.end(models[name]);
    response.end(await readFile(name === "/worker.js" ? worker : path.join("public", name)));
  } catch {
    response.statusCode = 404;
    response.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
await mkdir(path.join(folder, "said"), { recursive: true });
let failed = 0;
for (const name of ["chromium", "webkit"]) {
  const browser = await pw[name].launch();
  const page = await browser.newPage();
  await page.goto(origin);
  await page.evaluate((base) => {
    const worker = new Worker("/worker.js", { type: "module" });
    let id = 0;
    window.say = (text, lang) =>
      new Promise((resolve) => {
        const mine = (id += 1);
        const from = performance.now();
        worker.addEventListener("message", (event) => {
          const m = event.data;
          if (m.id !== mine || m.kind === "progress") return;
          resolve({
            took: (performance.now() - from) / 1000,
            reason: m.reason,
            words: m.words,
            seconds: m.audio ? m.audio.length / m.rate : 0,
            audio: m.audio ? Array.from(m.audio, (v) => Math.round(v * 32767)) : [],
          });
        });
        worker.postMessage({ id: mine, lang, text, model: `${base}/engine` });
      });
  }, origin);
  for (const [lang, texts] of Object.entries(TRY)) {
    const ratios = [];
    for (const [i, text] of texts.entries()) {
      const got = await page.evaluate(([t, l]) => window.say(t, l), [text, lang]);
      if (!got.seconds) {
        failed += 1;
        console.log(name, lang, "FAILED", text, got.reason);
        continue;
      }
      // The first one also opens the model.
      if (i) ratios.push(got.took / got.seconds);
      const n = text.split(/\s+/).length;
      if (got.words?.length !== n) console.log(name, "no word times for", text);
      console.log(
        name,
        lang,
        text,
        `${got.seconds.toFixed(2)} s of sound in ${got.took.toFixed(2)} s`,
      );
      const pcm = Int16Array.from(got.audio);
      await writeFile(
        path.join(folder, "said", `${lang}-${String(i).padStart(2, "0")}.s16`),
        Buffer.from(pcm.buffer),
      );
      await writeFile(path.join(folder, "said", `${lang}-${String(i).padStart(2, "0")}.txt`), text);
    }
    console.log(
      name,
      lang,
      "MEAN RATIO",
      (ratios.reduce((a, b) => a + b, 0) / ratios.length).toFixed(2),
    );
  }
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
