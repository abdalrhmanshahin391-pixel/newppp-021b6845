// The page's side of maker.worker.ts: asks for a text in the free voice, keeps every clip on the
// device, and tells the page how far the first download is.
import type { WordTimes } from "@/lib/shadowing/clip";
import { textKey } from "@/lib/shadowing/cards";
import { VOICE_FOLDER, voiceFileUrl } from "@/lib/shadowing/voice-library";
import type { MakerReply, MakerRequest } from "./maker-messages";
import type { VoiceLang } from "./phonemes";

export type MadeClip = { audio: Float32Array<ArrayBuffer>; rate: number; words: WordTimes | null };

const CACHE = "uzywa-made-voice-v1";
const MAX_KEPT = 500;
/** A device that has not answered by then is too slow for this: the browser's voice steps in. */
const PATIENCE_MS = 90_000;

let worker: Worker | null = null;
/** Set after a failure that would only repeat (no model yet, no memory): stops asking this visit. */
let broken = false;
let nextId = 0;
const waiting = new Map<number, (reply: MakerReply) => void>();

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

function giveUp(reason: string) {
  broken = true;
  worker?.terminate();
  worker = null;
  setShare(null);
  const left = [...waiting.entries()];
  waiting.clear();
  left.forEach(([id, answer]) => answer({ id, kind: "failed", reason }));
}

const address = (text: string, lang: VoiceLang) =>
  `/__made-voice/${VOICE_FOLDER}/${lang}/${textKey(text)}`;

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

/** Texts waiting their turn: one is made at a time, and the one on the screen goes first. */
const line: { name: string; go: () => void }[] = [];
let wanted = "";
let busy = false;
const nameOf = (text: string, lang: VoiceLang) => `${lang}:${text}`;
function nextInLine() {
  const first = line.findIndex((one) => one.name === wanted);
  const [next] = line.splice(Math.max(0, first), 1);
  busy = Boolean(next);
  next?.go();
}
/** The learner is waiting for this one now: it is made before the ones prepared ahead. */
export function hurryClip(text: string, lang: VoiceLang): void {
  wanted = nameOf(text, lang);
}

/** The text in the free voice, made on this device; null when this device cannot. */
export async function makeClip(text: string, lang: VoiceLang): Promise<MadeClip | null> {
  const before = await kept(text, lang);
  if (before) return before;
  if (busy) await new Promise<void>((go) => line.push({ name: nameOf(text, lang), go }));
  busy = true;
  try {
    return await makeNow(text, lang);
  } finally {
    nextInLine();
  }
}

async function makeNow(text: string, lang: VoiceLang): Promise<MadeClip | null> {
  const at = theWorker();
  if (!at) return null;
  const id = (nextId += 1);
  const answer = await new Promise<MakerReply>((resolve) => {
    let timer = 0;
    const patience = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => giveUp("too slow"), PATIENCE_MS);
    };
    patience();
    waiting.set(id, (reply) => {
      if (reply.kind === "progress") {
        patience();
        setShare(reply.share < 1 ? reply.share : null);
        return;
      }
      window.clearTimeout(timer);
      waiting.delete(id);
      resolve(reply);
    });
    const request: MakerRequest = { id, lang, text, model: voiceFileUrl("engine") };
    at.postMessage(request);
  });
  if (answer.kind !== "done") {
    // No model on the site yet, or no memory for it: asking again for every card would not help.
    if (
      answer.kind === "failed" &&
      /voice model|memory|alloc|the voice|import/i.test(answer.reason)
    )
      if (!broken) giveUp(answer.reason);
    return null;
  }
  const clip = { audio: answer.audio, rate: answer.rate, words: answer.words };
  void keep(text, lang, clip);
  return clip;
}
