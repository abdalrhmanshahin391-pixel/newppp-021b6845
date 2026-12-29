// What a saved flashcard says out loud: its side in the language being learned, never the meaning.
// Cards from lessons, books and the samples have that side in front. Cards people write themselves
// can hold anything on either side, so the words decide. Pure: no DOM.
import { japaneseText, plainJapanese } from "./japanese.ts";
import { koreanText } from "./korean.ts";
import { cleanLine, languageOf } from "./shadowing/cards.ts";

export type CardSpeech = { text: string; language: string };

const ARABIC = /[\u0600-\u06ff\u0750-\u077f]+/g;
const hasArabic = (line: string) => /[\u0600-\u06ff\u0750-\u077f]/.test(line);

/** Letters and small words that show a line is French or Spanish and not English. */
const SIGNS: Record<string, { letters: RegExp; words: Set<string> }> = {
  fr: {
    letters: /[çœèêëàùûîïô]/i,
    words: new Set(
      "le la les un une des du est et je tu il elle nous vous ils elles ce cette mon ma ses pas que qui dans avec sur chez bonjour merci".split(
        " ",
      ),
    ),
  },
  es: {
    letters: /[ñ¿¡áíóú]/i,
    words: new Set(
      "el la los las un una unos unas y es está son yo tú ella nosotros mi su que por para con muy del buenos buenas hola gracias".split(
        " ",
      ),
    ),
  },
};

/** Whether the line's own words show that it is in the language ("Haus" alone shows nothing). */
function shows(line: string, language: string): boolean {
  if (language === "de" || language === "en") return languageOf(line) === language;
  if (language === "hy") return /\p{Script=Armenian}/u.test(line);
  if (language === "ja") return japaneseText(line);
  if (language === "ko") return koreanText(line);
  const signs = SIGNS[language];
  if (!signs) return false;
  const words = line.toLowerCase().match(/\p{L}+/gu) ?? [];
  return signs.letters.test(line) || words.some((word) => signs.words.has(word));
}

/** A line without its Arabic part ("Haus = بيت" says "Haus"); "" when nothing is left to say. */
function sayable(raw: string): string {
  const line = cleanLine(plainJapanese(raw));
  const arabic = hasArabic(line);
  const rest = line
    .replace(ARABIC, " ")
    .replace(/[=→←↔|/\\_•·*#<>~]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:،؛؟,.;?!。、]+/, "")
    .replace(/[\s\-–—:،؛؟,;՝、]+$/, "")
    .trim();
  return (arabic
    ? /[\p{Script=Latin}\p{Script=Armenian}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}]/u
    : /[\p{L}\p{N}]/u
  ).test(rest)
    ? rest
    : "";
}

/** What the card says in the language of its deck, or null when neither side has anything to say. */
export function cardSpeech(
  card: { front: string; back: string },
  language: string,
): CardSpeech | null {
  const front = (card.front ?? "").split("\n").map(sayable).filter(Boolean);
  const backLines = (card.back ?? "").split("\n").filter((line) => line.trim());
  const back = sayable(backLines[0] ?? "");
  const lines = side(front, back, backLines, language);
  if (!lines.length) return null;
  const text = lines.join("\n");
  // The site speaks German and English itself, and a German deck can hold English cards.
  const known = language === "de" || language === "en" ? languageOf(text) : null;
  return { text, language: known ?? language };
}

function side(front: string[], back: string, backLines: string[], language: string): string[] {
  // The meaning in front, all of it Arabic: the words are behind it.
  if (!front.length) {
    const behind = backLines.filter((line) => !hasArabic(line)).map(sayable);
    const ours = behind.filter((line) => shows(line, language));
    return (ours.length ? ours : behind).filter(Boolean).slice(0, 1);
  }
  // Made the other way round in two Latin languages ("the house" / "das Haus"): only when the back
  // clearly is the language learned, and the front clearly is not.
  if (
    back &&
    !hasArabic(backLines[0]) &&
    shows(back, language) &&
    !front.some((line) => shows(line, language)) &&
    !front.some((line) => back.toLowerCase().includes(line.toLowerCase()))
  )
    return [back];
  // A translation written under the word on the same side is left out.
  const ours = language === "en" ? front : front.filter((line) => languageOf(line) !== "en");
  return ours.length ? ours : front;
}
