// Shadowing: what a flashcard gives the learner to say. Pure: no DOM.
// A sentence card is said as it is. A word card is said inside its own example sentence when the
// card's back holds one (cards saved from lessons do), because one word alone is where speech
// recognisers slip most. Cards with nothing to say in the learning language are left out.
export type ShadowLang = "de" | "en";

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
/** Marks that mean "this line is a rule, a gap or a formula", not something to say. */
const NOT_SPOKEN = /[_/\\→←↔=+|<>*#@[\]{}~•·]|\.\.\.|…|https?:/;
const ARTICLES = new Set(["der", "die", "das", "ein", "eine", "the", "a", "an", "to", "sich"]);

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

const wordsOf = (text: string) => text.split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w));

/** Whether a cleaned line is something to say out loud in German or English. */
export function speakable(line: string): boolean {
  if (!line || line.length > MAX_CHARS) return false;
  if (!LATIN.test(line) || ARABIC.test(line) || NOT_SPOKEN.test(line)) return false;
  return wordsOf(line).length <= MAX_WORDS;
}

/** cyrb53: a short, steady name for a text (the same one the voice files are saved under). */
export function textKey(text: string): string {
  const same = cleanLine(text).replace(/\.$/, "");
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
export function languageOf(line: string): ShadowLang | null {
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

/** Whether a sentence holds the card's word, in any of its usual forms ("Brücke" / "Brücken"). */
function holds(sentence: string, front: string): boolean {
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
const firstSentence = (lines: string[]) =>
  lines
    .flatMap((line) => line.match(/[^.!?]+[.!?]+/g) ?? [])
    .map((sentence) => sentence.trim())
    .find((sentence) => speakable(sentence) && wordsOf(sentence).length >= 3);

/** What one card gives to say, or null when it has nothing sayable. */
export function shadowItem(
  card: { front: string; back: string },
  deck: ShadowLang = "de",
): ShadowItem | null {
  const item = whatToSay(card);
  return item && { ...item, lang: languageOf(item.text) ?? deck };
}

function whatToSay(card: { front: string; back: string }): Omit<ShadowItem, "lang"> | null {
  const front = (card.front ?? "").split("\n").map(cleanLine).filter(Boolean);
  const back = (card.back ?? "").split("\n").map(cleanLine).filter(Boolean);
  const said = front.find(speakable) ?? firstSentence(front);
  if (!said) {
    // Made the other way round: the meaning in front, the German or English behind it.
    if (!front.some((line) => ARABIC.test(line))) return null;
    const behind = back.find(speakable) ?? firstSentence(back);
    if (!behind) return null;
    return { key: textKey(behind), text: behind, meaning: front[0], word: null };
  }
  const meaning = back.find((line) => ARABIC.test(line)) ?? back[0] ?? "";
  const content = wordsOf(said).filter((w) => !ARTICLES.has(w.toLowerCase()));
  if (content.length <= 2 && !/[.!?]$/.test(said)) {
    const inside = back
      .map((text, i) => ({ text, next: back[i + 1] ?? "", first: i === 0 }))
      .filter((l) => speakable(l.text) && wordsOf(l.text).length >= 3 && !/^\p{L}+:/u.test(l.text));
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
export const unsaid = (cards: { front: string; back: string }[]) =>
  cards.filter((card) => !shadowItem(card)).length;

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
