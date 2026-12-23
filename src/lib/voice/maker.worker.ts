// Says a text in the site's free voice on the learner's own device, off the page's main thread.
// The parts are served by the site: public/voice-engine (the runtime, the pronunciation dictionary
// and what the model knows) and /api/voice (the voice model, about 115 MB, kept on the device after
// the first time; a download that broke off goes on where it stopped). Nothing the learner wrote leaves the device.
import type { MakerReply, MakerRequest } from "./maker-messages.ts";
import { modelUrl, PIECE } from "./voice-files.ts";
import { phonemesOf, tidy, wordTimes, type Dictionary, type VoiceLang } from "./phonemes.ts";

const RATE = 24000;
const MODEL_CACHE = "uzywa-voice-model-v1";
const ENGINE = "/voice-engine";

type Tensor = { data: Float32Array | BigInt64Array };
type Session = { run(feeds: Record<string, unknown>): Promise<Record<string, Tensor>> };
type Runtime = {
  env: { wasm: { numThreads: number; wasmPaths: string } };
  Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => unknown;
  InferenceSession: {
    create(model: Uint8Array, options: { executionProviders: string[] }): Promise<Session>;
  };
};
type Espeak = {
  eSpeakNGWorker: new () => {
    set_voice(name: string, variant: string, a: number, b: number, c: number): number;
    synthesize_and_get_phonemes(text: string, onAudio: () => boolean): string;
  };
};
type Voice = { session: Session; vocab: Record<string, number>; style: number[][]; scale: number };

const reply = (message: MakerReply, move: Transferable[] = []) =>
  (self as unknown as { postMessage(m: MakerReply, t: Transferable[]): void }).postMessage(
    message,
    move,
  );
const load = <T>(address: string) => import(/* @vite-ignore */ address) as Promise<T>;

let runtime: Promise<Runtime> | null = null;
let dictionary: Promise<Dictionary> | null = null;
const voices = new Map<VoiceLang, Promise<Voice>>();

function theRuntime(): Promise<Runtime> {
  runtime ??= load<Runtime>(`${ENGINE}/ort.wasm.min.mjs`).then((ort) => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = `${ENGINE}/`;
    return ort;
  });
  return runtime;
}

function theDictionary(): Promise<Dictionary> {
  dictionary ??= (async () => {
    const { default: start } = await load<{ default: (o: object) => Promise<Espeak> }>(
      `${ENGINE}/espeak-ng.js`,
    );
    const espeak = await start({ locateFile: (file: string) => `${ENGINE}/${file}` });
    const speaker = new espeak.eSpeakNGWorker();
    let now = "";
    return (text: string, lang: VoiceLang) => {
      if (now !== lang) speaker.set_voice(lang === "de" ? "de" : "en-us", "", 0, 0, 0);
      now = lang;
      return speaker.synthesize_and_get_phonemes(text, () => false).replace(/\s*\n\s*/g, " ");
    };
  })();
  return dictionary;
}

/** One file of the model: from this device when it was fetched before. */
async function piece(address: string): Promise<ArrayBuffer> {
  const store = "caches" in self ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const kept = await store?.match(address);
  if (kept) return kept.arrayBuffer();
  const response = await fetch(address);
  if (!response.ok) throw new Error(`voice model ${response.status}`);
  const data = await response.arrayBuffer();
  await store?.put(address, new Response(data.slice(0))).catch(() => undefined);
  return data;
}

async function openVoice(lang: VoiceLang, progress: (share: number) => void): Promise<Voice> {
  const response = await fetch(`${ENGINE}/${lang}.json`);
  if (!response.ok) throw new Error(`voice model ${response.status}`);
  const about = (await response.json()) as {
    bytes: number;
    vocab: Record<string, number>;
    style: number[][];
    scale: number;
  };
  const model = new Uint8Array(about.bytes);
  let next = 0;
  let got = 0;
  // Three at a time: quick on a good line, and it leaves room for the clips being played.
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < about.bytes) {
        const from = next;
        next += PIECE;
        const data = await piece(modelUrl(lang, from, Math.min(next, about.bytes) - 1));
        model.set(new Uint8Array(data), from);
        got += data.byteLength;
        progress(got / about.bytes);
      }
    }),
  );
  const ort = await theRuntime();
  const session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
  return { session, vocab: about.vocab, style: about.style, scale: about.scale };
}

async function make(request: MakerRequest): Promise<void> {
  const { id, lang, text } = request;
  let voice = voices.get(lang);
  if (!voice) {
    voice = openVoice(lang, (share) => reply({ id, kind: "progress", share }));
    voices.set(lang, voice);
    voice.catch(() => voices.delete(lang));
  }
  const [{ session, vocab, style, scale }, say, ort] = await Promise.all([
    voice,
    theDictionary(),
    theRuntime(),
  ]);
  if (text === null) return reply({ id, kind: "open" });
  const symbols = [...phonemesOf(text, lang, say)].filter((s) => s in vocab);
  if (!symbols.length) throw new Error("nothing to say");
  const row = style[Math.min(style.length, symbols.length) - 1];
  const ids = BigInt64Array.from([0, ...symbols.map((s) => vocab[s]), 0], BigInt);
  const out = await session.run({
    input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
    style: new ort.Tensor(
      "float32",
      Float32Array.from(row, (v) => v / scale),
      [1, row.length],
    ),
    speed: new ort.Tensor("float32", Float32Array.of(1), [1]),
  });
  const wave = out.waveform.data as Float32Array;
  // A browser that gets the sums wrong gives silence or noise: better its own voice than that.
  if (!wave.length || !wave.every(Number.isFinite) || !wave.some((v) => Math.abs(v) > 0.02))
    throw new Error("the voice came out empty");
  const frames = Array.from(out.duration.data as BigInt64Array, Number);
  const { audio, start } = tidy(wave, RATE);
  const times = wordTimes(text, symbols, frames, wave.length / RATE);
  const end = audio.length / RATE;
  const words =
    times?.map(
      ([a, b]) => [Math.max(0, a - start), Math.min(end, b - start)] as [number, number],
    ) ?? null;
  const own = new Float32Array(audio);
  reply({ id, kind: "done", audio: own, rate: RATE, words }, [own.buffer]);
}

// One text at a time: two at once would only make both slower.
let queue = Promise.resolve();
self.addEventListener("message", (event: MessageEvent<MakerRequest>) => {
  const request = event.data;
  queue = queue.then(() =>
    make(request).catch((error: unknown) =>
      reply({ id: request.id, kind: "failed", reason: String(error).slice(0, 200) }),
    ),
  );
});
