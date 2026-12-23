// The free voice that says the learner's cards and the Repeat game's sentences: Thorsten for
// German, Heart for English (both open models). Three places, in order:
// 1. recorded once by scripts/voice-library and kept in the site's word-audio storage, or beside
//    the site itself for the Repeat sentences;
// 2. made on the learner's own device by the very same voice, for a card nobody recorded;
// 3. the browser's own voice, when the device can do neither; the page says so.
// No paid voice is ever asked.
import { textKey, type ShadowLang } from "@/lib/shadowing/cards";
import { clipWords, guessWords, stretch, type WordTimes } from "@/lib/shadowing/clip";
import { voiceFileUrl } from "@/lib/shadowing/voice-library";
import { audio, browserVoice, playBuffer } from "./audio";
import { BUNDLED } from "./bundled";
import { hurryClip, makeClip } from "./maker";

const SLOW = 0.72;

type Clip = { buffer: AudioBuffer; words: WordTimes; slow?: AudioBuffer };
const clips = new Map<string, Promise<Clip | null>>();

const clipOf = (text: string, buffer: AudioBuffer, times: WordTimes | null): Clip => ({
  buffer,
  words:
    times?.length === text.split(/\s+/).filter(Boolean).length
      ? times
      : guessWords(text, buffer.duration),
});

async function recorded(text: string, lang: ShadowLang): Promise<Clip | null> {
  const c = audio();
  if (!c) return null;
  try {
    const key = textKey(text);
    const file = `${lang}/${key}.mp3`;
    const beside = BUNDLED[lang].includes(key);
    const response = await fetch(beside ? `/voice/${file}` : voiceFileUrl(file));
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    const times = clipWords(data);
    return clipOf(text, await c.decodeAudioData(data), times);
  } catch {
    return null;
  }
}

async function made(text: string, lang: ShadowLang): Promise<Clip | null> {
  const clip = await makeClip(text, lang);
  const c = audio();
  if (!clip || !c) return null;
  const buffer = c.createBuffer(1, clip.audio.length, clip.rate);
  buffer.copyToChannel(clip.audio, 0);
  return clipOf(text, buffer, clip.words);
}

/** Starts getting a text's voice ready (call for the next cards while this one plays). */
export function prepareVoice(text: string, lang: ShadowLang): Promise<Clip | null> {
  const id = `${lang}:${text}`;
  const known = clips.get(id);
  if (known) return known;
  const job = recorded(text, lang).then((clip) => clip ?? made(text, lang));
  clips.set(id, job);
  // A failure is not remembered: the next try asks again.
  void job.then((clip) => {
    if (!clip) clips.delete(id);
  });
  return job;
}

function slowed(clip: Clip): AudioBuffer {
  const c = audio();
  if (clip.slow || !c) return clip.slow ?? clip.buffer;
  const { buffer } = clip;
  const data = stretch(buffer.getChannelData(0), buffer.sampleRate, SLOW);
  clip.slow = c.createBuffer(1, data.length, buffer.sampleRate);
  clip.slow.getChannelData(0).set(data);
  return clip.slow;
}

/** Whose voice said it: "browser" when neither a recording nor this device could. */
export type SaidBy = "voice" | "browser";

/** Says the text; `onWord` gets how many words have started. Resolves at the end, or when stopped. */
export async function sayText(
  text: string,
  lang: ShadowLang,
  opts: {
    signal: AbortSignal;
    slow?: boolean;
    /** The clip is ready and starts now. */
    onStart?: (by: SaidBy) => void;
    onWord?: (started: number) => void;
  },
): Promise<void> {
  const { signal, slow, onStart, onWord } = opts;
  const job = prepareVoice(text, lang);
  hurryClip(text, lang);
  const clip = await job;
  if (signal.aborted) return;
  onStart?.(clip ? "voice" : "browser");
  if (!clip) {
    // The browser's voice tells nothing about its place, so the whole text is lit.
    onWord?.(Infinity);
    return browserVoice(text, signal, lang);
  }
  const pace = slow ? SLOW : 1;
  let last = -1;
  await playBuffer(slow ? slowed(clip) : clip.buffer, signal, 0, (seconds) => {
    const started = clip.words.filter(([start]) => start / pace <= seconds).length;
    if (started !== last) onWord?.((last = started));
  });
}
