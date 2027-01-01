// The free voice that says the learner's cards, the lessons' words and the Repeat game's sentences:
// Thorsten for German, Heart for English, Siwis for French, Dora for Spanish, Michael for Armenian, Ono
// Anna for Japanese and Sohee for Korean (all open models). Three places, in order:
// 1. recorded once by scripts/voice-library: /api/voice, or beside the site for Repeat's sentences;
// 2. made on the learner's own device by the very same voice, once that voice is on it (maker.ts);
//    Armenian by another one, since Michael's is too heavy for a phone, and Japanese and Korean never,
//    since theirs are far too heavy;
// 3. the browser's own voice, at once, while the free voice is still on its way or cannot come. Most
//    devices have none for Armenian: there the learner waits for 2, and the page says so.
// No paid voice is ever asked.
import { textKey } from "@/lib/shadowing/cards";
import { clipWords, guessWords, type WordTimes } from "@/lib/shadowing/clip";
import { shownWords } from "@/lib/shadowing/words";
import { browserVoice, playClip, playInCall, wavFile } from "./audio";
import { BUNDLED } from "./bundled";
import { hurryClip, makeClip, onlyThisVoice } from "./maker";
import { isVoiceLang } from "./phonemes";
import { clipUrl, type RecordedLang } from "./voice-files";

export const SLOW = 0.75;
/** The recordings are MP3 of 48 kbit a second. */
const BYTES_A_SECOND = 6000;
/** A card being waited for is not kept longer than this: the browser's voice says it instead. */
const PATIENCE_MS = 3000;
const KEPT = 80;

type Clip = { address: string; words: WordTimes };
const clips = new Map<string, Promise<Clip | null>>();

function clipOf(text: string, file: Blob, seconds: number, times: WordTimes | null): Clip {
  const fits = times?.length === shownWords(text).length;
  return {
    address: URL.createObjectURL(file),
    words: fits && times ? times : guessWords(text, seconds),
  };
}

/** Whether the clip ships with the site itself (the Repeat game's sentences). */
const bundled = (key: string, lang: RecordedLang) =>
  (lang === "de" || lang === "en") && BUNDLED[lang].includes(key);

/** The recording's address. A card may write an Armenian word with a capital or a full stop. */
async function recordedAt(text: string, lang: RecordedLang): Promise<string | null> {
  const key = textKey(text);
  if (bundled(key, lang)) return `/voice/${lang}/${key}.mp3`;
  const bare = text.trim().replace(/[։:.]$/, "");
  const forms = lang === "hy" ? [text, bare, `${bare}։`, bare.toLowerCase()] : [text];
  for (const form of forms) {
    const address = await clipUrl(textKey(form), lang);
    if (address) return address;
  }
  return null;
}

async function recorded(text: string, lang: RecordedLang): Promise<Clip | null> {
  try {
    const address = await recordedAt(text, lang);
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

async function made(text: string, lang: RecordedLang, bring: boolean): Promise<Clip | null> {
  if (!isVoiceLang(lang)) return null; // the device's own voice reads Japanese and Korean better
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
  lang: RecordedLang,
  { bring = true }: Bring = {},
): Promise<Clip | null> {
  const id = `${lang}:${text}`;
  const known = clips.get(id);
  if (known) return known;
  const job = recorded(text, lang).then(async (clip) => {
    if (clip) return clip;
    // An Armenian recording that did not come this once is not worth the voice's 89 MB.
    const missed = lang === "hy" && (await recordedAt(text, lang)) !== null;
    return made(text, lang, bring && !missed);
  });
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
export async function peekVoice(text: string, lang: RecordedLang): Promise<void> {
  if (await recordedAt(text, lang)) await prepareVoice(text, lang);
}

/**
 * "blocked": nothing was heard; the browser wants a tap first, or something took the sound away.
 * "no-voice": this device cannot say the language (see voiceTrouble in maker.ts).
 */
export type Said = "said" | "stopped" | "blocked" | "no-voice";

/** Whose voice said it: "browser" when neither a recording nor this device had it in time. */
export type SaidBy = "voice" | "browser";

/**
 * Says the text; `onWord` gets how many words have started.
 */
export async function sayText(
  text: string,
  lang: RecordedLang,
  opts: {
    signal: AbortSignal;
    pace?: number;
    /** The voice starts now. */
    onStart?: (by: SaidBy) => void;
    onWord?: (started: number) => void;
    /** A call is on: the page stays set up for its microphone. */
    inCall?: boolean;
  } & Bring,
): Promise<Said> {
  const { signal, pace = 1, onStart, onWord, bring, inCall = false } = opts;
  const job = prepareVoice(text, lang, { bring });
  if (isVoiceLang(lang)) hurryClip(text, lang);
  const only = onlyThisVoice(lang);
  const clip = await Promise.race([
    job,
    new Promise<null>((resolve) => {
      if (only) signal.addEventListener("abort", () => resolve(null), { once: true });
      else setTimeout(() => resolve(null), PATIENCE_MS);
    }),
  ]);
  if (signal.aborted) return "stopped";
  let heard: boolean;
  if (clip && inCall) {
    onStart?.("voice");
    heard = await playInCall(clip.address, signal);
  } else if (clip) {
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
  } else if (onlyThisVoice(lang)) {
    return "no-voice"; // another language's voice would only guess at the letters
  } else {
    onStart?.("browser");
    heard = await browserVoice(text, lang, { signal, pace, onWord, inCall });
  }
  return signal.aborted ? "stopped" : heard ? "said" : "blocked";
}
