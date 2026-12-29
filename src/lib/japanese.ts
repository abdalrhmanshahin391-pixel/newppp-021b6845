// Japanese as this site keeps, reads and shows it. Pure: no React, no database.
//
// Japanese is written without spaces, so a stored sentence of the course says itself where its words
// are, with a sign nobody sees: one zero-width space between a word and what is joined to it (本|を),
// two between phrases. In the first level (A1) an ordinary space stands between phrases, as in the
// textbooks for beginners. `plainJapanese` takes the unseen signs out wherever a text leaves the page.
//
// How a kanji is read depends on its word, so the readings come from a table made with the course
// (scripts/build-japanese-course-sql.mjs → japanese-readings.ts), loaded only when a page shows Japanese.

/** Between a word and the particle joined to it; two of them stand between phrases. */
export const WORD_GAP = "\u200b";
export const PHRASE_GAP = "\u200b\u200b";

/** Kana, kanji and the signs written inside Japanese words. */
export const JAPANESE =
  "\\u3005-\\u3007\\u3031-\\u3035\\u303b\\u3041-\\u309f\\u30a1-\\u30ff\\u4e00-\\u9fff";
const LETTER = new RegExp(`[${JAPANESE}]`);
/** Kanji, with the digits written before them (3時). */
const KANJI_RUN = /[0-9]*[\u3005-\u3007\u4e00-\u9fff\u30f6]+/g;
const KANJI = /[\u3005-\u3007\u4e00-\u9fff]/;

/** Whether a text holds Japanese letters. */
export function japaneseText(value: string): boolean {
  return LETTER.test(value);
}

/** The text as it is written and said: without the unseen signs between its words. */
export function plainJapanese(text: string): string {
  return text.includes(WORD_GAP) ? text.replaceAll(WORD_GAP, "") : text;
}

/**
 * A Japanese text as a learner may type it: without unseen signs or spaces, katakana and hiragana kept
 * apart. Any other text comes back unchanged. Used wherever two texts are compared or searched.
 */
export function foldJapanese(text: string): string {
  return LETTER.test(text)
    ? plainJapanese(text).replace(new RegExp(`(?<=[${JAPANESE}])\\s+(?=[${JAPANESE}])`, "g"), "")
    : text;
}

/** Voiced kana (が, ぱ) made whole again after a text was taken apart to drop accents (NFKD). */
export function keepKana(text: string): string {
  return text.replace(/[\u3041-\u30ff][\u3099\u309a]/g, (sign) => sign.normalize("NFC"));
}

let segmenter: Intl.Segmenter | null | undefined;

/**
 * The words of a text and where each one ends. The unseen signs say where they are; Japanese written
 * without any is cut by the browser's own dictionary, or stays whole where there is none.
 */
export function japaneseWords(text: string): { word: string; end: number }[] {
  const words: { word: string; end: number }[] = [];
  const signed = text.includes(WORD_GAP);
  for (const match of text.matchAll(/[^\s\u200b]+/g)) {
    const chunk = match[0];
    const add = (piece: string, at: number) => {
      const word = piece.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (word) words.push({ word, end: match.index + at + piece.length });
    };
    if (!signed && LETTER.test(chunk) && segmenter === undefined)
      segmenter =
        typeof Intl.Segmenter === "function"
          ? new Intl.Segmenter("ja", { granularity: "word" })
          : null;
    if (signed || !LETTER.test(chunk) || !segmenter) add(chunk, 0);
    else for (const piece of segmenter.segment(chunk)) add(piece.segment, piece.index);
  }
  return words;
}

/** How many words a text has, whether or not it writes spaces between them. */
export function countWords(text: string): number {
  return LETTER.test(text)
    ? japaneseWords(text).filter(({ word }) => /\p{L}/u.test(word)).length
    : text.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length;
}

/** Whether a Japanese text holds another, spaces and unseen signs aside. */
export function holdsJapanese(text: string, part: string): boolean {
  const flat = (value: string) => value.replace(/[\s\u200b]+/g, "");
  return flat(text).includes(flat(part));
}

const JAPANESE_SIGN = new RegExp(`[${JAPANESE}、。？！「」『』]`);

/** Two pieces of speech as one line: with a space between them, but none inside Japanese. */
export function joinSpeech(before: string, after: string): string {
  const [first, second] = [before.trim(), after.trim()];
  if (!first || !second) return first || second;
  const inside = JAPANESE_SIGN.test(first.at(-1)!) && JAPANESE_SIGN.test(second[0]);
  return `${first}${inside ? "" : " "}${second}`;
}

/** The phrases of a sentence, the pieces a learner puts in order. */
export function japanesePhrases(sentence: string): string[] {
  return sentence
    .trim()
    .split(/ +|\u200b\u200b/)
    .filter(Boolean);
}

/** Phrases side by side again: with spaces when the sentence is written with them. */
export function joinPhrases(phrases: string[], sentence = ""): string {
  return phrases.join(sentence.includes(" ") ? " " : PHRASE_GAP);
}

// ---------- readings ----------

/**
 * For each run of kanji its usual reading, then the places where it is read another way: [what comes
 * before it, what comes after it, the reading]. The first place that fits wins; "^" is the text's
 * start and "$" its end.
 */
export type Readings = Record<string, string | [string, ...[string, string, string][]]>;

let table: Readings | null = null;
let longest = 0;
const waiting = new Set<() => void>();

export function setReadings(readings: Readings): void {
  table = readings;
  longest = Math.max(1, ...Object.keys(readings).map((run) => run.length));
  for (const tell of waiting) tell();
}

/** For the page: called when the readings arrive. */
export function onReadings(tell: () => void): () => void {
  waiting.add(tell);
  return () => waiting.delete(tell);
}

export const readingsReady = () => table !== null;

/** Fetches the course's table of readings, once. */
export async function loadReadings(): Promise<void> {
  if (table) return;
  const { JAPANESE_READINGS } = await import("./japanese-readings.ts");
  if (!table) setReadings(JAPANESE_READINGS);
}

export type Piece = { text: string; reading?: string };

function readingOf(run: string, before: string, after: string): string | undefined {
  const known = table && Object.hasOwn(table, run) ? table[run] : undefined;
  if (!known || typeof known === "string") return known;
  const [usual, ...places] = known;
  for (const [left, right, reading] of places)
    if (before.endsWith(left) && after.startsWith(right)) return reading;
  return usual;
}

const seen = (text: string) => text.replace(/[\s\u200b\u200e\u200f\u2066-\u2069]+/g, "");

/** A text in pieces, each run of kanji with its reading where it is known. */
export function readPieces(text: string): Piece[] {
  if (!table || !KANJI.test(text)) return text ? [{ text }] : [];
  const pieces: Piece[] = [];
  const add = (value: string, reading?: string) => {
    if (!value) return;
    const last = pieces[pieces.length - 1];
    if (!reading && last && !last.reading) last.text += value;
    else pieces.push(reading ? { text: value, reading } : { text: value });
  };
  let end = 0;
  for (const match of text.matchAll(KANJI_RUN)) {
    add(text.slice(end, match.index));
    end = match.index + match[0].length;
    let run = match[0];
    let at = match.index;
    while (run) {
      let size = Math.min(run.length, longest);
      let reading: string | undefined;
      for (; size > 0; size--) {
        const part = run.slice(0, size);
        reading = readingOf(part, `^${seen(text.slice(0, at))}`, `${seen(text.slice(at + size))}$`);
        if (reading) break;
      }
      // Nothing known starts here: the next sign, or a whole number (49課 is never 4 and 9課).
      size ||= /^[0-9]+/.exec(run)?.[0].length ?? 1;
      add(run.slice(0, size), reading);
      run = run.slice(size);
      at += size;
    }
  }
  add(text.slice(end));
  return pieces;
}

/**
 * A question about how a word is read or written («図書館»の 読み方は …): it opens with the word in
 * quotes, and its readings would give the answer away.
 */
export function asksReading(question: string): boolean {
  return LETTER.test(question) && /^「[^」]+」(?:の|は)/.test(seen(question));
}

// ---------- Latin letters ----------

const KANA: Record<string, string> = {
  あ: "a",
  い: "i",
  う: "u",
  え: "e",
  お: "o",
  か: "ka",
  き: "ki",
  く: "ku",
  け: "ke",
  こ: "ko",
  さ: "sa",
  し: "shi",
  す: "su",
  せ: "se",
  そ: "so",
  た: "ta",
  ち: "chi",
  つ: "tsu",
  て: "te",
  と: "to",
  な: "na",
  に: "ni",
  ぬ: "nu",
  ね: "ne",
  の: "no",
  は: "ha",
  ひ: "hi",
  ふ: "fu",
  へ: "he",
  ほ: "ho",
  ま: "ma",
  み: "mi",
  む: "mu",
  め: "me",
  も: "mo",
  や: "ya",
  ゆ: "yu",
  よ: "yo",
  ら: "ra",
  り: "ri",
  る: "ru",
  れ: "re",
  ろ: "ro",
  わ: "wa",
  ゐ: "i",
  ゑ: "e",
  を: "o",
  ん: "n",
  が: "ga",
  ぎ: "gi",
  ぐ: "gu",
  げ: "ge",
  ご: "go",
  ざ: "za",
  じ: "ji",
  ず: "zu",
  ぜ: "ze",
  ぞ: "zo",
  だ: "da",
  ぢ: "ji",
  づ: "zu",
  で: "de",
  ど: "do",
  ば: "ba",
  び: "bi",
  ぶ: "bu",
  べ: "be",
  ぼ: "bo",
  ぱ: "pa",
  ぴ: "pi",
  ぷ: "pu",
  ぺ: "pe",
  ぽ: "po",
  ゔ: "vu",
  ぁ: "a",
  ぃ: "i",
  ぅ: "u",
  ぇ: "e",
  ぉ: "o",
  ゃ: "ya",
  ゅ: "yu",
  ょ: "yo",
  ゎ: "wa",
};
/** Two signs said as one sound, where it is not just the first consonant with ya, yu, yo. */
const PAIRS: Record<string, string> = {
  てぃ: "ti",
  でぃ: "di",
  とぅ: "tu",
  どぅ: "du",
  ふぁ: "fa",
  ふぃ: "fi",
  ふぇ: "fe",
  ふぉ: "fo",
  うぃ: "wi",
  うぇ: "we",
  うぉ: "wo",
  しぇ: "she",
  じぇ: "je",
  ちぇ: "che",
  つぁ: "tsa",
  ゔぁ: "va",
  ゔぃ: "vi",
  ゔぇ: "ve",
  ゔぉ: "vo",
  でゅ: "dyu",
  てゅ: "tyu",
  ふゅ: "fyu",
};
const LONG: Record<string, string> = { a: "ā", i: "ī", u: "ū", e: "ē", o: "ō" };
const SIGNS: Record<string, string> = {
  "。": ".",
  "、": ",",
  "？": "?",
  "！": "!",
  "「": "“",
  "」": "”",
  "『": "“",
  "』": "”",
  "：": ":",
  "・": " ",
  "〜": "~",
  "（": "(",
  "）": ")",
};

const hiragana = (text: string) =>
  text.replace(/[\u30a1-\u30f4]/g, (sign) => String.fromCharCode(sign.charCodeAt(0) - 0x60));

/** One piece of kana in Latin letters (Hepburn, long vowels with a line over them). */
function latin(kana: string): string {
  const text = hiragana(kana);
  let out = "";
  let double = false;
  for (let i = 0; i < text.length; i++) {
    const sign = text[i];
    const two = text.slice(i, i + 2);
    if (sign === "っ") {
      double = true;
      continue;
    }
    if (sign === "ー") {
      out = out.replace(/[aiueo]$/, (vowel) => LONG[vowel]);
      continue;
    }
    let sound: string | undefined;
    if (PAIRS[two]) {
      sound = PAIRS[two];
      i += 1;
    } else if (/^[きしちにひみりぎじびぴ][ゃゅょ]$/.test(two)) {
      const first = KANA[two[0]].slice(0, -1);
      const second = KANA[two[1]];
      sound = /^(sh|ch|j)$/.test(first) ? first + second.slice(1) : first + second;
      i += 1;
    } else sound = KANA[sign];
    if (sound === undefined) {
      out += sign;
      double = false;
      continue;
    }
    if (double) sound = (sound.startsWith("ch") ? "t" : sound[0]) + sound;
    double = false;
    if (sign === "ん" && /^[あいうえおやゆよ]/.test(text.slice(i + 1))) sound = "n’";
    // おう and おお, うう, ああ, ええ are one long vowel; いい stays two letters.
    const last = out.at(-1) ?? "";
    if (
      (sign === "う" && (last === "o" || last === "u")) ||
      (/[あえお]/.test(sign) && last === sound)
    )
      out = out.slice(0, -1) + LONG[last];
    else out += sound;
  }
  return out;
}

/** は is said wa and へ e when they are particles: a word of their own, or at its end after another. */
const TOPIC =
  /^((?:に|で|と|へ|から|まで|より|ので|こんにち|こんばん|それで|または|もしく|あるい)?)は$/;
const NEGATIVE = /^では(?=あり|な|い)/;

/** Words where さん is not said to a person by name. */
const FAMILY =
  /^(?:お?(?:かあ|とう|にい|ねえ|じい|ばあ|く|じ|ば|まわり|いしゃ|はなや)|たく|みな)さん$/;

function word(pieces: Piece[]): string {
  const kana = pieces.map((piece) => piece.reading ?? piece.text);
  const whole = kana.join("");
  const topic = TOPIC.exec(whole);
  if (topic) return `${latin(topic[1])}wa`;
  if (whole === "へ") return "e";
  // «ありがとうございます» is said as two words, and a name keeps its さん apart: Tanaka-san.
  const thanks = /^(.+)(ございま(?:す|した))$/.exec(whole);
  if (thanks) return `${latin(thanks[1])} ${latin(thanks[2])}`;
  const called = pieces.length === 1 && /^(.+)さん$/.exec(whole);
  if (called && !FAMILY.test(whole)) return `${latin(called[1])}-san`;
  if (NEGATIVE.test(whole)) return `dewa ${latin(whole.slice(2))}`;
  // A long vowel never runs from a kanji into the ending written after it: 思う is omou.
  return kana.map(latin).join("");
}

/** 「わたしは リナです。」 as "Watashi wa Rina desu." Needs the readings for its kanji. */
export function japaneseSound(text: string): string {
  const words: Piece[][] = [[]];
  let out = "";
  const close = () => {
    const current = words[0];
    words[0] = [];
    if (current.length) out += word(current);
  };
  for (const piece of readPieces(text)) {
    if (piece.reading) {
      words[0].push(piece);
      continue;
    }
    for (const part of piece.text.match(new RegExp(`[${JAPANESE}]+|[^${JAPANESE}]+`, "g")) ?? []) {
      if (LETTER.test(part)) words[0].push({ text: part });
      else {
        close();
        out += part
          .replace(/\u200b+/g, " ")
          .replace(/[。、？！「」『』：・〜（）]/g, (sign) => SIGNS[sign]);
      }
    }
  }
  close();
  return out
    .replace(/([.,?!:])(?=[^\s.,?!:”)])/g, "$1 ")
    .replace(/ +([.,?!:”)])/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim()
    .replace(
      /(^|[.?!] |“)([a-zāīūēō])/g,
      (_, before: string, letter: string) => before + letter.toUpperCase(),
    );
}

/** The line of Latin letters under a text; "" for one kana standing alone and for other languages. */
export function japaneseSoundLine(text: string): string {
  const letters = text.match(new RegExp(`[${JAPANESE}]+`, "g")) ?? [];
  return letters.some((run) => run.length > 1 || /[\u4e00-\u9fff]/.test(run))
    ? japaneseSound(text)
    : "";
}

// ---------- word order ----------

/** A phrase that says when, how often or how, without a particle. */
const ADVERB = new RegExp(
  `^(?:${"毎日 毎朝 毎晩 毎週 今日 明日 昨日 今朝 今晩 今 今週 来週 先週 今月 来月 先月 今年 来年 去年 まいにち まいあさ まいばん きょう あした きのう けさ こんばん いま いつも よく ときどき たいてい たまに もう まだ すぐ いっしょに 一緒に".split(" ").join("|")})、?$`,
);
/** A noun with the particle that shows its part in the sentence, so it can stand elsewhere. */
const PART = /\u200b(?:は|が|を|に|へ|で|と|も|から|まで|には|では|とは|にも|でも)、?$/;
/** It only belongs to the phrase after it. */
const BELONGS = /(?:\u200bの|\u200bな|^この|^その|^あの|^どの)$/;
/** A verb or です inside: the phrase ends a clause of its own, so nothing moves across it. */
const CLAUSE = /(?:です|ます|ました|ません|でした|ましょう)/;

/**
 * The orders of a sentence's phrases that are just as right. A simple sentence keeps its verb at the
 * end, and the phrases before it («わたしは», «図書館で», «本を») may change places; a sentence built any
 * other way has only its own order. Null when there are too many to list (more than `most`).
 */
export function japaneseOrders(phrases: string[], most = 24): string[][] | null {
  const own = [phrases];
  const last = phrases.at(-1);
  if (!last || phrases.length < 3) return own;
  const groups: string[][] = [[]];
  for (const phrase of phrases.slice(0, -1)) {
    if (CLAUSE.test(phrase)) return own;
    const group = groups[groups.length - 1];
    group.push(phrase);
    if (BELONGS.test(phrase)) continue;
    if (!PART.test(phrase) && !ADVERB.test(phrase)) return own;
    groups.push([]);
  }
  if (groups[groups.length - 1].length) return own;
  groups.pop();
  if (groups.length > 4) return null;
  const orders: string[][] = [];
  const place = (left: string[][], done: string[][]) => {
    if (!left.length) orders.push([...done.flat(), last]);
    left.forEach((group, i) =>
      place([...left.slice(0, i), ...left.slice(i + 1)], [...done, group]),
    );
  };
  place(groups, []);
  // The sentence itself first, then the orders that open with what the sentence is about.
  const about = (order: string[]) => order.findIndex((phrase) => /\u200bは、?$/.test(phrase));
  const list = [
    phrases,
    ...orders
      .filter((order) => order.join("|") !== phrases.join("|"))
      .sort((a, b) => about(a) - about(b)),
  ];
  return list.length > most ? null : list;
}

/** A sentence put together by the learner: its own order, or another that is just as right. */
export function sameJapaneseSentence(built: string[], sentence: string): boolean {
  const orders = japaneseOrders(japanesePhrases(sentence)) ?? [japanesePhrases(sentence)];
  return orders.some((order) => order.join("|") === built.join("|"));
}
