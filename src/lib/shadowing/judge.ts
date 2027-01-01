// Shadowing's judge: from what the speech recogniser heard, says for every word whether it came
// out right, close (and which sound to fix) or not at all. Pure: no DOM.
// It gives no score: a recogniser hears words, not sounds, so a number out of 100 would be made up.
// Unlike Repeat's matcher (match.ts), one letter off is not forgiven when it is a sound Arabic
// speakers mix up ("schon" for "schön"): that slip is the very thing the learner came to fix.
import type { ShadowLang } from "./cards.ts";
import { japaneseWordsHeard } from "./judge-japanese.ts";
import { slipBetween, soundsOf } from "./sounds.ts";
import { shownWords } from "./words.ts";

export type WordState = "ok" | "near" | "miss";
/** The sound to work on: a letter group, or "length" (Hüte / Hütte), or "article" (der / die). */
export type JudgedWord = {
  text: string;
  state: WordState;
  heard?: string;
  sound?: string | null;
};
/** "silent": nothing usable was heard, so the try does not count. */
export type Verdict = "right" | "close" | "missing" | "other" | "silent";
export type Judged = { verdict: Verdict; words: JudgedWord[] };

/** German and English are compared by their letters, with the lists below; the others in sounds.ts. */
type ByLetters = "de" | "en";
const byLetters = (lang: ShadowLang): lang is ByLetters => lang === "de" || lang === "en";
const bySounds = (lang: ShadowLang): lang is "fr" | "es" | "ko" =>
  lang === "fr" || lang === "es" || lang === "ko";

const NUMBERS: Partial<Record<ShadowLang, string[]>> = {
  de: "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig".split(
    " ",
  ),
  en: "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  ),
  fr: "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt".split(
    " ",
  ),
  es: "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte".split(
    " ",
  ),
};

/** Written differently, spoken the same (or too alike for a recogniser): never a mistake. */
const SAME: Record<ByLetters, string[][]> = {
  de: [
    ["das", "dass"],
    ["seid", "seit"],
    ["wieder", "wider"],
    ["mehr", "meer"],
    ["wahr", "war"],
    ["viel", "fiel"],
    ["ist", "isst"],
    ["man", "mann"],
    ["rad", "rat"],
    ["okay", "ok"],
    ["gern", "gerne"],
    ["hab", "habe"],
    ["heut", "heute"],
  ],
  en: [
    ["to", "too", "two"],
    ["for", "four"],
    ["here", "hear"],
    ["there", "their", "theyre"],
    ["your", "youre"],
    ["right", "write"],
    ["know", "no"],
    ["new", "knew"],
    ["see", "sea"],
    ["by", "buy", "bye"],
    ["one", "won"],
    ["eight", "ate"],
    ["hour", "our"],
    ["weak", "week"],
    ["meet", "meat"],
    ["red", "read"],
    ["son", "sun"],
    ["wait", "weight"],
    ["where", "wear"],
    ["whole", "hole"],
    ["okay", "ok"],
    ["mr", "mister"],
    ["mrs", "missus"],
    ["colour", "color"],
    ["favourite", "favorite"],
    ["centre", "center"],
  ],
};

/** Said short or in full, the same words: "I'm" / "I am". Both sides are written out. */
const SHORT_EN: [RegExp, string][] = [
  [/\bcan't\b|\bcannot\b/g, "can not"],
  [/\bwon't\b/g, "will not"],
  [/n't\b/g, " not"],
  [/\bi'm\b/g, "i am"],
  [/\blet's\b/g, "let us"],
  [/\b(it|that|there|what|where|who|how|he|she)'s\b/g, "$1 is"],
  [/'re\b/g, " are"],
  [/'ve\b/g, " have"],
  [/'ll\b/g, " will"],
  [/\b(i|you|he|she|we|they|it)'d\b/g, "$1 would"],
  [/\bgonna\b/g, "going to"],
  [/\bwanna\b/g, "want to"],
];

/** The spoken words of a piece of text, lower case, numbers written out. */
export function heardWords(text: string, lang: ShadowLang): string[] {
  let t = text.toLowerCase().replace(/[’‘`´]/g, "'");
  if (lang === "en") for (const [from, to] of SHORT_EN) t = t.replace(from, to);
  else if (lang === "de")
    t = t.replace(/ß/g, "ss").replace(/\b(geht|gibt|ist|war|wie|hab)'s\b/g, "$1 es");
  // French: "l'eau" is two words that run into each other, and so is "grand-mère".
  else
    t = t
      .normalize("NFC")
      .replace(/'/g, " ")
      .replace(/(\d+) ?h\b(?! ?\d)/g, "$1 heures");
  return t
    .replace(/'/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => {
      const number = /^\d+$/.test(w) ? NUMBERS[lang]?.[Number(w)] : undefined;
      return number ? number.split("-") : [w];
    });
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const kept = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = kept;
    }
  }
  return row[b.length];
}

/** Sounds Arabic speakers mix up: [the sound, as the wanted word writes it, as it was heard]. */
const SWAPS: Record<ByLetters, [string, string, string][]> = {
  de: [
    ["ü", "ü", "u"],
    ["ü", "ü", "i"],
    ["ü", "ü", "ou"],
    ["ö", "ö", "o"],
    ["ö", "ö", "e"],
    ["ä", "ä", "a"],
    ["u", "u", "ü"],
    ["o", "o", "ö"],
    ["ch", "ch", "sch"],
    ["ch", "ch", "k"],
    ["ch", "ch", "ck"],
    ["z", "z", "s"],
    ["s", "s", "z"],
    ["p", "p", "b"],
    ["b", "b", "p"],
    ["w", "w", "f"],
    ["ei", "ei", "ie"],
    ["ie", "ie", "ei"],
    ["sch", "sch", "s"],
    ["ng", "ng", "n"],
    ["length", "aa", "a"],
    ["length", "ee", "e"],
    ["ie", "ie", "e"],
    ["ie", "ie", "i"],
  ],
  en: [
    ["p", "p", "b"],
    ["b", "b", "p"],
    ["v", "v", "f"],
    ["f", "f", "v"],
    ["th", "th", "s"],
    ["th", "th", "z"],
    ["th", "th", "d"],
    ["th", "th", "t"],
    ["ch", "ch", "sh"],
    ["sh", "sh", "ch"],
    ["g", "g", "k"],
    ["ee", "ee", "i"],
    ["ee", "ea", "i"],
    ["i", "i", "ee"],
    ["i", "i", "ea"],
    ["i", "i", "e"],
    ["e", "e", "i"],
    ["a", "a", "e"],
    ["ng", "ng", "n"],
  ],
};
const bare = (w: string) => w.replace(/dt/g, "t").replace(/([bcdfgklmnprtz])\1/g, "$1");

/** Which sound turns the wanted word into the heard one, if one does. */
export function soundBetween(wanted: string, heard: string, lang: ShadowLang): string | null {
  if (bySounds(lang)) return slipBetween(wanted, heard, lang);
  if (!byLetters(lang)) return null;
  for (const [name, from, to] of SWAPS[lang])
    for (let at = wanted.indexOf(from); at >= 0; at = wanted.indexOf(from, at + 1)) {
      const changed = wanted.slice(0, at) + to + wanted.slice(at + from.length);
      if (changed === heard || bare(changed) === bare(heard)) return name;
    }
  // "Hüte" for "Hütte": the same letters but for a doubled one after a vowel.
  if (lang === "de" && wanted !== heard && bare(wanted) === bare(heard)) return "length";
  return null;
}

type Step = Omit<JudgedWord, "text">;
const ARTICLES = ["der", "die", "das"];

/** Written one way or another, the same to the ear. */
function soundsSame(wanted: string, heard: string, lang: ShadowLang): boolean {
  if (wanted === heard) return true;
  if (byLetters(lang)) return SAME[lang].some((g) => g.includes(wanted) && g.includes(heard));
  if (!bySounds(lang)) return false;
  const came = soundsOf(heard, lang);
  return soundsOf(wanted, lang).some((said) => said !== "" && came.includes(said));
}

function compare(wanted: string, heard: string, lang: ShadowLang): Step {
  // Spanish writes which syllable is strong, and that one is heard.
  const same = soundsSame(wanted, heard, lang);
  if (same && !(lang === "es" && slipBetween(wanted, heard, lang) === "stress"))
    return { state: "ok" };
  if (lang === "de" && ARTICLES.includes(wanted) && ARTICLES.includes(heard))
    return { state: "near", sound: "article", heard };
  const sound = soundBetween(wanted, heard, lang);
  if (sound) return { state: "near", sound, heard };
  const off = distance(wanted, heard);
  // One letter off in a long word, and no known sound explains it: the recogniser's slip.
  if (byLetters(lang) && wanted.length >= 7 && off === 1) return { state: "ok" };
  if (off <= Math.max(1, Math.floor(wanted.length / 3)))
    return { state: "near", sound: null, heard };
  return { state: "miss" };
}

const COST: Record<WordState, number> = { ok: 0, near: 0.6, miss: 1.2 };
type Cell = { cost: number; from?: Cell; steps?: Step[] };

/** Lines the wanted words up with the heard ones, in order, at the least cost. */
export function judge(text: string, heardText: string, lang: ShadowLang): Judged {
  if (lang === "ja") {
    const words = japaneseWordsHeard(text, heardText);
    return words ? verdictOf(words) : silent(shownWords(text));
  }
  // A shown word can be two spoken ones ("I'm"), so every spoken word remembers its shown one.
  const shown: string[] = [];
  const wanted: string[] = [];
  const owner: number[] = [];
  for (const word of text.split(/\s+/)) {
    const spoken = heardWords(word, lang);
    if (!spoken.length) continue;
    for (const one of spoken) {
      wanted.push(one);
      owner.push(shown.length);
    }
    shown.push(word);
  }
  const heard = heardWords(heardText, lang);
  if (!heard.length || !wanted.length) return silent(shown);

  const n = wanted.length;
  const m = heard.length;
  const best: (Cell | null)[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null));
  best[0][0] = { cost: 0 };
  const take = (i: number, j: number, from: Cell, add: number, steps?: Step[]) => {
    const cost = from.cost + add;
    const known = best[i][j];
    if (!known || cost < known.cost - 1e-9) best[i][j] = { cost, from, steps };
  };
  for (let i = 0; i <= n; i += 1)
    for (let j = 0; j <= m; j += 1) {
      const here = best[i][j];
      if (!here) continue;
      if (j < m) take(i, j + 1, here, 0.3);
      if (i < n) take(i + 1, j, here, 1, [{ state: "miss" }]);
      if (i < n && j < m) {
        const step = compare(wanted[i], heard[j], lang);
        take(i + 1, j + 1, here, COST[step.state], [step]);
      }
      // Two wanted words written as one ("Kindfieber"): both were said.
      if (i + 1 < n && j < m && soundsSame(wanted[i] + wanted[i + 1], heard[j], lang))
        take(i + 2, j + 1, here, 0, [{ state: "ok" }, { state: "ok" }]);
      // One wanted word written as two ("Brücken Straße").
      if (i < n && j + 1 < m) {
        const step = compare(wanted[i], heard[j] + heard[j + 1], lang);
        if (step.state === "ok") take(i + 1, j + 2, here, 0, [step]);
      }
    }
  const steps: Step[] = [];
  for (let at = best[n][m]; at?.from; at = at.from) if (at.steps) steps.unshift(...at.steps);

  const rank: WordState[] = ["ok", "near", "miss"];
  const words: JudgedWord[] = shown.map((word) => ({ text: word, state: "ok" }));
  steps.forEach((step, i) => {
    const word = words[owner[i]];
    if (rank.indexOf(step.state) > rank.indexOf(word.state)) Object.assign(word, step);
  });
  return verdictOf(words);
}

const silent = (shown: string[]): Judged => ({
  verdict: "silent",
  words: shown.map((word) => ({ text: word, state: "miss" })),
});

function verdictOf(words: JudgedWord[]): Judged {
  const count = (state: WordState) => words.filter((w) => w.state === state).length;
  const total = words.length;
  // A word or two said into a poor microphone often comes back as a stock phrase that has nothing
  // to do with it. With nothing in common, the honest answer is "I did not hear you", not "wrong".
  if (total <= 2 && count("miss") === total) return silent(words.map((word) => word.text));
  const verdict: Verdict =
    count("ok") === total
      ? "right"
      : count("miss") > total / 2
        ? "other"
        : count("miss")
          ? "missing"
          : "close";
  return { verdict, words };
}
