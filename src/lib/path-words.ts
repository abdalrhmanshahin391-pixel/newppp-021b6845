// A «كلمات» (words) stop on the lesson path: the words and whole sentences an admin keeps in it,
// cleaning what an admin typed or the AI drafted, and the learner page's rounds (meet them →
// understand them → practise them). Pure: no React, no database.
import {
  foldJapanese,
  japanesePhrases,
  japaneseText,
  plainJapanese,
  sameJapaneseSentence,
} from "./japanese.ts";
import { koreanText, NOUN_END, sameKoreanSentence } from "./korean.ts";

import { mapWords, type Visit } from "./translate/units.ts";

export const WORDS_AUDIO_BUCKET = "rita-word-audio";
export const MAX_STOP_WORDS = 20;
export const MIN_STOP_WORDS = 3;
export const MAX_STOP_SENTENCES = 10;

export type GermanArticle = "der" | "die" | "das";
export type FrenchArticle = "le" | "la" | "l'" | "les" | "un" | "une" | "des";
export type SpanishArticle = "el" | "la" | "los" | "las" | "un" | "una" | "unos" | "unas";
export type Article = GermanArticle | FrenchArticle | SpanishArticle;
export const ARTICLES: GermanArticle[] = ["der", "die", "das"];
export const FRENCH_ARTICLES: FrenchArticle[] = ["le", "la", "l'", "les", "un", "une", "des"];
export const SPANISH_ARTICLES: SpanishArticle[] = [
  "el",
  "la",
  "los",
  "las",
  "un",
  "una",
  "unos",
  "unas",
];

const ARTICLES_OF: Record<string, Article[]> = {
  de: ARTICLES,
  fr: FRENCH_ARTICLES,
  es: SPANISH_ARTICLES,
};

/** The articles a language's nouns are shown with; none for a language that is not taught that way. */
export function articlesOf(language: string): Article[] {
  return ARTICLES_OF[language] ?? [];
}

export type StopWord = {
  id: string;
  /** The word without its article ("Hund", "apple", "to run"). */
  word: string;
  /** A German, French or Spanish noun's article; null for anything else. */
  article: Article | null;
  /** A German noun's plural ("Hunde"), or "". */
  plural: string;
  /** The Arabic meaning, a few words. */
  meaning: string;
  /** The English meaning, for a learner who learns through English ("" or missing on older stops). */
  meaning_en?: string;
  /** One short sentence using the word exactly as written. */
  example: string;
  example_ar: string;
  /** The example in English ("" or missing on older stops). */
  example_en?: string;
  /** One emoji that pictures the word, or "". */
  emoji: string;
  /** Recordings of an older voice ("" on newer stops); the page says the text itself. */
  audio: string;
  audio_slow: string;
  example_audio: string;
  example_audio_slow: string;
};

/** A whole sentence of the stop, practised for its meaning, its word order and a gap. */
export type StopSentence = {
  id: string;
  text: string;
  /** Its meaning in Arabic. */
  meaning: string;
  /** Its meaning in English ("" or missing on older stops). */
  meaning_en?: string;
  /** One word of the sentence, exactly as written there, marked and taken out for a gap; or "". */
  focus: string;
  audio: string;
  audio_slow: string;
};

export type WordExercise =
  | "meaning"
  | "listen"
  | "reverse"
  | "match"
  | "letters"
  | "blank"
  | "speak"
  | "sentence_meaning"
  | "sentence_order";

export const WORD_EXERCISES: WordExercise[] = [
  "meaning",
  "listen",
  "reverse",
  "match",
  "letters",
  "blank",
  "speak",
  "sentence_meaning",
  "sentence_order",
];

export const WORD_EXERCISE_LABEL: Record<WordExercise, { ar: string; en: string; hint: string }> = {
  meaning: { ar: "شو معناها؟", en: "What does it mean?", hint: "بيشوف الكلمة وبيختار معناها" },
  listen: { ar: "اسمع واختار", en: "Listen and choose", hint: "بيسمع الكلمة وبيختار كيف بتنكتب" },
  reverse: {
    ar: "أي كلمة معناها…؟",
    en: "Which word means…?",
    hint: "بيشوف المعنى بالعربي وبيختار الكلمة",
  },
  match: { ar: "وصّل", en: "Match", hint: "بيوصّل كل كلمة بمعناها" },
  letters: { ar: "رتّب الحروف", en: "Build the word", hint: "بيركّب الكلمة من حروفها" },
  blank: { ar: "كمّل الجملة", en: "Fill the gap", hint: "بيختار الكلمة الناقصة من جملة" },
  speak: { ar: "قولها", en: "Say it", hint: "بيسمع، بيسجّل صوته، وبيقارن" },
  sentence_meaning: {
    ar: "شو معنى الجملة؟",
    en: "What does the sentence mean?",
    hint: "بيشوف ويسمع جملة كاملة وبيختار معناها",
  },
  sentence_order: {
    ar: "رتّب الجملة",
    en: "Order the sentence",
    hint: "بيرجّع كلمات الجملة لترتيبها الصح",
  },
};

/** Understand-stage exercises (one question per word) and practise-stage ones. */
const UNDERSTAND: WordExercise[] = ["meaning", "listen", "reverse"];
const UNDERSTAND_STEPS: string[] = [...UNDERSTAND, "sentence_meaning"];

/** The exercises a stop uses. Empty or missing: all of them. */
export function wordExerciseList(saved: readonly string[] | null | undefined): WordExercise[] {
  const picked = WORD_EXERCISES.filter((exercise) => saved?.includes(exercise));
  return picked.length ? picked : [...WORD_EXERCISES];
}

/** The exercises a learner can do on a device that has no voice for the language: none that is heard. */
export function exercisesHeard(exercises: WordExercise[], voiced: boolean): WordExercise[] {
  return voiced ? exercises : exercises.filter((exercise) => exercise !== "listen");
}

const AUDIO_PATH = /^words\/[0-9a-f-]{36}\/[a-z0-9-]{1,60}\.mp3$/;
const WORD_ID = /^[a-z0-9-]{4,40}$/;
const PICTURE = /\p{Extended_Pictographic}/u;

/**
 * One space between words. French writes a space before ? ! : ; » and after «; written as a
 * no-break space it stays one, so the sign never starts a line on its own.
 */
function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\s+/g, (space, at: number) =>
      space === "\u00a0" && (/[?!:;»]/.test(value[at + 1] ?? "") || value[at - 1] === "«")
        ? space
        : " ",
    )
    .trim()
    .slice(0, max);
}

/** Armenian's question, stress and exclamation marks stand over a vowel inside the word: «ի՞նչ», «արի՛». */
const MARKS = "\\u055B\\u055C\\u055E";
const ARMENIAN_MARKS = new RegExp(`[${MARKS}]`, "g");
const ARMENIAN_LETTER = /[\u0531-\u0556\u0561-\u0587]/;

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `w-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * One word from an admin's form or the AI, tidied: limits, an article only for German, an article
 * typed into the word moved to its field, only a real emoji. Null when the word or meaning is missing.
 */
export function cleanStopWord(raw: unknown, language: string): StopWord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  let word = text(row.word, 60);
  let article: Article | null = null;
  if (language === "de") {
    const given = text(row.article, 3).toLowerCase();
    if (ARTICLES.includes(given as GermanArticle)) article = given as GermanArticle;
    const typed = /^(der|die|das)\s+(.+)$/i.exec(word);
    if (typed) {
      article ??= typed[1].toLowerCase() as Article;
      word = typed[2];
    }
  } else {
    const given = text(row.article, 4).toLowerCase().replace("’", "'") as Article;
    if (articlesOf(language).includes(given)) article = given;
  }
  const meaning = text(row.meaning, 80);
  if (!word || !meaning) return null;
  const emoji = text(row.emoji, 16);
  const audio = (field: "audio" | "audio_slow" | "example_audio" | "example_audio_slow") => {
    const value = text(row[field], 120);
    return AUDIO_PATH.test(value) ? value : "";
  };
  const id = text(row.id, 40);
  return {
    id: WORD_ID.test(id) ? id : newId(),
    word,
    article,
    plural: language === "de" ? text(row.plural, 60) : "",
    meaning,
    meaning_en: text(row.meaning_en, 80),
    example: text(row.example, 200),
    example_ar: text(row.example_ar, 240),
    example_en: text(row.example_en, 240),
    emoji: PICTURE.test(emoji) ? [...emoji].slice(0, 4).join("") : "",
    audio: audio("audio"),
    audio_slow: audio("audio_slow"),
    example_audio: audio("example_audio"),
    example_audio_slow: audio("example_audio_slow"),
  };
}

/** One sentence from the editor or the AI, tidied. Null without the sentence or its meaning. */
export function cleanStopSentence(raw: unknown): StopSentence | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const sentence = text(row.text, 200);
  const meaning = text(row.meaning, 240);
  if (!sentence || !meaning) return null;
  const focus = text(row.focus, 60);
  const audio = (field: "audio" | "audio_slow") => {
    const value = text(row[field], 120);
    return AUDIO_PATH.test(value) ? value : "";
  };
  const id = text(row.id, 40);
  return {
    id: WORD_ID.test(id) ? id : newId(),
    text: sentence,
    meaning,
    meaning_en: text(row.meaning_en, 240),
    // A focus word must be in the sentence as written, or the gap could not be made.
    focus: focus && gapIn(sentence, focus) ? focus : "",
    audio: audio("audio"),
    audio_slow: audio("audio_slow"),
  };
}

/** A list of sentences: cleaned, each once, at most MAX_STOP_SENTENCES. */
export function cleanStopSentences(list: unknown): StopSentence[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  const sentences: StopSentence[] = [];
  for (const raw of list) {
    const sentence = cleanStopSentence(raw);
    if (!sentence) continue;
    const key = wordKey(sentence.text);
    if (seen.has(key)) continue;
    seen.add(key);
    if (ids.has(sentence.id)) sentence.id = newId();
    ids.add(sentence.id);
    sentences.push(sentence);
    if (sentences.length === MAX_STOP_SENTENCES) break;
  }
  return sentences;
}

/**
 * Comparable form of a word or meaning: case, spacing, edge punctuation, ß/ss, and the Armenian
 * marks written over a vowel (ի՞նչ) with its two ways of writing և ignored.
 */
export function wordKey(value: string): string {
  return foldJapanese(value)
    .normalize("NFC")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(ARMENIAN_MARKS, "")
    .replace(/ե[ւվ]/g, "և")
    .replace(/^[\s"'“”„«»().,!?;:¿¡։՝。、？！「」-]+|[\s"'“”„«»().,!?;:¿¡։՝。、？！「」-]+$/g, "")
    .replace(/\s+/g, " ");
}

/** A list from the editor or the AI: cleaned, one entry per word, at most MAX_STOP_WORDS. */
export function cleanStopWords(list: unknown, language: string): StopWord[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  const words: StopWord[] = [];
  for (const raw of list) {
    const word = cleanStopWord(raw, language);
    if (!word) continue;
    const key = `${word.article ?? ""} ${wordKey(word.word)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ids.has(word.id)) word.id = newId();
    ids.add(word.id);
    words.push(word);
    if (words.length === MAX_STOP_WORDS) break;
  }
  return words;
}

/** What the voice says for a word: a noun with its article ("der Hund", "le chien", "l'école"). */
export function spokenWord(word: Pick<StopWord, "word" | "article">): string {
  if (!word.article) return word.word;
  return word.article.endsWith("'")
    ? `${word.article}${word.word}`
    : `${word.article} ${word.word}`;
}

// ---------- the learner's rounds ----------

/**
 * The stop as a learner who learns through English sees it: each meaning and example translation
 * in English where the stop has one, the Arabic otherwise. The rounds then build their choices from
 * what the learner reads.
 */
export function wordsForLearner(
  words: StopWord[],
  sentences: StopSentence[],
  learner: "ar" | "en",
): { words: StopWord[]; sentences: StopSentence[] } {
  if (learner !== "en") return { words, sentences };
  const en = (value: string | undefined, fallback: string) => value?.trim() || fallback;
  return {
    words: words.map((word) => ({
      ...word,
      meaning: en(word.meaning_en, word.meaning),
      example_ar: en(word.example_en, word.example_ar),
    })),
    sentences: sentences.map((sentence) => ({
      ...sentence,
      meaning: en(sentence.meaning_en, sentence.meaning),
    })),
  };
}

type StopCopy = { words: StopWord[]; pool: PoolSentence[] };

/** A words stop as one learner reads it. */
export type LearnerStop = {
  /** Every meaning as it shows now: translated, else in English, else as written. */
  words: StopWord[];
  sentences: StopSentence[];
  pool: PoolSentence[];
  /** Only the learner's own language ("" where it is not there yet); null: nothing is translated. */
  own: StopCopy | null;
  /** The stop without its translations: English, else as written. */
  base: StopCopy;
};

/**
 * The stop in the learner's language. `visit` gives the translations there are so far (null when
 * the stop has none to wait for: an Arabic reader, or an English one whose stop is all in English).
 */
export function stopForLearner(
  words: StopWord[],
  sentences: StopSentence[],
  code: string,
  visit: Visit | null,
): LearnerStop {
  const base = wordsForLearner(words, sentences, code === "ar" ? "ar" : "en");
  const basePool = sentencePool(base.words, base.sentences);
  if (!visit) {
    const copy = { words: base.words, pool: basePool };
    return { ...base, pool: basePool, own: null, base: copy };
  }
  const from = code === "en" ? base : { words, sentences };
  const own = mapWords(from.words, from.sentences, (ar, _en, about) => visit(ar, "", about));
  // The pool keeps the places it has in the base, so a step means the same sentence all along.
  const ownPool = basePool.map((item) => ({
    ...item,
    meaning:
      item.sentence !== undefined
        ? own.sentences[item.sentence].meaning
        : own.words[item.word!].example_ar,
  }));
  return {
    words: base.words.map((word, i) => ({
      ...word,
      meaning: own.words[i].meaning || word.meaning,
      example_ar: own.words[i].example_ar || word.example_ar,
    })),
    sentences: base.sentences.map((sentence, i) => ({
      ...sentence,
      meaning: own.sentences[i].meaning || sentence.meaning,
    })),
    pool: basePool.map((item, i) => ({ ...item, meaning: ownPool[i].meaning || item.meaning })),
    own: { words: own.words, pool: ownPool },
    base: { words: base.words, pool: basePool },
  };
}

/** Whether a stop has a meaning in Arabic that has no English copy. */
export function lacksEnglish(words: StopWord[], sentences: StopSentence[]): boolean {
  const english = wordsForLearner(words, sentences, "en");
  return (
    english.words.some((word) => arabicText(word.meaning) || arabicText(word.example_ar)) ||
    english.sentences.some((sentence) => arabicText(sentence.meaning))
  );
}

/** Whether a meaning is written in Arabic letters (for its direction on the page). */
export function arabicText(value: string): boolean {
  return /[\u0600-\u06ff]/.test(value);
}

/**
 * The sentences a round practises: the stop's own sentences first, then the words' examples that
 * have a translation (each sentence once). `sentence` / `word` say where each one came from.
 */
export type PoolSentence = {
  text: string;
  meaning: string;
  focus: string;
  audio: string;
  audio_slow: string;
  sentence?: number;
  word?: number;
};

export function sentencePool(words: StopWord[], sentences: StopSentence[]): PoolSentence[] {
  const seen = new Set<string>();
  const pool: PoolSentence[] = [];
  sentences.forEach((sentence, index) => {
    const key = wordKey(sentence.text);
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({
      text: sentence.text,
      meaning: sentence.meaning,
      focus: sentence.focus,
      audio: sentence.audio,
      audio_slow: sentence.audio_slow,
      sentence: index,
    });
  });
  words.forEach((word, index) => {
    if (!word.example || !word.example_ar) return;
    const key = wordKey(word.example);
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({
      text: word.example,
      meaning: word.example_ar,
      focus: blankSentence(word) ? word.word : "",
      audio: word.example_audio,
      audio_slow: word.example_audio_slow,
      word: index,
    });
  });
  return pool;
}

export type WordStep =
  | { type: "learn"; word: number }
  | { type: "learn_sentence"; sentence: number }
  | { type: "meaning" | "listen" | "reverse"; word: number; options: number[] }
  | { type: "sentence_meaning"; sentence: number; options: number[] }
  | { type: "match"; words: number[] }
  | { type: "letters"; word: number; tiles: string[] }
  | { type: "blank"; word: number; options: number[]; before: string; after: string }
  | { type: "sentence_order"; sentence: number; tiles: string[] }
  | { type: "sentence_gap"; sentence: number; options: string[]; before: string; after: string }
  | { type: "speak"; word: number };

export type WordStage = "learn" | "understand" | "practise";

export function wordStageOf(step: WordStep): WordStage {
  if (step.type === "learn" || step.type === "learn_sentence") return "learn";
  return UNDERSTAND_STEPS.includes(step.type) ? "understand" : "practise";
}

/** Steps that are marked right or wrong (meeting a word or sentence and saying it are not). */
export function isGraded(step: WordStep): boolean {
  return step.type !== "learn" && step.type !== "learn_sentence" && step.type !== "speak";
}

export function shuffle<T>(values: T[], random: () => number = Math.random): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Up to four choices (word indexes) with the right one among them. Choices never repeat a word
 * or a meaning, so two words that mean the same cannot both be offered.
 */
export function wordOptions(
  words: StopWord[],
  right: number,
  random: () => number = Math.random,
  size = 4,
  usable: (index: number) => boolean = () => true,
): number[] {
  const seenWord = new Set([wordKey(words[right].word)]);
  const seenMeaning = new Set([wordKey(words[right].meaning)]);
  const others: number[] = [];
  for (const index of shuffle(
    words.map((_, i) => i),
    random,
  )) {
    if (index === right || !usable(index)) continue;
    const w = wordKey(words[index].word);
    const m = wordKey(words[index].meaning);
    if (seenWord.has(w) || seenMeaning.has(m)) continue;
    seenWord.add(w);
    seenMeaning.add(m);
    others.push(index);
    if (others.length === size - 1) break;
  }
  return shuffle([right, ...others], random);
}

/** The letters of a word in a mixed order that is never the word itself. Null: not a fit. */
export function letterTiles(word: string, random: () => number = Math.random): string[] | null {
  // Armenian's ու is one letter of its alphabet, so it is one tile; a small Japanese ゃ goes with its sign.
  const letters: string[] =
    word.toLowerCase().match(/ու|.[ぁぃぅぇぉゃゅょァィゥェォャュョ]?/gsu) ?? [];
  if (letters.length < 3 || letters.length > 12 || /[\s\d]/.test(word)) return null;
  if (new Set(letters).size < 2) return null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const mixed = shuffle(letters, random);
    if (mixed.join("") !== letters.join("")) return mixed;
  }
  return [...letters.slice(1), letters[0]];
}

/** A sentence with one whole word taken out (case aside), when the word is in it as written. */
export function gapIn(
  sentence: string,
  word: string,
): { before: string; after: string; found: string } | null {
  if (!sentence || !word) return null;
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // An Armenian word is still itself when the sentence puts a mark over one of its vowels.
  // A Japanese word may hold borders of its own words that nobody sees: «電話をかけます».
  const escaped = ARMENIAN_LETTER.test(word)
    ? [...word].map((letter) => `${escape(letter)}[${MARKS}]?`).join("")
    : japaneseText(word)
      ? [...plainJapanese(word).replace(/\s+/g, "")].map(escape).join("[\\s\\u200b]*")
      : escape(word);
  const inside = `\\p{L}\\p{N}${MARKS}`;
  const whole = `(^|[^${inside}])(${escaped})(?=$|[^${inside}])`;
  // Korean writes its particles and «to be» onto the noun: 친구 is the word in 친구가 and 친구예요.
  const withEnd = `(^|[^${inside}])(${escaped})(?=${NOUN_END}(?:$|[^${inside}]))`;
  const match =
    new RegExp(whole, "iu").exec(sentence) ??
    (koreanText(word) ? new RegExp(withEnd, "iu").exec(sentence) : null);
  if (!match) return null;
  const at = match.index + match[1].length;
  return {
    before: sentence.slice(0, at),
    after: sentence.slice(at + match[2].length),
    found: match[2],
  };
}

/** The example with the word taken out, when it holds the word exactly as written. */
export function blankSentence(word: StopWord): { before: string; after: string } | null {
  const gap = gapIn(word.example, word.word);
  return gap && { before: gap.before, after: gap.after };
}

/** Up to four sentence choices (pool indexes), never two with the same text or meaning. */
export function sentenceOptions(
  pool: PoolSentence[],
  right: number,
  random: () => number = Math.random,
  size = 4,
  usable: (index: number) => boolean = () => true,
): number[] {
  const seenText = new Set([wordKey(pool[right].text)]);
  const seenMeaning = new Set([wordKey(pool[right].meaning)]);
  const others: number[] = [];
  for (const index of shuffle(
    pool.map((_, i) => i),
    random,
  )) {
    if (index === right || !usable(index)) continue;
    const t = wordKey(pool[index].text);
    const m = wordKey(pool[index].meaning);
    if (seenText.has(t) || seenMeaning.has(m)) continue;
    seenText.add(t);
    seenMeaning.add(m);
    others.push(index);
    if (others.length === size - 1) break;
  }
  return shuffle([right, ...others], random);
}

/** A sentence's words; a sign that stands apart in French ("Ça va ?") stays with its word. */
export function sentenceWords(sentence: string): string[] {
  if (japaneseText(sentence)) return japanesePhrases(sentence);
  return sentence
    .trim()
    .replace(/\s+/g, " ")
    .replace(/ (?=[?!:;»]+(?: |$))/g, "\u00a0")
    .replace(/« /g, "«\u00a0")
    .split(" ")
    .filter(Boolean);
}

/** The words of a sentence in a mixed order that is never the sentence itself. Null: not a fit. */
export function sentenceTiles(
  sentence: string,
  random: () => number = Math.random,
): string[] | null {
  const words = sentenceWords(sentence);
  if (words.length < 3 || words.length > 10) return null;
  if (new Set(words).size < 2) return null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const mixed = shuffle(words, random);
    if (mixed.join(" ") !== words.join(" ")) return mixed;
  }
  return [...words.slice(1), words[0]];
}

/** A built sentence against the sentence (spacing aside; order, case and punctuation count). */
export function sameSentence(built: string[], sentence: string): boolean {
  // A simple Japanese or Korean sentence keeps its verb at the end and lets the phrases before it change places.
  if (japaneseText(sentence)) return sameJapaneseSentence(built, sentence);
  if (koreanText(sentence)) return sameKoreanSentence(built, sentenceWords(sentence));
  return built.join(" ") === sentenceWords(sentence).join(" ");
}

/** The words offered for a sentence's gap: its focus word and others of the stop. */
export function gapChoices(
  pool: PoolSentence[],
  words: StopWord[],
  right: number,
  random: () => number = Math.random,
  size = 4,
): string[] {
  const answer = pool[right].focus;
  const seen = new Set([wordKey(answer)]);
  const others: string[] = [];
  const candidates = shuffle(
    [...words.map((word) => word.word), ...pool.map((item) => item.focus)],
    random,
  );
  for (const candidate of candidates) {
    const key = wordKey(candidate);
    if (!key || seen.has(key) || /\s/.test(candidate)) continue;
    seen.add(key);
    others.push(candidate);
    if (others.length === size - 1) break;
  }
  return shuffle([answer, ...others], random);
}

/** Words in groups of three to five for «وصّل». */
export function matchGroups(indexes: number[]): number[][] {
  if (indexes.length < 3) return [];
  const count = Math.ceil(indexes.length / 5);
  const groups: number[][] = [];
  let from = 0;
  for (let g = 0; g < count; g++) {
    const size = Math.ceil((indexes.length - from) / (count - g));
    groups.push(indexes.slice(from, from + size));
    from += size;
  }
  return groups;
}

const PRACTISE_LIMIT = {
  letters: 3,
  blank: 3,
  speak: 3,
  sentenceMeaning: 4,
  sentenceOrder: 4,
  sentenceGap: 3,
} as const;

/** Which words and sentences (pool indexes) a round is about; all of them when not given. */
export type RoundTargets = { words: number[]; sentences: number[] };

/** The stop's own sentences first, each group in a mixed order. */
function preferOwn(pool: PoolSentence[], indexes: number[], random: () => number) {
  return [
    ...shuffle(
      indexes.filter((i) => pool[i].sentence !== undefined),
      random,
    ),
    ...shuffle(
      indexes.filter((i) => pool[i].sentence === undefined),
      random,
    ),
  ];
}

/**
 * The learner's rounds: every word met on its own card, then the stop's own sentences, one
 * understand question per word (the kinds take turns) and some sentence meanings, then practice
 * (match, letters, gaps, sentence order, speaking). `only` limits the round to some words and
 * sentences (repeating the mistakes); all the others still serve as wrong choices.
 */
export function buildWordSteps(
  words: StopWord[],
  exercises: WordExercise[],
  {
    sentences = [],
    only,
    random = Math.random,
  }: { sentences?: StopSentence[]; only?: RoundTargets; random?: () => number } = {},
): WordStep[] {
  if (!words.length) return [];
  const pool = sentencePool(words, sentences);
  const targets = (only ? only.words : words.map((_, i) => i)).filter((i) => i < words.length);
  const sentenceTargets = (only ? only.sentences : pool.map((_, i) => i)).filter(
    (i) => i < pool.length,
  );
  const steps: WordStep[] = targets.map((word) => ({ type: "learn", word }));
  for (const index of sentenceTargets)
    if (pool[index].sentence !== undefined) steps.push({ type: "learn_sentence", sentence: index });
  const canChoose = words.length >= 2;

  const understand = UNDERSTAND.filter((exercise) => exercises.includes(exercise));
  if (understand.length && canChoose) {
    shuffle(targets, random).forEach((word, i) => {
      const type = understand[i % understand.length] as "meaning" | "listen" | "reverse";
      steps.push({ type, word, options: wordOptions(words, word, random) });
    });
  }
  if (exercises.includes("sentence_meaning") && pool.length >= 2) {
    for (const sentence of preferOwn(pool, sentenceTargets, random).slice(
      0,
      PRACTISE_LIMIT.sentenceMeaning,
    ))
      steps.push({
        type: "sentence_meaning",
        sentence,
        options: sentenceOptions(pool, sentence, random),
      });
  }

  if (exercises.includes("match") && targets.length) {
    let pool = shuffle(targets, random);
    if (pool.length < 3) {
      const extra = shuffle(
        words.map((_, i) => i).filter((i) => !pool.includes(i)),
        random,
      ).slice(0, 3 - pool.length);
      pool = [...pool, ...extra];
    }
    for (const group of matchGroups(pool)) steps.push({ type: "match", words: group });
  }

  const letters: WordStep[] = [];
  if (exercises.includes("letters")) {
    for (const word of shuffle(targets, random)) {
      const tiles = letterTiles(words[word].word, random);
      if (tiles) letters.push({ type: "letters", word, tiles });
      if (letters.length === PRACTISE_LIMIT.letters) break;
    }
  }
  const blanks: WordStep[] = [];
  if (exercises.includes("blank") && canChoose) {
    for (const word of shuffle(targets, random)) {
      const parts = blankSentence(words[word]);
      if (parts)
        blanks.push({ type: "blank", word, options: wordOptions(words, word, random), ...parts });
      if (blanks.length === PRACTISE_LIMIT.blank) break;
    }
  }
  // Letters and gaps take turns so two of the same kind rarely follow each other.
  for (let i = 0; i < Math.max(letters.length, blanks.length); i++) {
    if (letters[i]) steps.push(letters[i]);
    if (blanks[i]) steps.push(blanks[i]);
  }

  // Whole sentences: order the words, and a gap in the stop's own sentences (the examples have
  // their gaps above). The two kinds take turns too.
  const orders: WordStep[] = [];
  if (exercises.includes("sentence_order")) {
    for (const sentence of preferOwn(pool, sentenceTargets, random)) {
      const tiles = sentenceTiles(pool[sentence].text, random);
      if (tiles) orders.push({ type: "sentence_order", sentence, tiles });
      if (orders.length === PRACTISE_LIMIT.sentenceOrder) break;
    }
  }
  const gaps: WordStep[] = [];
  if (exercises.includes("blank")) {
    for (const sentence of shuffle(sentenceTargets, random)) {
      const item = pool[sentence];
      const gap = item.sentence !== undefined && item.focus ? gapIn(item.text, item.focus) : null;
      const options = gap ? gapChoices(pool, words, sentence, random) : [];
      if (gap && options.length >= 2)
        gaps.push({
          type: "sentence_gap",
          sentence,
          options,
          before: gap.before,
          after: gap.after,
        });
      if (gaps.length === PRACTISE_LIMIT.sentenceGap) break;
    }
  }
  for (let i = 0; i < Math.max(orders.length, gaps.length); i++) {
    if (orders[i]) steps.push(orders[i]);
    if (gaps[i]) steps.push(gaps[i]);
  }

  if (exercises.includes("speak")) {
    for (const word of shuffle(targets, random).slice(0, PRACTISE_LIMIT.speak))
      steps.push({ type: "speak", word });
  }
  return steps;
}

/** A step as it is shown, with the stop's words and sentences in the one language it is shown in. */
export type StepView = { step: WordStep; words: StopWord[]; pool: PoolSentence[] };

const meaningsOf = (copy: StopCopy) => ({
  words: copy.words.map((word) => word.meaning),
  pool: copy.pool.map((item) => item.meaning),
});

/** Whether a step shows a meaning that is not translated yet. */
export function stepUntranslated(step: WordStep, { own, base }: LearnerStop): boolean {
  if (!own) return false;
  if ("sentence" in step) {
    const shown = step.type === "sentence_meaning" ? step.options : [step.sentence];
    return shown.some((i) => !own.pool[i].meaning);
  }
  const shown =
    step.type === "match" ? step.words : step.type === "meaning" ? step.options : [step.word];
  if (shown.some((i) => !own.words[i].meaning)) return true;
  return (
    (step.type === "learn" || step.type === "blank") &&
    Boolean(base.words[step.word].example_ar) &&
    !own.words[step.word].example_ar
  );
}

/**
 * A step the learner is about to see, with what is translated by now. The round was put together
 * from the meanings there were then: two words can turn out to read the same in the learner's
 * language, and one can be left without a translation. So the choices of a question are all in one
 * language and all different (picked again if they have to be, the right one always among them), and
 * a match leaves out a tile that would read like another.
 */
export function stepForLearner(
  step: WordStep,
  stop: LearnerStop,
  random: () => number = Math.random,
): StepView {
  const { own, base, words, pool } = stop;
  if (!own) return { step, words, pool };
  const different = (texts: string[], list: number[]) =>
    new Set(list.map((i) => wordKey(texts[i]))).size === list.length;

  if (step.type === "reverse" || step.type === "blank") {
    const texts = words.map((word) => word.meaning);
    const options = different(texts, step.options)
      ? step.options
      : wordOptions(words, step.word, random);
    return { step: { ...step, options }, words, pool };
  }

  for (const copy of [own, base]) {
    const texts = meaningsOf(copy);
    // The base can hold English beside Arabic: then only what is written like the right one.
    const usable = (list: string[], like: number) => (i: number) =>
      Boolean(list[i]) && (copy === own || arabicText(list[i]) === arabicText(list[like]));
    const shown = { words: copy.words, pool: copy.pool };
    if (step.type === "meaning" || step.type === "sentence_meaning") {
      const asked = step.type === "meaning";
      const list = asked ? texts.words : texts.pool;
      const right = "word" in step ? step.word : step.sentence;
      if (!list[right]) continue;
      const fits = usable(list, right);
      const options =
        step.options.every(fits) && different(list, step.options)
          ? step.options
          : asked
            ? wordOptions(copy.words, right, random, 4, fits)
            : sentenceOptions(copy.pool, right, random, 4, fits);
      if (options.length >= Math.min(3, step.options.length))
        return { step: { ...step, options }, ...shown };
    } else if (step.type === "match") {
      const seen = new Set<string>();
      const first = step.words.find((i) => texts.words[i]);
      if (first === undefined) continue;
      const group = step.words.filter((i) => {
        const key = wordKey(texts.words[i]);
        return usable(texts.words, first)(i) && !seen.has(key) && Boolean(seen.add(key));
      });
      if (group.length >= Math.min(3, step.words.length))
        return { step: { ...step, words: group }, ...shown };
    }
  }
  return { step, words, pool };
}

/** The words a step tests. */
export function stepWords(step: WordStep): number[] {
  if (step.type === "match") return step.words;
  return "word" in step ? [step.word] : [];
}

/** The sentences (pool indexes) a step tests. */
export function stepSentences(step: WordStep): number[] {
  return "sentence" in step ? [step.sentence] : [];
}

/** How a finished round went: the graded steps right, and which words and sentences to review. */
export function wordRoundResult(
  steps: WordStep[],
  results: Record<number, { right: boolean; missed?: number[] }>,
): {
  right: number;
  graded: number;
  review: number[];
  learnt: number[];
  reviewSentences: number[];
} {
  let right = 0;
  let graded = 0;
  const review = new Set<number>();
  const reviewSentences = new Set<number>();
  const seen = new Set<number>();
  const sorted = (values: Set<number>) => [...values].sort((a, b) => a - b);
  steps.forEach((step, index) => {
    for (const word of stepWords(step)) seen.add(word);
    if (!isGraded(step)) return;
    const result = results[index];
    if (!result) return;
    graded += 1;
    if (result.right) right += 1;
    else if (step.type === "match")
      for (const word of result.missed ?? step.words) review.add(word);
    else {
      for (const word of stepWords(step)) review.add(word);
      for (const sentence of stepSentences(step)) reviewSentences.add(sentence);
    }
  });
  const learnt = [...seen].filter((word) => !review.has(word)).sort((a, b) => a - b);
  return {
    right,
    graded,
    review: sorted(review),
    learnt,
    reviewSentences: sorted(reviewSentences),
  };
}

/**
 * The words and sentences the learner still has to get right before the stop counts as finished.
 * A round over the whole stop starts the list again from its own mistakes; a round over the
 * mistakes takes off what came right this time and adds anything that went wrong in it.
 */
export function owedAfter(
  before: RoundTargets | null,
  steps: WordStep[],
  results: Record<number, { right: boolean; missed?: number[] }>,
): RoundTargets {
  const { review, reviewSentences } = wordRoundResult(steps, results);
  if (!before) return { words: review, sentences: reviewSentences };
  const tested = roundHistory(steps, results);
  const left = (old: number[], seen: Map<number, boolean[]>, wrong: number[]) =>
    [...new Set([...old.filter((i) => !seen.has(i)), ...wrong])].sort((x, y) => x - y);
  return {
    words: left(before.words, tested.words, review),
    sentences: left(before.sentences, tested.sentences, reviewSentences),
  };
}

/** A typed or built answer against the word (case, spacing and ß/ss ignored). */
export function sameWord(answer: string, word: string): boolean {
  return wordKey(answer) === wordKey(word);
}

/**
 * Every answer of a round per word and per sentence (pool index), in order: true right, false
 * wrong. A match counts as wrong only for the words missed in it.
 */
export function roundHistory(
  steps: WordStep[],
  results: Record<number, { right: boolean; missed?: number[] }>,
): { words: Map<number, boolean[]>; sentences: Map<number, boolean[]> } {
  const words = new Map<number, boolean[]>();
  const sentences = new Map<number, boolean[]>();
  const add = (map: Map<number, boolean[]>, key: number, right: boolean) =>
    map.set(key, [...(map.get(key) ?? []), right]);
  steps.forEach((step, index) => {
    const result = results[index];
    if (!isGraded(step) || !result) return;
    if (step.type === "match") {
      for (const word of step.words)
        add(words, word, result.right || !(result.missed ?? step.words).includes(word));
      return;
    }
    for (const word of stepWords(step)) add(words, word, result.right);
    for (const sentence of stepSentences(step)) add(sentences, sentence, result.right);
  });
  return { words, sentences };
}

/** Stars for a round: one for finishing, two from 60% right, three from 85%. */
export function roundStars(right: number, graded: number): 1 | 2 | 3 {
  if (!graded) return 3;
  const share = right / graded;
  return share >= 0.85 ? 3 : share >= 0.6 ? 2 : 1;
}
