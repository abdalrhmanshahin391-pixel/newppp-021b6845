// Says a text in the site's free voice on the learner's own device, off the page's main thread.
// The parts are served by the site: public/voice-engine (the runtime, the pronunciation dictionary
// and what the model knows) and /api/voice (the voice model, about 115 MB, kept on the device after
// the first time; a download that broke off goes on where it stopped). Nothing the learner wrote leaves the device.
import type { MakerReply, MakerRequest } from "./maker-messages.ts";
import { modelOf, modelUrl, PIECE, type Model } from "./voice-files.ts";
import {
  fromPause,
  leadFor,
  phonemesOf,
  tidy,
  wordTimes,
  type Dictionary,
  type VoiceLang,
} from "./phonemes.ts";

const RATE = 24000;
const MODEL_CACHE = "uzywa-voice-model-v1";
const ENGINE = "/voice-engine";
/** Samples of sound for one step of the model's own timing. */
const FRAME = 600;
/** How many symbols before the word its sound begins, so that the voice is steady when it comes. */
const BEFORE = 3;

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
  FS_createPath(parent: string, path: string, read: boolean, write: boolean): void;
  FS_createDataFile(
    folder: string,
    name: string,
    data: Uint8Array,
    read: boolean,
    write: boolean,
    own: boolean,
  ): void;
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
const dictionaries = new Map<VoiceLang | "others", Promise<Dictionary>>();
const voices = new Map<VoiceLang, Promise<Voice>>();
/** One opened model for every voice that speaks with it: it is by far the biggest thing in memory. */
const sessions = new Map<Model, Promise<Session>>();

function theRuntime(): Promise<Runtime> {
  runtime ??= load<Runtime>(`${ENGINE}/ort.wasm.min.mjs`).then((ort) => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = `${ENGINE}/`;
    return ort;
  });
  return runtime;
}

const SOUNDS = "/usr/share/espeak-ng-data";
/** The languages that the dictionary's package here does not hold: each one's family, and what it is. */
const ADDED: Partial<Record<VoiceLang, [family: string, about: string]>> = {
  hy: ["ine", "name Armenian (East Armenia)\nlanguage hy\n"],
  fr: [
    "roa",
    "name French (France)\nlanguage fr-fr\nlanguage fr\n\ndictrules 1\ntunes s3 c3 q3 e3\n",
  ],
  es: ["roa", "name Spanish (Spain)\nlanguage es\ndictrules 1\ntunes s6 c6 q6 e6\n"],
};
async function addLanguage(espeak: Espeak, lang: VoiceLang): Promise<void> {
  const added = ADDED[lang];
  if (!added) return;
  const [family, about] = added;
  const response = await fetch(`${ENGINE}/${lang}_dict.bin`);
  if (!response.ok) throw new Error(`voice model ${response.status}`);
  const words = new Uint8Array(await response.arrayBuffer());
  espeak.FS_createPath("/", `${SOUNDS.slice(1)}/lang/${family}`, true, true);
  espeak.FS_createDataFile(SOUNDS, `${lang}_dict`, words, true, true, true);
  const text = new TextEncoder().encode(about);
  espeak.FS_createDataFile(`${SOUNDS}/lang/${family}`, lang, text, true, true, true);
}

/**
 * An added language has a dictionary to itself: after another language, one would read its numbers
 * wrongly. German and English share theirs.
 */
function theDictionary(lang: VoiceLang): Promise<Dictionary> {
  const group = ADDED[lang] ? lang : "others";
  const known = dictionaries.get(group);
  if (known) return known;
  const dictionary = (async () => {
    const { default: start } = await load<{ default: (o: object) => Promise<Espeak> }>(
      `${ENGINE}/espeak-ng.js`,
    );
    const espeak = await start({ locateFile: (file: string) => `${ENGINE}/${file}` });
    await addLanguage(espeak, lang);
    const speaker = new espeak.eSpeakNGWorker();
    let now = "";
    return (text: string, lang: VoiceLang) => {
      if (now !== lang) speaker.set_voice(lang === "en" ? "en-us" : lang, "", 0, 0, 0);
      now = lang;
      return speaker.synthesize_and_get_phonemes(text, () => false).replace(/\s*\n\s*/g, " ");
    };
  })();
  dictionaries.set(group, dictionary);
  dictionary.catch(() => dictionaries.delete(group));
  return dictionary;
}

const coming = new Map<string, Promise<unknown>>();
/** One file of the model: from this device when it was fetched before. */
async function piece(address: string): Promise<ArrayBuffer> {
  // The same piece may be on its way for later (fetchVoice): it is not asked for twice.
  await coming.get(address)?.catch(() => undefined);
  const job = readPiece(address);
  coming.set(address, job);
  return job.finally(() => coming.delete(address));
}
async function readPiece(address: string): Promise<ArrayBuffer> {
  const store = "caches" in self ? await caches.open(MODEL_CACHE).catch(() => null) : null;
  const kept = await store?.match(address);
  if (kept) return kept.arrayBuffer();
  const response = await fetch(address);
  if (!response.ok) throw new Error(`voice model ${response.status}`);
  const data = await response.arrayBuffer();
  await store?.put(address, new Response(data.slice(0))).catch(() => undefined);
  return data;
}

type About = Omit<Voice, "session"> & { bytes: number };
async function aboutVoice(lang: VoiceLang): Promise<About> {
  const response = await fetch(`${ENGINE}/${lang}.json`);
  if (!response.ok) throw new Error(`voice model ${response.status}`);
  return (await response.json()) as About;
}

/** Puts the voice's files on this device and holds none of them; one at a time, behind everything else. */
async function fetchVoice(lang: VoiceLang): Promise<void> {
  if (!("caches" in self)) return;
  const store = await caches.open(MODEL_CACHE);
  const { bytes } = await aboutVoice(lang);
  for (let from = 0; from < bytes; from += PIECE) {
    const address = modelUrl(lang, from, Math.min(from + PIECE, bytes) - 1);
    if (await store.match(address)) continue;
    await piece(address);
    // Nothing is kept on this device: fetching the rest would be for nothing.
    if (!(await store.match(address))) return;
  }
}

async function openVoice(lang: VoiceLang, progress: (share: number) => void): Promise<Voice> {
  const about = await aboutVoice(lang);
  const model = modelOf(lang);
  let session = sessions.get(model);
  if (!session) {
    session = openModel(lang, about, progress);
    sessions.set(model, session);
    session.catch(() => sessions.delete(model));
  }
  return {
    session: await session,
    vocab: about.vocab,
    style: about.style,
    scale: about.scale,
  };
}

async function openModel(
  lang: VoiceLang,
  about: About,
  progress: (share: number) => void,
): Promise<Session> {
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
  return ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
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
    theDictionary(lang),
    theRuntime(),
  ]);
  if (text === null) return reply({ id, kind: "open" });
  const symbols = [...phonemesOf(text, lang, say)].filter((s) => s in vocab);
  if (!symbols.length) throw new Error("nothing to say");
  const lead = [...leadFor(symbols, lang, say)].filter((s) => s in vocab);
  const line = [...lead, ...symbols];
  const row = style[Math.min(style.length, line.length) - 1];
  const ids = BigInt64Array.from([0, ...line.map((s) => vocab[s]), 0], BigInt);
  // The Armenian model turns into sound only what comes from this symbol on.
  const from = lead.length ? lead.length - BEFORE : 0;
  const out = await session.run({
    input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
    style: new ort.Tensor(
      "float32",
      Float32Array.from(row, (v) => v / scale),
      [1, row.length],
    ),
    ...(lang === "hy"
      ? { from: new ort.Tensor("int64", BigInt64Array.of(BigInt(from)), [1]) }
      : { speed: new ort.Tensor("float32", Float32Array.of(1), [1]) }),
  });
  let wave = out.waveform.data as Float32Array;
  // A browser that gets the sums wrong gives silence or noise: better its own voice than that.
  if (!wave.length || !wave.every(Number.isFinite) || !wave.some((v) => Math.abs(v) > 0.02))
    throw new Error("the voice came out empty");
  let frames = Array.from(out.duration.data as BigInt64Array, Number);
  if (lead.length) {
    const length = (list: number[]) => list.reduce((sum, n) => sum + n, 0) * FRAME;
    const comma = length(frames.slice(from, lead.length - 1));
    const word = length(frames.slice(from, lead.length + 1));
    wave = wave.slice(fromPause(wave, comma, word + 0.04 * RATE));
    frames = [];
  }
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
  if (request.fetch) return void fetchVoice(request.lang).catch(() => undefined);
  queue = queue.then(() =>
    make(request).catch((error: unknown) =>
      reply({ id: request.id, kind: "failed", reason: String(error).slice(0, 200) }),
    ),
  );
});
