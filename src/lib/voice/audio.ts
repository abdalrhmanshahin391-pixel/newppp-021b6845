// What the speaking pages (Repeat and Shadowing) play through, made for an iPad's rules:
// - nothing may sound before a tap, so wakeAudio() runs inside the "Start" tap and opens all three
//   ways of making sound at once: the player, the game tones and the browser's own voice;
// - the ringer switch mutes a page unless it says it is a player ("playback"), and a page that says
//   so may not use the microphone, so the page says which of the two it is doing each time;
// - every way of playing answers whether anything was really heard, so a page never goes on to
//   "now you" after a silence.

import { COURSE_LANGUAGES, courseLanguage } from "@/lib/course-language";
import { plainJapanese } from "@/lib/japanese";
import { wordsBegun } from "@/lib/shadowing/words";

/** The language tag speech recognisers and browser voices go by. */
export const SPEECH_TAG: Record<"en" | "de", string> = { en: "en-US", de: "de-DE" };

/** The same for any language: a course's own tag, else the code as it is. */
export function speechTag(lang: string): string {
  if (lang === "en" || lang === "de") return SPEECH_TAG[lang];
  const course = courseLanguage(lang);
  return course ? COURSE_LANGUAGES[course].speech : lang;
}

// ---------- Speaking or listening ------------------------------------------------------------

function sessionFor(use: "playback" | "auto") {
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (!session || session.type === use) return;
  try {
    session.type = use;
  } catch {
    /* an older Safari: it decides by itself */
  }
}

/** The page has nothing more to say: whatever comes next, a call included, finds the sound free. */
export const restAudio = () => sessionFor("auto");

let micInUse: Promise<void> | null = null;
/** Call before opening the microphone; call the answer once it is closed again. */
export function holdMic(): () => void {
  sessionFor("auto");
  let free = () => {};
  const held = new Promise<void>((resolve) => (free = resolve));
  micInUse = held;
  return () => {
    if (micInUse === held) micInUse = null;
    free();
  };
}
/** Resolves when the microphone is closed, so the voice does not come out in "call" sound. */
const micFree = () =>
  micInUse && Promise.race([micInUse, new Promise((resolve) => setTimeout(resolve, 600))]);

// ---------- The three ways ---------------------------------------------------------------------

let ctx: AudioContext | null = null;
export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx?.state === "closed") ctx = null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  // Not only "suspended": Safari also has "interrupted", after a call or the microphone.
  if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  return ctx;
}

let element: HTMLAudioElement | null = null;
/** One player for every clip: a player that a tap has started may be started again without one. */
function player(): HTMLAudioElement {
  element ??= new Audio();
  element.preload = "auto";
  return element;
}

/** A clip of samples as a file the player can take. */
export function wavFile(samples: Float32Array, rate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, word: string) =>
    [...word].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) =>
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true),
  );
  return new Blob([view.buffer], { type: "audio/wav" });
}

/**
 * Settles when the player has started its silent clip, or read it where the device refuses to play:
 * only then may it be given another, since a Safari that loses a clip while it opens can freeze.
 */
let waking: Promise<unknown> | null = null;
let silence = "";
let voiceWoken = false;
/** Called inside a tap, before anything waits: from here on the page may sound without one. */
export function wakeAudio(): void {
  if (typeof window === "undefined") return;
  sessionFor("playback");
  const c = audio();
  if (c) {
    const source = c.createBufferSource();
    source.buffer = c.createBuffer(1, 1, 22050);
    source.connect(c.destination);
    source.start();
  }
  const at = player();
  if (at.paused) {
    silence ||= URL.createObjectURL(wavFile(new Float32Array(1200), 24000));
    at.src = silence;
    const read = new Promise((resolve) => {
      at.addEventListener("loadeddata", resolve, { once: true });
      at.addEventListener("error", resolve, { once: true });
    });
    waking = at.play().catch(() => read);
  }
  if (!voiceWoken && "speechSynthesis" in window) {
    voiceWoken = true;
    const breath = new SpeechSynthesisUtterance(" ");
    breath.volume = 0;
    window.speechSynthesis.speak(breath);
  }
}

/** True once it was heard to the end, or stopped on purpose; false when it would not sound. */
export type Heard = Promise<boolean>;

/** The clip must be moving by then, or it is not coming. */
const STUCK_MS = 2500;

export async function playClip(
  address: string,
  opts: {
    signal: AbortSignal;
    /** 0.75 = slower, with the same pitch. */
    pace?: number;
    /** Told where the clip is, in its own seconds, on every frame drawn while it plays. */
    onTime?: (seconds: number) => void;
  },
): Heard {
  const { signal, pace = 1, onTime } = opts;
  await micFree();
  if (waking) await Promise.race([waking, new Promise((resolve) => setTimeout(resolve, 400))]);
  waking = null;
  if (signal.aborted) return true;
  sessionFor("playback");
  const at = player();
  return new Promise<boolean>((resolve) => {
    let frame = 0;
    let over = false;
    const finish = (heard: boolean) => {
      if (over) return;
      over = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(stuck);
      at.onended = at.onerror = at.onpause = null;
      signal.removeEventListener("abort", stop);
      resolve(heard);
    };
    const stop = () => {
      at.onpause = null;
      at.pause();
      finish(true);
    };
    const stuck = window.setTimeout(() => {
      if (at.currentTime > 0) return;
      stop();
      over = false;
      finish(false);
    }, STUCK_MS);
    // Checked, because an event of the clip before may still arrive.
    at.onended = () => at.ended && finish(true);
    at.onerror = () => finish(false);
    // Paused by the device (a call, Siri, another app): not heard to the end.
    at.onpause = () => {
      if (at.paused && !at.ended) finish(false);
    };
    signal.addEventListener("abort", stop);
    at.defaultPlaybackRate = pace;
    at.src = address;
    at.playbackRate = pace;
    at.preservesPitch = true;
    at.play().catch(() => finish(false));
    if (onTime) {
      const tick = () => {
        onTime(at.currentTime);
        frame = requestAnimationFrame(tick);
      };
      tick();
    }
  });
}

/** A clip during a call: beside its sound, since the player would take the page's microphone away. */
export async function playInCall(address: string, signal: AbortSignal): Heard {
  const ctx = audio();
  if (!ctx) return false;
  try {
    const sound = await ctx.decodeAudioData(await (await fetch(address)).arrayBuffer());
    if (signal.aborted) return true;
    const source = ctx.createBufferSource();
    source.buffer = sound;
    source.connect(ctx.destination);
    return await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), sound.duration * 1000 + STUCK_MS);
      source.onended = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      signal.addEventListener("abort", () => source.stop(), { once: true });
      source.start();
    });
  } catch {
    return false;
  }
}

const quiet = new Map<number, string>();
/**
 * A pause between two clips, played as silence: a page whose screen is locked is put to sleep when
 * its sound stops, so a timer would never wake it for the next clip.
 */
export async function playQuiet(ms: number, signal: AbortSignal): Promise<void> {
  const tenths = Math.max(1, Math.round(ms / 100));
  let address = quiet.get(tenths);
  if (!address) {
    address = URL.createObjectURL(wavFile(new Float32Array(tenths * 800), 8000));
    quiet.set(tenths, address);
  }
  const began = performance.now();
  await playClip(address, { signal });
  const left = ms - (performance.now() - began);
  if (left > 60 && !signal.aborted) await new Promise((resolve) => setTimeout(resolve, left));
}

/** Kept while it speaks: Safari forgets an utterance that nothing points at, and never ends it. */
let speaking: SpeechSynthesisUtterance | null = null;
/** Asked once early: the list of voices arrives a moment after the first question. */
if (typeof window !== "undefined" && "speechSynthesis" in window)
  window.speechSynthesis.getVoices();

const named = (v: SpeechSynthesisVoice) => (v.lang ?? "").toLowerCase().replace("_", "-");
const voicesOf = (lang: string) =>
  window.speechSynthesis.getVoices().filter((v) => `${named(v)}-`.startsWith(`${lang}-`));

/**
 * Whether the device has a voice for the language: without one it would read the words as if they
 * were in its own. A device that lists no voices at all is let try.
 */
export async function deviceSpeaks(lang: string): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  for (let waited = 0; !synth.getVoices().length && waited < 1000; waited += 100)
    await new Promise((resolve) => setTimeout(resolve, 100));
  return !synth.getVoices().length || voicesOf(lang).length > 0;
}

function bestVoice(lang: string): SpeechSynthesisVoice | undefined {
  const tag = speechTag(lang).toLowerCase();
  const fits = voicesOf(lang).filter((v) => !/eloquence|espeak/i.test(v.voiceURI));
  const score = (v: SpeechSynthesisVoice) =>
    (named(v) === tag ? 4 : 0) +
    (/premium|enhanced/i.test(v.voiceURI + v.name) ? 3 : 0) +
    (/anna|samantha|google|natural/i.test(v.name) ? 2 : 0);
  return fits.sort((a, b) => score(b) - score(a))[0];
}

const STOP_MS = 80;
let stoppedAt = -STOP_MS;

/** The browser's own voice. */
export async function browserVoice(
  text: string,
  lang: string,
  opts: {
    signal: AbortSignal;
    pace?: number;
    onWord?: (started: number) => void;
    /** A call is on: the page stays set up for its microphone. */
    inCall?: boolean;
  },
): Heard {
  const { signal, pace = 1, onWord, inCall = false } = opts;
  if (!("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  await micFree();
  // Stopping only what is really speaking: Safari drops a sentence that follows a needless stop.
  if (synth.speaking || synth.pending) {
    synth.cancel();
    stoppedAt = performance.now();
  }
  const sinceStop = performance.now() - stoppedAt;
  if (sinceStop < STOP_MS) await new Promise((go) => setTimeout(go, STOP_MS - sinceStop));
  if (signal.aborted) return true;
  if (!inCall) sessionFor("playback");
  return new Promise<boolean>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(plainJapanese(text));
    speaking = utterance;
    utterance.lang = speechTag(lang);
    utterance.rate = 0.95 * pace;
    const voice = bestVoice(lang);
    if (voice) utterance.voice = voice;
    let over = false;
    let started = false;
    const finish = (heard: boolean) => {
      if (over) return;
      over = true;
      window.clearTimeout(stuck);
      window.clearTimeout(guard);
      signal.removeEventListener("abort", stop);
      if (speaking === utterance) speaking = null;
      resolve(heard);
    };
    const stop = () => {
      synth.cancel();
      stoppedAt = performance.now();
      finish(true);
    };
    const stuck = window.setTimeout(() => {
      if (started) return;
      synth.cancel();
      finish(false);
    }, STUCK_MS);
    // Some browsers never say that they finished: a generous guess of the sentence's length.
    const guard = window.setTimeout(() => finish(started), 4000 + (text.length * 130) / pace);
    utterance.onstart = () => {
      started = true;
    };
    utterance.onboundary = (event) => {
      if (event.name && event.name !== "word") return;
      onWord?.(wordsBegun(text, event.charIndex));
    };
    utterance.onend = () => finish(started);
    utterance.onerror = () => finish(false);
    signal.addEventListener("abort", stop);
    synth.speak(utterance);
    if (synth.paused) synth.resume();
  });
}
