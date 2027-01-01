// Where the free voice's big files are: one release of the site's own public repository, reached
// through /api/voice (src/routes/api/voice), a stretch of a file at a time. Nobody has to copy
// anything: a page that is live can speak. The site also keeps its own copy, piece by piece, in the
// word-audio storage (see `keep` in that route), for the day the repository is not public.
import type { VoiceLang } from "./phonemes.ts";

/** The languages that the site has recordings in; Japanese and Korean are not made on a device. */
export type RecordedLang = VoiceLang | "ja" | "ko";

export const VOICE_RELEASE =
  "https://github.com/abdalrhmanshahin391-pixel/newppp-021b6845/releases/download/shadowing-voice-v1";

/**
 * The only files /api/voice hands out: every recorded clip end to end, and the voice models. What
 * it answers is kept for good, so a changed file needs a new name on the left.
 */
export const VOICE_FILES: Record<string, string> = {
  "clips-de": "clips-de.bin",
  "clips-en": "clips-en.bin",
  "clips-hy": "clips-hy.bin",
  "clips-fr": "clips-fr-3.bin",
  "clips-es": "clips-es.bin",
  "clips-ja": "clips-ja.bin",
  "clips-ko": "clips-ko.bin",
  "model-de": "de.onnx",
  "model-en": "en.onnx",
  "model-hy": "hy.onnx",
};
/** The files are cut here: the storage takes no larger file, and no stretch crosses a cut. */
export const PIECE = 1_900_000;
export const pieceName = (file: string, from: number) =>
  `shadowing/v2/${file}-${String(Math.floor(from / PIECE)).padStart(2, "0")}.mp3`;

/** "0-99" as [0, 99]; null for anything that is not a sensible stretch. */
export function readStretch(range: string): [number, number] | null {
  const found = /^(\d{1,10})-(\d{1,10})$/.exec(range);
  if (!found) return null;
  const [from, to] = [Number(found[1]), Number(found[2])];
  return to >= from && Math.floor(from / PIECE) === Math.floor(to / PIECE) ? [from, to] : null;
}

const stretchUrl = (file: string, from: number, to: number) => `/api/voice/${file}/${from}-${to}`;
/** French and Spanish are said by the same model as English, in a voice of their own. */
export type Model = "de" | "en" | "hy";
export const modelOf = (lang: VoiceLang): Model => (lang === "fr" || lang === "es" ? "en" : lang);
export const modelUrl = (lang: VoiceLang, from: number, to: number) =>
  stretchUrl(`model-${modelOf(lang)}`, from, to);

// ── Which clip is where ──
/** textKey() is cut to this many letters in the list of clips. */
export const KEY_LETTERS = 7;
type Clips = Map<string, [from: number, to: number]>;

/**
 * The list written by scripts/voice-library/pack.mjs: "<key> <bytes>" in the order of the file;
 * "- <bytes>" is empty room before a cut.
 */
export function readClips(list: string): Clips {
  const clips: Clips = new Map();
  let at = 0;
  for (const line of list.split("\n")) {
    const [key, size] = line.split(" ");
    const bytes = Number(size);
    if (!key || !bytes) continue;
    if (key !== "-") clips.set(key, [at, at + bytes - 1]);
    at += bytes;
  }
  return clips;
}

const lists = new Map<RecordedLang, Promise<Clips>>();
/** The address of a text's recording, or null when nobody recorded it. */
export async function clipUrl(key: string, lang: RecordedLang): Promise<string | null> {
  let list = lists.get(lang);
  if (!list) {
    list = fetch(`/voice/${lang}.txt`).then(async (response) => {
      if (!response.ok) throw new Error(`voice list ${response.status}`);
      return readClips(await response.text());
    });
    lists.set(lang, list);
    list.catch(() => lists.delete(lang));
  }
  const place = (await list.catch(() => null))?.get(key.slice(0, KEY_LETTERS));
  return place ? stretchUrl(`clips-${lang}`, ...place) : null;
}
