// Armenian in Latin letters, for a beginner who does not read its alphabet yet: the BGN/PCGN way,
// which says one thing for each letter. Written for Eastern Armenian in today's spelling. Pure.

const LETTERS: Record<string, string> = {
  ա: "a",
  բ: "b",
  գ: "g",
  դ: "d",
  ե: "e",
  զ: "z",
  է: "e",
  ը: "ə",
  թ: "t’",
  ժ: "zh",
  ի: "i",
  լ: "l",
  խ: "kh",
  ծ: "ts",
  կ: "k",
  հ: "h",
  ձ: "dz",
  ղ: "gh",
  ճ: "ch",
  մ: "m",
  յ: "y",
  ն: "n",
  շ: "sh",
  ո: "o",
  չ: "ch’",
  պ: "p",
  ջ: "j",
  ռ: "rr",
  ս: "s",
  վ: "v",
  տ: "t",
  ր: "r",
  ց: "ts’",
  ւ: "v",
  փ: "p’",
  ք: "k’",
  օ: "o",
  ֆ: "f",
  և: "ev",
};

/** A sign of Armenian writing as the reader of Latin letters knows it. */
const SIGNS: Record<string, string> = { "։": ".", "՝": ",", "՚": "’", "֊": "-" };

const LETTER = /[\u0531-\u0556\u0561-\u0587]/;
const WORD = /[\u0531-\u0556\u0561-\u0587\u055B\u055C\u055E]+/g;

/**
 * An Armenian text as a learner may type it: without the marks written over a vowel (ի՞նչ, արի՛) and
 * with the three ways of writing և (և, եւ, եվ) as one. Any other text comes back unchanged. Used
 * wherever two texts are compared or searched.
 */
export function foldArmenian(text: string): string {
  return LETTER.test(text) ? text.replace(/[՛՜՞]/g, "").replace(/և|եվ/gi, "եւ") : text;
}

/** Whether a text holds Armenian letters. */
export function armenianText(value: string): boolean {
  return LETTER.test(value);
}

/** The helping verb «to be» is said without the y that opens every other word with ե. */
const TO_BE = new Set(["եմ", "ենք", "եք", "են"]);

function word(value: string, iAm: boolean): string {
  const asked = value.includes("՞");
  const called = value.includes("՜");
  const plain = value.replace(/[՛՜՞]/g, "");
  const lower = plain.toLowerCase();
  // A name keeps its capital; a word written all in capitals keeps them all.
  const capital = plain[0] !== lower[0];
  let out = "";
  for (let i = 0; i < lower.length; i++) {
    const letter = lower[i];
    const next = lower[i + 1];
    const first = i === 0;
    if (letter === "ո" && next === "ւ") {
      out += "u";
      i += 1;
    } else if (letter === "ո") {
      // «ով» (who) is the one everyday word whose first ո stays o.
      out += first && !/^ով(քեր)?$/.test(lower) ? "vo" : "o";
    } else if (letter === "ե") {
      out += first && !TO_BE.has(lower) && (lower !== "ես" || iAm) ? "ye" : "e";
    } else if (letter === "և") {
      out += first ? "yev" : "ev";
    } else out += LETTERS[letter] ?? letter;
  }
  if (capital) out = out[0].toUpperCase() + out.slice(1);
  return `${out}${asked ? "?" : ""}${called ? "!" : ""}`;
}

/** «Բարև, ինչպե՞ս ես։» as "Barev, inch’pes? es." */
export function armenianSound(text: string): string {
  return text
    .replace(/[^։]+/g, (sentence) =>
      sentence.replace(WORD, (found, at: number) => word(found, isPronoun(sentence, found, at))),
    )
    .replace(/[։՝՚֊]/g, (sign) => SIGNS[sign])
    .replace(/([?!])\./g, "$1");
}

/**
 * «ես» is both «I» (said yes) and «you are» (said es). It is «I» when it opens the sentence or the
 * sentence has a verb said by «I» (-եմ, -ամ, -ցի, -ցա, էի) and no «դու».
 */
function isPronoun(sentence: string, found: string, at: number): boolean {
  if (found[0] === "Ե" || !LETTER.test(sentence.slice(0, at))) return true;
  const plain = sentence.replace(/[՛՜՞]/g, "").toLowerCase();
  return /(?:եմ|ամ|ցի|ցա|էի)(?![ա-և])/.test(plain) && !/(?:^|[^ա-և])դու(?![ա-և])/.test(plain);
}

/**
 * The line shown under an Armenian text for a learner who does not read the letters yet; "" for a text
 * without Armenian, and for letters standing alone («Ա ա», an answer that is one letter), where the
 * sound is what is being asked or is written beside it.
 */
export function soundLine(text: string): string {
  const words = text.match(WORD) ?? [];
  const alone = (value: string) => value.replace(/[՛՜՞]/g, "").replace(/ու/gi, "ո").length < 2;
  return words.some((value) => !alone(value)) ? armenianSound(text).trim() : "";
}
