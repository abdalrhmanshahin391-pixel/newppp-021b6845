// Turning text into the sounds the voice model reads, exactly as the recordings were made
// (scripts/voice-library/make.py), so a card said on the learner's device sounds the same as a
// recorded one. Pure: the pronunciation dictionary itself runs in maker.worker.ts.
import type { WordTimes } from "../shadowing/clip.ts";

/** The languages that a learner's own device can say in the site's voice. */
export type VoiceLang = "de" | "en" | "hy" | "fr" | "es";
export const isVoiceLang = (lang: string): lang is VoiceLang =>
  ["de", "en", "hy", "fr", "es"].includes(lang);

/** Says one stretch of text without punctuation: sounds joined by "_", words by spaces. */
export type Dictionary = (text: string, lang: VoiceLang) => string;

/** Two sounds said as one, in the single letters the model knows. */
const JOINED: Record<string, string> = {
  aɪ: "I",
  aʊ: "W",
  dz: "ʣ",
  dʒ: "ʤ",
  eɪ: "A",
  oʊ: "O",
  əʊ: "Q",
  ts: "ʦ",
  tʃ: "ʧ",
  ɔɪ: "Y",
};
const ENGLISH: Record<string, string> = {
  əl: "ᵊl",
  e: "A",
  ɚ: "əɹ",
  r: "ɹ",
  x: "k",
  ç: "k",
  ɐ: "ə",
  ɬ: "l",
  ɪə: "iə",
  ɜː: "ɜɹ",
  o: "ɔ",
  ɾ: "T",
  ʔ: "t",
};
/** Armenian sounds in the letters that the voice, which was never taught Armenian, says best. */
const ARMENIAN: Record<string, string> = {
  tsʰ: "ʦʰ",
  tʃʰ: "ʧʰ",
  aɪ: "aj",
  ɹ: "ɾ",
  χ: "xx",
  ʀ: "ʁ",
};
/** Words the dictionary reads wrongly, with the right sounds (the same list as in make.py). */
const FIXES: [string, string][] = [
  ["vɛɡlˈeːɡən", "vˈɛklˌeːɡən"],
  ["kɾˈankən", "kɾˈaŋkən"],
];

function sound(unit: string, lang: VoiceLang): string {
  const stress = /^[ˈˌ]*/.exec(unit)?.[0] ?? "";
  const bare = unit.slice(stress.length);
  if (lang === "hy") return stress + (ARMENIAN[bare] ?? JOINED[bare] ?? bare);
  if (JOINED[bare]) return stress + JOINED[bare];
  if (lang !== "en") return unit;
  return stress + (ENGLISH[bare] ?? bare.replace(/ː|\u0303|\u0329|ʲ/g, ""));
}

/** A lone word gets a full stop, so the voice ends it as a finished word. */
export function asSpoken(text: string): string {
  const bare = text.replace(/[:;,–—-]+$/, "").trim();
  return /[.!?]$/.test(bare) ? bare : `${bare}.`;
}

/** Armenian writes its full stop, comma and question mark with signs of its own. */
const plainMarks = (text: string) =>
  (/՞/.test(text) ? text.replace(/[։:.]?\s*$/, "?") : text)
    .replace(/[՛՜՞«»]/g, "")
    .replace(/\s+[–—-]\s+/g, ", ")
    .replace(/։/g, ".")
    .replace(/՝/g, ",");

/**
 * French words that the dictionary reads as if they were English ("dos", "pull"), by a rule that does
 * not hold for them ("tempérament") or without their meaning ("dormir plus"): written the way they are
 * said. Found by holding every word of the lessons against Wiktionary's pronunciations. A word stays one
 * word, since the page lights the words up one by one.
 */
const FRENCH: [RegExp, string][] = (
  [
    ["allons-y", "allonzi"],
    ["vas-y", "vazi"],
    ["dos", "dau"],
    ["pulls?", "pule"],
    ["football", "foutebole"],
    ["rythmes?", "ritme"],
    ["dilemme(s?)", "dilème$1"],
    ["scoops?", "scoupe"],
    ["stress", "stresse"],
    ["tempéraments?", "tempéramant"],
    ["écosystème(s?)", "écossistème$1"],
    ["algorithme(s?)", "algoritme$1"],
    ["cursus", "curçusse"],
    ["laids?", "laie"],
    ["maths", "mates"],
    ["menthe", "mante"],
    ["mythe(s?)", "mite$1"],
    ["métis", "métisse"],
    ["parkings?", "parkinngue"],
    ["placebo(s?)", "placébo$1"],
    ["polyvalents?", "polyvalant"],
    ["égyptien(ne)?(s?)", "égypcien$1$2"],
    ["bruns", "brun"],
    ["habitions", "habityons"],
    ["jeun", "j'un"],
    ["toast(s?)", "toste$1"],
    ["emprunts?", "emprun"],
    ["assieds-toi", "assié-toi"],
    ["joues", "joue"],
    ["cumulent", "cumule"],
    ["imposent", "impose"],
    ["stimulent", "stimule"],
    ["véhiculent", "véhicule"],
    ["pathos", "patosse"],
    ["week-end(s?)", "ouikènde$1"],
    ["greenwashing", "grine-ouachinngue"],
    ["co2", "cé-o-deux"],
    ["xiv", "quatorze"],
    ["xviie", "dix-septième"],
    ["amman", "ammane"],
    ["jérash", "jérache"],
    ["wadi", "ouadi"],
    ["rum", "roum"],
    ["nasser", "nassère"],
    ["versailles", "versaille"],
    ["fils(?= d['’])", "fisse"],
    ["tous(?= ceux)", "tout"],
    // "More", which is said to its last letter, and not "no more".
    ["(?<=(?<!en )de |le |au |fois |nettement |dormir |gagne )plus(?=\\s*(?:[.,!?:;]|$))", "pluss"],
    ["(?<=exporter |compte )plus", "pluss"],
  ] as const
).map(([word, said]) => [new RegExp(`(?<![\\p{L}\\d])${word}(?![\\p{L}\\d])`, "giu"), said]);

/** A text as the dictionary should see it. */
export const asRead = (text: string, lang: string): string =>
  lang === "fr" ? FRENCH.reduce((line, [word, said]) => line.replace(word, said), text) : text;

export function phonemesOf(text: string, lang: VoiceLang, dictionary: Dictionary): string {
  const parts = asSpoken(lang === "hy" ? plainMarks(text) : asRead(text, lang)).split(
    /(\s*[;:,.!?¡¿—…"«»“”()]+\s*)/,
  );
  let out = parts
    .map((part, i) => {
      if (i % 2 || !part.trim()) return part.trim() ? part : "";
      return dictionary(part, lang)
        .replace(/\([a-z-]+\)/g, "")
        .trim()
        .split(/\s+/)
        .map((word) =>
          word
            .split("_")
            .map((unit) => sound(unit, lang))
            .join(""),
        )
        .join(" ");
    })
    .join("")
    .trim()
    .replace(/-/g, "");
  if (lang === "en") out = out.replace(/ɹɹ/g, "ɹ");
  if (lang === "de") for (const [wrong, right] of FIXES) out = out.replaceAll(wrong, right);
  return out;
}

/**
 * The Armenian voice garbles a word that stands alone, and says it well after a few others. So it
 * thinks these first ("Now together we say in Armenian the word, …"), and its sound begins at the pause.
 */
const LEAD = "Հիմա միասին ասում ենք հայերեն բառը,";
export function leadFor(symbols: string[], lang: VoiceLang, dictionary: Dictionary): string {
  if (lang !== "hy" || (symbols.includes(" ") && symbols.length >= 14)) return "";
  return `${phonemesOf(LEAD, lang, dictionary).replace(/[.,]+$/, "")}, `;
}

/** Cuts a word out of the pause before it: at the last quiet moment between two samples. */
export function fromPause(audio: Float32Array, from: number, to: number): number {
  const [frame, step] = [240, 120];
  const level: number[] = [];
  for (let k = from; k + frame <= Math.min(to, audio.length); k += step) {
    let sum = 0;
    for (let i = k; i < k + frame; i += 1) sum += audio[i] * audio[i];
    level.push(Math.sqrt(sum / frame));
  }
  const quiet = Math.min(...level) * 1.5 + 1e-4;
  let last = level.length - 1;
  while (last > 0 && level[last] > quiet) last -= 1;
  return from + Math.max(0, last) * step;
}

/** When each word starts and ends, from how many frames every symbol took; null if they disagree. */
export function wordTimes(
  text: string,
  symbols: string[],
  frames: number[],
  seconds: number,
): WordTimes | null {
  if (frames.length !== symbols.length + 2) return null;
  const at = [0];
  for (const frame of frames) at.push(at[at.length - 1] + frame);
  const scale = seconds / (at[at.length - 1] || 1);
  const times: WordTimes = [];
  let begin = 1;
  [...symbols, " "].forEach((symbol, k) => {
    if (symbol !== " ") return;
    times.push([at[begin] * scale, at[k + 1] * scale]);
    begin = k + 2;
  });
  return times.length === text.split(/\s+/).filter(Boolean).length ? times : null;
}

/** Cuts the silence at both ends and evens the loudness; `start` is how much came off the front. */
export function tidy(audio: Float32Array, rate: number): { audio: Float32Array; start: number } {
  const frame = Math.round(rate * 0.02);
  const level: number[] = [];
  for (let k = 0; k + frame <= audio.length; k += frame) {
    let sum = 0;
    for (let i = k; i < k + frame; i += 1) sum += audio[i] * audio[i];
    level.push(Math.sqrt(sum / frame));
  }
  const top = Math.max(...level, 1e-9);
  const first = Math.max(
    0,
    level.findIndex((l) => l > 0.02 * top),
  );
  let last = level.length - 1;
  while (last > first && level[last] <= 0.02 * top) last -= 1;
  const from = Math.max(0, first * frame - Math.round(rate * 0.06));
  const cut = audio.slice(from, (last + 1) * frame + Math.round(rate * 0.12));
  const loud = level.filter((l) => l > 0.1 * top);
  const mean = Math.sqrt(loud.reduce((n, l) => n + l * l, 0) / (loud.length || 1));
  const peak = cut.reduce((n, v) => Math.max(n, Math.abs(v)), 1e-9);
  const gain = Math.min(0.1 / (mean || 1), 0.95 / peak);
  for (let i = 0; i < cut.length; i += 1) cut[i] *= gain;
  return { audio: cut, start: from / rate };
}
