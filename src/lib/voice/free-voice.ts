// The free voice that says the learner's cards and the Repeat game's sentences: Thorsten for
// German, Heart for English (both open models). Three places, in order:
// 1. recorded once by scripts/voice-library: /api/voice, or beside the site for Repeat's sentences;
// 2. made on the learner's own device by the very same voice, once that voice is on it (maker.ts);
// 3. the browser's own voice, at once, while the free voice is still on its way or cannot come.
// No paid voice is ever asked. Armenian has only the first: where nothing is recorded, sayText answers
// "blocked" and says nothing, since a browser without an Armenian voice reads the letters wrongly.
import { textKey, type ShadowLang } from "@/lib/shadowing/cards";
import { clipWords, guessWords, type WordTimes } from "@/lib/shadowing/clip";
import { browserVoice, playClip, wavFile } from "./audio";
import { BUNDLED } from "./bundled";
import { hurryClip, makeClip } from "./maker";
import { clipUrl, type ClipLang } from "./voice-files";

export const SLOW = 0.75;
/** The recordings are MP3 of 48 kbit a second. */
const BYTES_A_SECOND = 6000;
/** A card being waited for is not kept longer than this: the browser's voice says it instead. */
const PATIENCE_MS = 3000;
const KEPT = 80;

type Clip = { address: string; words: WordTimes };
const clips = new Map<string, Promise<Clip | null>>();

function clipOf(text: string, file: Blob, seconds: number, times: WordTimes | null): Clip {
  const fits = times?.length === text.split(/\s+/).filter(Boolean).length;
  return {
    address: URL.createObjectURL(file),
    words: fits && times ? times : guessWords(text, seconds),
  };
}

async function recorded(text: string, lang: ClipLang): Promise<Clip | null> {
  try {
    const key = textKey(text);
    const address = lang !== "hy" && BUNDLED[lang].includes(key)
      ? `/voice/${lang}/${key}.mp3`
      : await clipUrl(key, lang);
    if (!address) return null;
    const response = await fetch(address);
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    const file = new Blob([data], { type: "audio/mpeg" });
    return clipOf(text, file, data.byteLength / BYTES_A_SECOND, clipWords(data));
  } catch {
    return null;
  }
}

async function made(text: string, lang: ClipLang, bring: boolean): Promise<Clip | null> {
  if (lang === "hy") return null;
  const clip = await makeClip(text, lang, bring);
  if (!clip) return null;
  const file = wavFile(clip.audio, clip.rate);
  return clipOf(text, file, clip.audio.length / clip.rate, clip.words);
}

/** False on a page that is not worth 115 MB: it uses the voice only if the device has it. */
type Bring = { bring?: boolean };

/** Starts getting a text's voice ready (call for the next cards while this one plays). */
export function prepareVoice(
  text: string,
  lang: ClipLang,
  { bring = true }: Bring = {},
): Promise<Clip | null> {
  const id = `${lang}:${text}`;
  const known = clips.get(id);
  if (known) return known;
  const job = recorded(text, lang).then((clip) => clip ?? made(text, lang, bring));
  clips.set(id, job);
  // A failure is not remembered: the next try asks again.
  void job.then((clip) => {
    if (!clip) clips.delete(id);
  });
  if (clips.size > KEPT) {
    const [oldest, old] = clips.entries().next().value!;
    clips.delete(oldest);
    // Later, in case it is the one being heard.
    void old.then((clip) => clip && setTimeout(() => URL.revokeObjectURL(clip.address), 60_000));
  }
  return job;
}

/** Before a tap: fetches the text only if it was recorded, so looking at a page costs very little. */
export async function peekVoice(text: string, lang: ShadowLang): Promise<void> {
  const key = textKey(text);
  if (BUNDLED[lang].includes(key) || (await clipUrl(key, lang))) await prepareVoice(text, lang);
}

/** Whose voice said it: "browser" when neither a recording nor this device had it in time. */
export type SaidBy = "voice" | "browser";

/**
 * Says the text; `onWord` gets how many words have started. "blocked" means that nothing was heard:
 * the browser wants a tap first, or something took the sound away.
 */
export async function sayText(
  text: string,
  lang: ClipLang,
  opts: {
    signal: AbortSignal;
    pace?: number;
    /** The voice starts now. */
    onStart?: (by: SaidBy) => void;
    onWord?: (started: number) => void;
  } & Bring,
): Promise<"said" | "stopped" | "blocked"> {
  const { signal, pace = 1, onStart, onWord, bring } = opts;
  const job = prepareVoice(text, lang, { bring });
  if (lang !== "hy") hurryClip(text, lang);
  const clip = await Promise.race([
    job,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), PATIENCE_MS)),
  ]);
  if (signal.aborted) return "stopped";
  let heard: boolean;
  if (clip) {
    onStart?.("voice");
    let last = -1;
    heard = await playClip(clip.address, {
      signal,
      pace,
      onTime: (seconds) => {
        const started = clip.words.filter(([start]) => start <= seconds).length;
        if (started !== last) onWord?.((last = started));
      },
    });
  } else if (lang === "hy") heard = false;
  else {
    onStart?.("browser");
    heard = await browserVoice(text, lang, { signal, pace, onWord });
  }
  return signal.aborted ? "stopped" : heard ? "said" : "blocked";
}
