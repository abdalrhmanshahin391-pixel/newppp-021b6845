// The page's side of maker.worker.ts: the free voice on the learner's own device, for the cards that
// nobody recorded. The voice is 115 MB, so it comes in the background while the learner already
// practises with the browser's voice, once per device, and nobody ever waits for it. Armenian is the
// exception: few devices have a voice of their own for it, so there the learner waits for this one.
import type { WordTimes } from "@/lib/shadowing/clip";
import { textKey } from "@/lib/shadowing/cards";
import type { MakerReply, MakerRequest } from "./maker-messages";
import { deviceVoice, needsOwnVoice } from "./device-voice";
import type { VoiceLang } from "./phonemes";

export type MadeClip = { audio: Float32Array<ArrayBuffer>; rate: number; words: WordTimes | null };

const CACHE = "uzywa-made-voice-v1";
const MAX_KEPT = 500;
/** No news from the voice for this long: this device or line is too slow for it. */
const PATIENCE_MS = 60_000;
/** After a line that broke, the download is not tried again sooner than this. */
const RETRY_MS = 60_000;

let worker: Worker | null = null;
/** Set after a failure that would only repeat (no memory, a wrong sound): stops for this visit. */
let broken = false;
let nextId = 0;
const waiting = new Map<number, (reply: MakerReply) => void>();
const open: Partial<Record<VoiceLang, "coming" | "ready">> = {};
let lastTry = 0;

const watchers = new Set<(share: number | null) => void>();
let share: number | null = null;
function setShare(next: number | null) {
  share = next;
  watchers.forEach((tell) => tell(share));
}
/** Follows the first download of the voice: 0 to 1 while it runs, null when there is none. */
export function watchDownload(tell: (share: number | null) => void): () => void {
  watchers.add(tell);
  tell(share);
  return () => void watchers.delete(tell);
}

function giveUp(reason: string) {
  broken = true;
  worker?.terminate();
  worker = null;
  for (const lang of Object.keys(open) as VoiceLang[]) delete open[lang];
  setShare(null);
  const left = [...waiting.entries()];
  waiting.clear();
  left.forEach(([id, answer]) => answer({ id, kind: "failed", reason }));
}

function theWorker(): Worker | null {
  if (worker || broken || typeof Worker === "undefined") return worker;
  try {
    worker = new Worker(new URL("./maker.worker.ts", import.meta.url), { type: "module" });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (event: MessageEvent<MakerReply>) => waiting.get(event.data.id)?.(event.data);
  worker.onerror = () => giveUp("the voice stopped");
  return worker;
}

async function ask(lang: VoiceLang, text: string | null): Promise<MakerReply> {
  const id = (nextId += 1);
  const at = theWorker();
  if (!at) return { id, kind: "failed", reason: "no voice here" };
  return new Promise((resolve) => {
    let timer = 0;
    const patience = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => giveUp("too slow"), PATIENCE_MS);
    };
    patience();
    waiting.set(id, (reply) => {
      if (reply.kind === "progress") {
        patience();
        setShare(reply.share);
        if (reply.share === 1) mark(true);
        return;
      }
      window.clearTimeout(timer);
      waiting.delete(id);
      resolve(reply);
    });
    const request: MakerRequest = { id, lang, text };
    at.postMessage(request);
  });
}

// A device without the memory for the voice closes the whole tab, and nothing can catch that. So a
// mark is left while the voice is being opened; a mark that is still there at the next visit says
// that the tab died, and this device keeps to the browser's voice.
const MARK = "uzywa-voice-opening";
function mark(on: boolean) {
  try {
    if (on) localStorage.setItem(MARK, "1");
    else localStorage.removeItem(MARK);
  } catch {
    /* a private window */
  }
}
/** Read once, before this visit leaves a mark of its own. */
const diedHere = (() => {
  try {
    return localStorage.getItem(MARK) !== null;
  } catch {
    return false;
  }
})();
/** Left on purpose while it was opening: that is no failure. */
const left = () => {
  if (!diedHere) mark(false);
};

/** A learner who saves data, or is on a phone line that says so, is not sent 115 MB. */
function dearLine(): boolean {
  const line = (navigator as unknown as { connection?: { saveData?: boolean; type?: string } })
    .connection;
  return Boolean(line?.saveData) || line?.type === "cellular";
}

/** Why the voice cannot come to this device: the line costs money, or the device is not up to it. */
export const voiceTrouble = (): "line" | "device" | null =>
  typeof Worker === "undefined" || broken || diedHere ? "device" : dearLine() ? "line" : null;

const coming: Partial<Record<VoiceLang, Promise<boolean>>> = {};
/** Brings the voice to this device, quietly; asking again changes nothing. True: it is here. */
export async function bringVoice(lang: VoiceLang): Promise<boolean> {
  if (open[lang] === "ready") return true;
  if (open[lang]) return coming[lang] ?? false;
  if (voiceTrouble()) return false;
  if (Object.values(open).includes("coming") || Date.now() - lastTry < RETRY_MS) return false;
  open[lang] = "coming";
  window.addEventListener("pagehide", left, { once: true });
  const here = ask(lang, null).then((answer) => {
    mark(false);
    setShare(null);
    if (answer.kind === "open") open[lang] = "ready";
    else {
      delete open[lang];
      lastTry = Date.now();
      if (answer.kind === "failed" && !/voice model|fetch|network|load/i.test(answer.reason))
        if (!broken) giveUp(answer.reason);
    }
    return answer.kind === "open";
  });
  coming[lang] = here;
  return here;
}

let sentFor = false;
/**
 * Fetches the voice's files ahead of time, on a page where its language is learned and nothing else
 * on the device can say it. It is opened only when a text needs it, so this costs no memory.
 */
export function fetchEarly(lang: string | null | undefined): void {
  if (sentFor || lang !== "hy") return;
  sentFor = true;
  // A moment later: the page itself comes first, and the browser's list of voices comes late.
  setTimeout(() => {
    if (!onlyThisVoice(lang) || voiceTrouble()) return;
    const request: MakerRequest = { id: 0, lang, text: null, fetch: true };
    theWorker()?.postMessage(request);
  }, 3000);
}

const address = (text: string, lang: VoiceLang) => `/__made-voice/v1/${lang}/${textKey(text)}`;

async function kept(text: string, lang: VoiceLang): Promise<MadeClip | null> {
  try {
    const store = await caches.open(CACHE);
    const found = await store.match(address(text, lang));
    if (!found) return null;
    const small = new Int16Array(await found.arrayBuffer());
    const audio = Float32Array.from(small, (v) => v / 32767);
    const words = JSON.parse(found.headers.get("x-words") ?? "null") as WordTimes | null;
    return { audio, rate: Number(found.headers.get("x-rate")) || 24000, words };
  } catch {
    return null;
  }
}

async function keep(text: string, lang: VoiceLang, clip: MadeClip): Promise<void> {
  try {
    const store = await caches.open(CACHE);
    const keys = await store.keys();
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_KEPT + 1)))
      await store.delete(old);
    const small = Int16Array.from(clip.audio, (v) =>
      Math.round(Math.max(-1, Math.min(1, v)) * 32767),
    );
    const words = clip.words?.map(([a, b]) => [Number(a.toFixed(2)), Number(b.toFixed(2))]) ?? null;
    await store.put(
      address(text, lang),
      new Response(small.buffer, {
        headers: { "x-rate": String(clip.rate), "x-words": JSON.stringify(words) },
      }),
    );
  } catch {
    /* no room or a private window: it is made again next time */
  }
}

/**
 * Texts waiting their turn: one is made at a time, in the order they will be heard. Making a
 * sentence takes about as long as hearing it, so a text whose moment has come and is not even begun
 * is let go (the browser's voice says it), and the time goes to the ones after it.
 */
const line: { name: string; go: (yours: boolean) => void }[] = [];
const MAX_WAITING = 4;
let wanted = "";
let busy = false;
const nameOf = (text: string, lang: VoiceLang) => `${lang}:${text}`;
const letGo = (at: number) => at >= 0 && line.splice(at, 1)[0].go(false);
function nextInLine() {
  const next = line.shift();
  busy = Boolean(next);
  next?.go(true);
}
/** Nothing else on this device can say it: a text waits for this voice, however long it takes. */
export const onlyThisVoice = (lang: string) => needsOwnVoice(lang) && !deviceVoice(lang);
/** The learner hears this one now. */
export function hurryClip(text: string, lang: VoiceLang): void {
  wanted = nameOf(text, lang);
  const at = line.findIndex((one) => one.name === wanted);
  if (onlyThisVoice(lang) && at >= 0) line.unshift(...line.splice(at, 1));
  else letGo(at);
}

/**
 * The text in the free voice, made on this device; null while the voice is not on it. `bring`:
 * then it is sent for.
 */
export async function makeClip(
  text: string,
  lang: VoiceLang,
  bring = true,
): Promise<MadeClip | null> {
  const before = await kept(text, lang);
  if (before) return before;
  if (open[lang] !== "ready") {
    const here = bring ? bringVoice(lang) : false;
    if (!onlyThisVoice(lang) || !(await here)) return null;
  }
  if (busy) {
    const name = nameOf(text, lang);
    const only = onlyThisVoice(lang);
    if (name === wanted && !only) return null;
    if (line.length >= MAX_WAITING) letGo(line.findIndex((one) => one.name !== wanted));
    const go = await new Promise<boolean>((go) =>
      name === wanted ? line.unshift({ name, go }) : line.push({ name, go }),
    );
    if (!go) return null;
  }
  busy = true;
  try {
    const answer = await ask(lang, text);
    if (answer.kind === "done") {
      const clip = { audio: answer.audio, rate: answer.rate, words: answer.words };
      void keep(text, lang, clip);
      return clip;
    }
    // Asking again for every card would not help.
    if (answer.kind === "failed" && !broken && !/nothing to say/.test(answer.reason))
      giveUp(answer.reason);
    return null;
  } finally {
    nextInLine();
  }
}
