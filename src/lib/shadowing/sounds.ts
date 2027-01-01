// How French, Spanish and Korean words sound, for Shadowing's judge: words that are written otherwise
// and said the same ("parler", "parlé") are never a mistake, and one sound in place of another is the
// one to work on. Each sound is one sign; it is close enough to compare two words, no more. Pure.
import { HANGUL, koreanSound } from "../korean.ts";

const ACCENTED = "àâäéèêëîïôöùûüÿ";
const V = `aeiouy${ACCENTED}`;

/** Signs of a French word's sounds: U = ou, y = u, 2 = eu, 1 = an, 3 = in, 4 = on, S = ch, J = j, N = gn. */
function frenchForm(word: string): string {
  return word
    .replace(new RegExp(`(?<=[${V}bcdfghjklmnpqrstvwxz].)(?:e?s|e)$`), (end, at: number) =>
      end.startsWith("e") && /[^aeiou]/.test(word[at - 1]) ? "ə" : "",
    )
    .replace(/(?<=..)[dtpsxz]+$/, "")
    .replace(/œu|eu|œ/g, "2")
    .replace(/ph/g, "f")
    .replace(/s?ch/g, "S")
    .replace(/gn/g, "N")
    .replace(/qu|q/g, "k")
    .replace(/ge(?=[aou])|g(?=[eiyéèêëîï2])|j/g, "J")
    .replace(/gu(?=[eiyéèê])/g, "g")
    .replace(/ç|c(?=[eiyéèêëîï])/g, "ß")
    .replace(/c/g, "k")
    .replace(/ss/g, "ß")
    .replace(new RegExp(`(?<=[${V}2])s(?=[${V}2ə])`, "g"), "z")
    .replace(/ß/g, "s")
    .replace(new RegExp(`oin(?![${V}nmə])`, "g"), "w3")
    .replace(new RegExp(`ien(?![${V}nmə])`, "g"), "i3")
    .replace(new RegExp(`(?:a|e)?[iy][nm](?![${V}nmə])|u[nm](?![${V}nmə])`, "g"), "3")
    .replace(new RegExp(`[ae][nm](?![${V}nmə])`, "g"), "1")
    .replace(new RegExp(`o[nm](?![${V}nmə])`, "g"), "4")
    .replace(new RegExp(`(?<=[${V}2])(?:ill|il(?![${V}]))`, "g"), "j")
    .replace(/ill(?=[ə]|[aeiouéè])/g, "ij")
    .replace(/eau|au|ô/g, "o")
    .replace(/o[iî]/g, "wa")
    .replace(/o[uùû]/g, "U")
    .replace(/a[iî]|ei|[éèêë]/g, "E")
    .replace(/e(?=([bcdfgklmnprstvzJSN])(?:\1|[bcdfgklmnprstvzJSN]|$))/g, "E")
    .replace(/[eəh]/g, "")
    .replace(/u|ù|û|ü/g, "y")
    .replace(/[âà]/g, "a")
    .replace(/[îï]/g, "i")
    .replace(/w(?!a|3)/g, "v")
    .replace(/(.)\1/g, "$1");
}
function french(word: string): string[] {
  if (/^(?:est|es|et|ai|eh|hé)$/.test(word)) return ["E"];
  if (/^[lcdmts]es$/.test(word)) return [`${word[0] === "c" ? "s" : word[0]}E`];
  const forms = [word];
  // -er is é in "parler" and not in "mer"; -ent is silent in "parlent" and not in "vent".
  if (/er$/.test(word)) forms.push(`${word.slice(0, -2)}é`);
  if (/.ez$/.test(word)) forms.push(`${word.slice(0, -2)}é`);
  if (/.{2}ent$/.test(word)) forms.push(`${word.slice(0, -3)}e`);
  return forms.map(frenchForm);
}

/** Signs of a Spanish word's sounds: C = ch, Y = ll and y, N = ñ, X = j, R = rr; z, c and s are one. */
function spanish(word: string): string[] {
  return [
    word
      .replace(/ñ/g, "N")
      .replace(/gü(?=[ei])/g, "gw")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/ch/g, "C")
      .replace(/h/g, "")
      .replace(/ll|y(?=[aeiou])/g, "Y")
      .replace(/y/g, "i")
      .replace(/v/g, "b")
      .replace(/qu/g, "k")
      .replace(/gu(?=[ei])/g, "G")
      .replace(/j|g(?=[ei])/g, "X")
      .replace(/G/g, "g")
      .replace(/z|c(?=[ei])/g, "s")
      .replace(/c/g, "k")
      .replace(/x/g, "ks")
      .replace(/rr|^r/g, "R")
      .replace(/([^R])\1/g, "$1"),
  ];
}
/** "hablo" and "habló": the same letters, and another syllable is the strong one. */
export const stressMoved = (wanted: string, heard: string): boolean =>
  wanted !== heard &&
  /[áéíóú]$|[áéíóú][ns]$/.test(wanted) !== /[áéíóú]$|[áéíóú][ns]$/.test(heard) &&
  wanted.replace(/[^aeiouáéíóú]/g, "").length > 1 &&
  spanish(wanted)[0] === spanish(heard)[0];

const SINO = " 일 이 삼 사 오 육 칠 팔 구".split(" ");
const TENS = " 열 스물 서른 마흔 쉰 예순 일흔 여든 아흔".split(" ");
const ONES = " 한 두 세 네 다섯 여섯 일곱 여덟 아홉".split(" ");
/** A number under a thousand the two ways that Korean counts: 이십 and 스물 (스무 before a noun). */
function koreanNumbers(n: number): string[] {
  const [hundreds, tens, ones] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
  const part = (digit: number, sign: string) =>
    (digit > 1 ? SINO[digit] : "") + (digit ? sign : "");
  const sino = part(hundreds, "백") + part(tens, "십") + SINO[ones] || "영";
  if (hundreds || !n) return [sino];
  return [sino, (n === 20 ? "스무" : TENS[tens]) + ONES[ones]];
}
/** ㅐ and ㅔ are one sound today, and so are ㅚ, ㅙ and ㅞ. */
const heardKorean = (word: string) =>
  koreanSound(word)
    .replace(/wae|oe/g, "we")
    .replace(/ae/g, "e");
function korean(word: string): string[] {
  const digits = /^(\d{1,3})(.*)$/.exec(word);
  if (!digits) return [heardKorean(word)];
  return koreanNumbers(Number(digits[1])).map((number) => heardKorean(number + digits[2]));
}

/** The sounds of a word, in every way that it may be said. */
export function soundsOf(word: string, lang: "fr" | "es" | "ko"): string[] {
  return lang === "fr" ? french(word) : lang === "es" ? spanish(word) : korean(word);
}

const both = (
  name: string,
  one: string,
  other: string,
  back = name,
): [string, string, string][] => [
  [name, one, other],
  [back, other, one],
];
/** One sound said in place of another, mostly by Arabic speakers: [its name, its sign, what was heard]. */
const SWAPS: Record<"fr" | "es", [string, string, string][]> = {
  fr: [
    ...both("u", "y", "U", "ou"),
    ["u", "y", "i"],
    ...both("p", "p", "b", "b"),
    ...both("v", "v", "f", "f"),
    ["eu", "2", "o"],
    ["eu", "2", "U"],
    ["eu", "2", "E"],
    ...both("é", "E", "i", "i"),
    ...both("o", "o", "U", "ou"),
    ...both("an", "1", "4", "on"),
    ...both("an", "1", "3", "in"),
    ["an", "1", "a"],
    ["on", "4", "o"],
    ["in", "3", "E"],
    ["ch", "S", "s"],
    ["j", "J", "S"],
    ["j", "J", "z"],
    ["gn", "N", "n"],
  ],
  es: [
    ...both("p", "p", "b", "b"),
    ...both("e", "e", "i", "i"),
    ...both("o", "o", "u", "u"),
    ...both("rr", "R", "r", "r"),
    ["ñ", "N", "n"],
    ["ñ", "N", "ni"],
    ["j", "X", "g"],
    ["j", "X", "k"],
    ["g", "g", "X"],
    ["ch", "C", "s"],
    ["ll", "Y", "l"],
  ],
};

const FIRST = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const VOWEL = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
/** Plain, tight and breathed: the same place in the mouth. */
const THREES = ["ㄱㄲㅋ", "ㄷㄸㅌ", "ㅂㅃㅍ", "ㅈㅉㅊ", "ㅅㅆ"];
const PLAIN = ["plain", "tight", "breath"];
const VOWELS_MIXED = ["ㅓㅗ", "ㅓㅏ", "ㅡㅜ", "ㅡㅣ", "ㅕㅛ", "ㅗㅜ"];

/** The one sound that two Korean words of the same length differ in, if it is one sound. */
function koreanSlip(wanted: string, heard: string): string | null {
  if (wanted.length !== heard.length || !new RegExp(`^[${HANGUL}]+$`).test(wanted + heard))
    return null;
  let name: string | null = null;
  for (let i = 0; i < wanted.length; i += 1) {
    if (wanted[i] === heard[i]) continue;
    if (name) return null;
    const [a, b] = [wanted, heard].map((word) => {
      const code = word.charCodeAt(i) - 0xac00;
      return [Math.floor(code / 588), Math.floor((code % 588) / 28), code % 28];
    });
    const other = [0, 1, 2].filter((part) => a[part] !== b[part]);
    if (other.length !== 1) return null;
    if (other[0] === 2) name = "batchim";
    else if (other[0] === 0) {
      const row = THREES.find(
        (three) => three.includes(FIRST[a[0]]) && three.includes(FIRST[b[0]]),
      );
      if (!row) return null;
      name = PLAIN[row.indexOf(FIRST[a[0]])];
    } else {
      const [said, came] = [VOWEL[a[1]], VOWEL[b[1]]];
      if (!VOWELS_MIXED.some((pair) => pair.includes(said) && pair.includes(came))) return null;
      name = said;
    }
  }
  return name;
}

/** Which sound turns the wanted word into the heard one, if one does. */
export function slipBetween(
  wanted: string,
  heard: string,
  lang: "fr" | "es" | "ko",
): string | null {
  if (lang === "ko") return koreanSlip(wanted, heard);
  if (lang === "es" && stressMoved(wanted, heard)) return "stress";
  for (const said of soundsOf(wanted, lang))
    for (const came of soundsOf(heard, lang))
      for (const [name, from, to] of SWAPS[lang])
        for (let at = said.indexOf(from); at >= 0; at = said.indexOf(from, at + 1))
          if (said.slice(0, at) + to + said.slice(at + from.length) === came) return name;
  return null;
}
