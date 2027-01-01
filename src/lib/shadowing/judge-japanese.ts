// Shadowing's judge for Japanese, which writes no spaces and often has two spellings for one word: a
// recogniser may answer わたし with 私. So both sides are compared by how they are said, kana by kana,
// with the course's own table of readings (japanese.ts). Where a kanji's reading is not in it, nobody
// can tell what was said there: that stretch is let pass and never called a mistake. Pure: no DOM.
import { foldJapanese, readPieces } from "../japanese.ts";
import type { JudgedWord } from "./judge.ts";
import { shownWords } from "./words.ts";

const KANJI = /[\u3005-\u3007\u4e00-\u9fff]/;
const KANA = /[\u3041-\u3096ー]/;
const ROWS: Record<string, string> = {
  a: "あかさたなはまやらわがざだばぱゃぁ",
  i: "いきしちにひみりぎじびぴぃ",
  u: "うくすつぬふむゆるぐずぶぷゅぅゔ",
  e: "えけせてねへめれげぜでべぺぇ",
  o: "おこそとのほもよろごぞどぼぽょぉを",
};
const vowelOf = (kana: string) => Object.keys(ROWS).find((row) => ROWS[row].includes(kana)) ?? "";

const DIGITS = ["ぜろ", ..."いち に さん よん ご ろく なな はち きゅう".split(" ")];
/** A number under ten thousand, for one that the table of readings does not have with its counter. */
function numberKana(n: number): string {
  if (!n) return DIGITS[0];
  const part = (digit: number, sign: string, odd: Record<number, string>) =>
    digit ? (odd[digit] ?? (digit > 1 ? DIGITS[digit] : "") + sign) : "";
  return (
    part(Math.floor(n / 1000), "せん", { 3: "さんぜん", 8: "はっせん" }) +
    part(Math.floor(n / 100) % 10, "ひゃく", {
      3: "さんびゃく",
      6: "ろっぴゃく",
      8: "はっぴゃく",
    }) +
    part(Math.floor(n / 10) % 10, "じゅう", {}) +
    (n % 10 ? DIGITS[n % 10] : "")
  );
}

/** `written` is the sign as it stands, for the learner to read. */
type Sound = { sign: string; written: string; owner: number };
/** One sign as it is heard: small letters apart, katakana as hiragana, a long vowel as its vowel twice. */
function sounds(text: string, owners: number[]): Sound[] {
  const out: Sound[] = [];
  const add = (signs: string, owner: number) => {
    for (const raw of signs) {
      const code = raw.charCodeAt(0);
      let sign = code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : raw;
      sign = { を: "お", ぢ: "じ", づ: "ず" }[sign] ?? sign.toLowerCase();
      const before = vowelOf(out.at(-1)?.sign ?? "");
      if (sign === "ー") sign = { a: "あ", i: "い", u: "う", e: "え", o: "お" }[before] ?? "";
      // おう is said おお, and えい is said ええ.
      if (sign === "う" && before === "o") sign = "お";
      if (sign === "い" && before === "e") sign = "え";
      if (sign) out.push({ sign, written: raw, owner });
    }
  };
  let at = 0;
  for (const piece of readPieces(text)) {
    if (piece.reading) add(piece.reading, owners[at]);
    else
      for (const found of piece.text.matchAll(/\d+|[^\d]/gu)) {
        const run = found[0];
        const owner = owners[at + found.index];
        if (/^\d+$/.test(run)) add(run.length < 5 ? numberKana(Number(run)) : run, owner);
        else if (/[\p{L}\p{N}ー]/u.test(run)) add(run, owner);
      }
    at += piece.text.length;
  }
  return out;
}

/** A sign whose sound is not known: a kanji outside the table, or a Latin letter. */
const unknown = (sign: string) => KANJI.test(sign) || !KANA.test(sign);
/** An unknown sign stands for at most this many kana. */
const REACH = 5;

const VOICED = [
  "かが",
  "きぎ",
  "くぐ",
  "けげ",
  "こご",
  "さざ",
  "しじ",
  "すず",
  "せぜ",
  "そぞ",
  "ただ",
].concat(["てで", "とど", "はばぱ", "ひびぴ", "ふぶぷ", "へべぺ", "ほぼぽ"]);
function slipName(wanted: string, heard: string, before: string): string | null {
  if (!wanted || !heard) {
    const one = wanted || heard;
    if (one === "っ") return "っ";
    if (one === "ん") return "ん";
    return "あいうえお".includes(one) && vowelOf(before) === vowelOf(one) ? "long" : null;
  }
  if (VOICED.some((row) => row.includes(wanted) && row.includes(heard))) return "voice";
  if (wanted === "つ" && "すず".includes(heard)) return "つ";
  return null;
}

type Cell = { cost: number; from?: Cell; step?: [wanted: number, heard: number, right: boolean] };

/** Every shown word with what came of it; null when nothing that can be said was there or heard. */
export function japaneseWordsHeard(text: string, heardText: string): JudgedWord[] | null {
  const shown = shownWords(text);
  const owners = shown.flatMap((word, n) => Array.from({ length: word.length }, () => n));
  const wanted = sounds(shown.join(""), owners);
  const flat = foldJapanese(heardText).replace(/[\s\u200b]+/g, "");
  const heard = sounds(flat, Array(flat.length).fill(0));
  if (!wanted.length || !heard.length) return null;

  const [n, m] = [wanted.length, heard.length];
  const best: (Cell | null)[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null));
  best[0][0] = { cost: 0 };
  const take = (i: number, j: number, from: Cell, add: number, right: boolean) => {
    const known = best[i]?.[j];
    if (known === undefined || (known && known.cost <= from.cost + add + 1e-9)) return;
    best[i][j] = { cost: from.cost + add, from, step: [i, j, right] };
  };
  for (let i = 0; i <= n; i += 1)
    for (let j = 0; j <= m; j += 1) {
      const here = best[i][j];
      if (!here) continue;
      const [a, b] = [wanted[i]?.sign, heard[j]?.sign];
      if (a && b) take(i + 1, j + 1, here, a === b ? 0 : 1, a === b);
      if (a) take(i + 1, j, here, 1, false);
      if (b) take(i, j + 1, here, 0.7, false);
      for (let far = 1; far <= REACH; far += 1) {
        if (a && b && unknown(b)) take(i + far, j + 1, here, 0.15 * far, true);
        if (a && b && unknown(a)) take(i + 1, j + far, here, 0.15 * far, true);
      }
    }

  const steps: Required<Cell>["step"][] = [];
  for (let at = best[n][m]; at?.from; at = at.from) if (at.step) steps.unshift(at.step);
  const words = shown.map((word) => ({
    text: word,
    wrong: 0,
    said: "",
    sound: null as string | null,
  }));
  let [i, j] = [0, 0];
  for (const [toI, toJ, right] of steps) {
    // What was heard between two words counts for the one before it.
    const owner = (wanted[toI > i ? i : Math.max(0, i - 1)] ?? wanted[n - 1]).owner;
    const word = words[owner];
    const came = heard.slice(j, toJ);
    word.said += came.map((one) => one.written).join("");
    if (!right) {
      word.wrong += 1;
      word.sound ??= slipName(
        toI > i ? wanted[i].sign : "",
        came.map((one) => one.sign).join(""),
        wanted[i - 1]?.sign ?? "",
      );
    }
    [i, j] = [toI, toJ];
  }
  const lengthOf = (owner: number) => wanted.filter((one) => one.owner === owner).length;
  return words.map(({ text: word, wrong, said, sound }, owner) => {
    if (!wrong) return { text: word, state: "ok" };
    return wrong <= Math.max(1, Math.floor(lengthOf(owner) / 3)) && said
      ? { text: word, state: "near", sound: wrong === 1 ? sound : null, heard: said }
      : { text: word, state: "miss" };
  });
}
