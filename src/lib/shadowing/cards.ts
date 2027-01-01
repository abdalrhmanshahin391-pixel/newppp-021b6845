// Shadowing: what a flashcard gives the learner to say. Pure: no DOM.
// A sentence card is said as it is. A word card is said inside its own example sentence when the
// card's back holds one (cards saved from lessons do), because one word alone is where speech
// recognisers slip most. Cards with nothing to say in the learning language are left out.
import { foldJapanese, japaneseText, JAPANESE, plainJapanese } from "../japanese.ts";
import { HANGUL } from "../korean.ts";
import { shownWords } from "./words.ts";

/** Every language that Shadowing speaks. */
export const SHADOW_LANGS = ["de", "en", "fr", "es", "hy", "ja", "ko"] as const;
export type ShadowLang = (typeof SHADOW_LANGS)[number];
export const isShadowLang = (code: string | null | undefined): code is ShadowLang =>
  (SHADOW_LANGS as readonly string[]).includes(code ?? "");

export type ShadowItem = {
  /** Names the spoken text: its progress and its voice clip are kept under this. */
  key: string;
  text: string;
  meaning: string;
  /** The language it is said and heard in: a learner's German deck can hold English cards. */
  lang: ShadowLang;
  /** The card's own word, when `text` is the example sentence around it. */
  word: string | null;
  /** One of the site's sample cards, not the learner's own (see withNew in sets.ts). */
  sample?: true;
};

export const MAX_WORDS = 16;
const MAX_CHARS = 110;

const ARABIC = /[\u0600-\u06ff]/;
const LATIN = /\p{Script=Latin}/u;
/** The languages with letters of their own: a line without any of them is not in the language. */
const LETTERS: Partial<Record<ShadowLang, RegExp>> = {
  hy: /\p{Script=Armenian}/u,
  ja: new RegExp(`[${JAPANESE}]`),
  ko: new RegExp(`[${HANGUL}]`),
};
/** Marks that mean "this line is a rule, a gap or a formula", not something to say. */
const NOT_SPOKEN = /[_/\\→←↔=+|<>*#@[\]{}~〜～•·]|\.\.\.|…|https?:/;
const ARTICLES = new Set([
  ...["der", "die", "das", "ein", "eine", "the", "a", "an", "to", "sich"],
  ...["le", "la", "les", "un", "une", "des", "el", "los", "las", "una"],
]);

/** One line as it would be said: no emoji, no "(plural …)" aside, single spaces. */
export function cleanLine(line: string): string {
  return line
    .normalize("NFC")
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, " ")
    .replace(/[’‘`´]/g, "'")
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*(?:[-–—]|\d+[.)])\s+/, "")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const wordsOf = (text: string) => shownWords(text).filter((w) => /[\p{L}\p{N}]/u.test(w));
/** It ends like a sentence, in any of the languages. */
const ENDS = /[.!?։。！？]$/;

/** Whether a cleaned line is something to say out loud in the language of its deck. */
export function speakable(line: string, deck: ShadowLang = "de"): boolean {
  if (!line || plainJapanese(line).length > MAX_CHARS) return false;
  if (ARABIC.test(line) || NOT_SPOKEN.test(line)) return false;
  const letters = LETTERS[deck];
  if (!(letters ?? LATIN).test(line)) return false;
  // "先生 = teacher" and the like: a name in Latin letters may stand in a line, a whole gloss not.
  if (letters && (line.match(/\p{Script=Latin}/gu)?.length ?? 0) > line.length / 2) return false;
  return wordsOf(line).length <= MAX_WORDS;
}

/** cyrb53: a short, steady name for a text (the same one the voice files are saved under). */
export function textKey(text: string): string {
  // Japanese is named without its unseen signs and its spaces, which not every card has.
  const same = cleanLine(foldJapanese(text)).replace(/[.。]$/, "");
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < same.length; i += 1) {
    const code = same.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// Which of the two languages a line is in: words that only one of them uses, and German's letters.
const GERMAN = new Set(
  "in an was so hat bin der die das den dem des ein eine einen einem einer eines und oder aber nicht kein keine keinen ich du er sie es wir ihr mich dich sich mir dir ihm ihnen uns euch mein meine meinen dein sein seine ihre ihren unser ist sind bin bist war waren wird werden wurde worden habe hast hat haben hatte kann kannst können muss müssen soll sollen will wollen möchte darf mag auf aus bei mit nach seit von vom zu zum zur für ohne gegen über unter vor hinter neben zwischen am im ins beim wie wo wer wen wem wann warum welche welcher wenn weil dass ob als auch noch schon nur sehr mehr hier dort heute morgen gestern jetzt immer nie bitte danke ja nein gut guten geht kommt macht gibt mal doch man alle alles viel viele vielen dank etwas nichts herr frau stimmt".split(
    " ",
  ),
);
const ENGLISH = new Set(
  "the a an and or but not no i you he she it we they me him her us them my your his its our their this that these those is are am was were be been being do does did have has had can could will would shall should may might must to of in on at by for with from about into over after before between under up out off as if than then when where why how what who which there here very more most much many some any all every each just also too get got gets go goes going make makes take takes want need know think say said tell please thanks thank yes good morning".split(
    " ",
  ),
);

/** German or English, by the line's own words; null when nothing tells ("Restaurant"). */
export function languageOf(line: string): "de" | "en" | null {
  if (/[äöüß]/i.test(line)) return "de";
  const words = line.toLowerCase().match(/\p{L}+(?:'\p{L}+)?/gu) ?? [];
  let german = 0;
  let english = 0;
  for (const word of words) {
    const de = GERMAN.has(word.replace(/'.*/, ""));
    const en = ENGLISH.has(word) || (!de && /'(?:s|t|re|ve|ll|d|m)$/.test(word));
    if (de && !en) german += 1;
    if (en && !de) english += 1;
  }
  // A noun in the middle of a German sentence has a capital; English only gives one to names.
  if (
    german === english &&
    /\p{Ll} \p{Lu}\p{Ll}+(?:ung|heit|keit|schaft|chen|lich|en|er|e)\b/u.test(line)
  )
    german += 1;
  if (german === english) return null;
  return german > english ? "de" : "en";
}

const plain = (word: string) =>
  word
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Letters and small words that show a line is French or Spanish and not English. */
const SIGNS: Partial<Record<string, { letters: RegExp; words: Set<string> }>> = {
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
/** Whether a line's own words show that it is French or Spanish ("chat" alone shows nothing). */
export function looksLike(line: string, language: string): boolean {
  const signs = SIGNS[language];
  if (!signs) return false;
  const words = line.toLowerCase().match(/\p{L}+/gu) ?? [];
  return signs.letters.test(line) || words.some((word) => signs.words.has(word));
}

/** Whether a sentence holds the card's word, in any of its usual forms ("Brücke" / "Brücken"). */
function holds(sentence: string, front: string): boolean {
  if (japaneseText(front)) {
    // 通う is 通います in a sentence: what is written after the last kanji may change.
    const word = foldJapanese(front).replace(/[^\p{L}\p{N}]/gu, "");
    const stem = /^(.*[\u4e00-\u9fff])[\u3041-\u309f]{1,2}$/.exec(word)?.[1] ?? word;
    return foldJapanese(sentence).includes(stem);
  }
  const said = wordsOf(sentence).map(plain);
  const wanted = front
    .split(" ")
    .filter((w) => !ARTICLES.has(w.toLowerCase()))
    .map(plain)
    .filter(Boolean);
  return wanted.some((word) => {
    const stem = word.length > 4 ? word.slice(0, Math.max(4, word.length - 2)) : word;
    return said.some((s) => (word.length > 4 ? s.startsWith(stem) : s === word));
  });
}

/** From lines too long to say in one go: the first sentence that is short enough. */
const firstSentence = (lines: string[], deck: ShadowLang) =>
  lines
    .flatMap((line) => line.match(/[^.!?։。！？]+[.!?։。！？]+/g) ?? [])
    .map((sentence) => sentence.trim())
    .find((sentence) => speakable(sentence, deck) && wordsOf(sentence).length >= 3);

/** German and English cards stand in each other's decks; any other deck is in its own language. */
const spokenIn = (text: string, deck: ShadowLang): ShadowLang =>
  deck === "de" || deck === "en" ? (languageOf(text) ?? deck) : deck;

/** What one card gives to say, or null when it has nothing sayable. */
export function shadowItem(
  card: { front: string; back: string },
  deck: ShadowLang = "de",
): ShadowItem | null {
  const item = whatToSay(card, deck);
  return item && { ...item, lang: spokenIn(item.text, deck) };
}

/**
 * Talk is full of "…": a sentence that trails off, or takes a breath on its way. Both are said, while
 * the gap of a grammar line ("ne … pas") is not. German and English cards keep their own, older rule.
 */
function breathe(line: string, deck: ShadowLang): string {
  if (deck === "de" || deck === "en") return line;
  const whole = line.replace(/\s*(?:…|\.{3,})+([!?։。！？]?)$/, "$1");
  if (/(?:^|\s)(?:…|\.{3})/.test(whole)) return line; // a gap stands apart, a breath right after a word
  const talk = ENDS.test(whole) || wordsOf(whole).length >= 3 || /[ぁ-ん]{4}/.test(whole);
  if (!talk) return line;
  return whole.replace(/,?\s*(?:…|\.{3,})+\s*/g, deck === "ja" ? "、" : ", ");
}

function whatToSay(
  card: { front: string; back: string },
  deck: ShadowLang,
): Omit<ShadowItem, "lang"> | null {
  const linesOf = (side: string) =>
    (side ?? "")
      // A reading or a note in the wide brackets of Japanese is not said, like one in ours.
      .replace(/（[^）]*）/g, " ")
      .split("\n")
      .map((line) => cleanLine(breathe(line.trim(), deck)))
      .filter(Boolean);
  const can = (line: string) => speakable(line, deck);
  const front = linesOf(card.front);
  const back = linesOf(card.back);
  // "the house" in front of "la maison": the English is the meaning there.
  const turned =
    (deck === "fr" || deck === "es") &&
    front.every((line) => languageOf(line) === "en" && !looksLike(line, deck)) &&
    looksLike(back[0] ?? "", deck);
  const said = turned ? undefined : (front.find(can) ?? firstSentence(front, deck));
  if (!said) {
    // Made the other way round: the meaning in front, the language learned behind it.
    if (!turned && !LETTERS[deck] && !front.some((line) => ARABIC.test(line))) return null;
    const behind = back.find(can) ?? firstSentence(back, deck);
    if (!behind) return null;
    return { key: textKey(behind), text: behind, meaning: front[0] ?? "", word: null };
  }
  const meaning = back.find((line) => ARABIC.test(line)) ?? back[0] ?? "";
  // A Japanese phrase holds its particle, and Korean and Armenian leave small words out.
  const atLeast = LETTERS[deck] ? 2 : 3;
  const content = wordsOf(said).filter((w) => !ARTICLES.has(w.toLowerCase()));
  if (content.length <= 2 && !ENDS.test(said)) {
    const inside = back
      .map((text, i) => ({ text, next: back[i + 1] ?? "", first: i === 0 }))
      .filter((l) => can(l.text) && wordsOf(l.text).length >= atLeast && !/^\p{L}+:/u.test(l.text));
    // The lesson's own example comes with its translation right under it.
    const example =
      inside.find((l) => !l.first && ARABIC.test(l.next)) ??
      inside.find((l) => holds(l.text, said));
    if (example) {
      return {
        key: textKey(example.text),
        text: example.text,
        meaning: ARABIC.test(example.next) ? example.next : meaning,
        word: said,
      };
    }
  }
  return { key: textKey(said), text: said, meaning, word: null };
}

/** The cards that the site puts on an empty board. They are practised like any other card. */
const isSampleCard = (card: { id?: string }) => (card.id ?? "").startsWith("demo-");

/** How many of the cards have nothing short enough to say in the language. */
export const unsaid = (cards: { front: string; back: string }[], deck: ShadowLang = "de") =>
  cards.filter((card) => !shadowItem(card, deck)).length;

/** The same text on two cards is practised once; the learner's own card wins over a sample. */
export function once<T extends ShadowItem>(items: T[]): T[] {
  const found = new Map<string, T>();
  for (const item of items) {
    const before = found.get(item.key);
    if (!before || (before.sample && !item.sample)) found.set(item.key, item);
  }
  return [...found.values()];
}

/** Every text of the cards once, in card order. */
export function shadowItems(
  cards: { id?: string; front: string; back: string }[],
  deck: ShadowLang = "de",
): ShadowItem[] {
  return once(
    cards.flatMap((card) => {
      const item = shadowItem(card, deck);
      if (!item) return [];
      return isSampleCard(card) ? { ...item, sample: true as const } : item;
    }),
  );
}
