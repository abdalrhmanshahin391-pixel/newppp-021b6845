// The free conversation's mark under the learner's sentence (Dec 2026): Uzywa starts her reply with
// [[OK]] when the sentence they said is right (judged in the language they said it in: grammar,
// word order and words), [[FIX]] when it has a real mistake or stops unfinished. The voice worker
// keeps the mark out of her voice (rita_grammar_mark.py); the page reads it from the model's text and
// strips it from what it shows and saves. It comes with the reply, so it costs nothing more.
//
// Every line shows a mark: a green check when right, and «?» otherwise. «?» covers a mistake
// ("fix"), an Arabic or mixed line ("say": the panel shows it in the language being learned) and a
// line Uzywa did not mark ("check": the panel judges it, and its answer becomes the saved mark).

export type GrammarMark = "ok" | "fix";

// A leading mark, with any space or line around it.
const LEADING_MARK = /^\s*\[\[\s*(ok|fix)\s*\]\]\s*/i;

/** The mark at the start of a reply (or null), and the reply without it. */
export function readGrammarMark(text: string): { mark: GrammarMark | null; text: string } {
  const found = LEADING_MARK.exec(text);
  if (!found) return { mark: null, text };
  return { mark: found[1]!.toLowerCase() as GrammarMark, text: text.slice(found[0].length) };
}

/** A saved value as a mark (anything else is no mark). */
export function asGrammarMark(value: unknown): GrammarMark | null {
  return value === "ok" || value === "fix" ? value : null;
}

/** What the badge under a line means. Only "ok" and "fix" are saved; the others come from the line. */
export type ShownMark = GrammarMark | "say" | "check";

// Arabic script, including the presentation forms a keyboard or recogniser can produce.
const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** The line has Arabic in it (all Arabic, or Arabic mixed with the language being learned). */
export function hasArabic(text: string): boolean {
  return ARABIC_LETTER.test(text);
}

const ENGLISH_WORDS = new Set(
  "the a an is are was were i you he she we they it my your what how why when where can could do does did don't i'm it's this that and or but to of for with have has please".split(
    " ",
  ),
);
const GERMAN_WORDS = new Set(
  "der die das ein eine ist sind war ich du er sie wir ihr es mein dein was wie warum wann wo kann können und oder aber zu von für mit habe hast hat nicht bitte ja nein".split(
    " ",
  ),
);

// French and Spanish little words that English does not have. English shares "a", "on" and "he" with
// them ("on a mangé", "he ido a casa"), so one of these outweighs two shared words.
const FRENCH_SPANISH_WORDS = new Set(
  "je j tu il elle nous vous ils le la les un une des du est suis es et mais que qui pas avec pour dans mon ma très oui non el los las una uno y pero yo tú está estoy soy muy con por para mi hoy sí ido".split(
    " ",
  ),
);

/**
 * A line said in English rather than the German, French or Spanish being learned, for a learner who
 * learns through English: more English little words than the others' ones. Rough on purpose; a
 * short or unclear line is not.
 */
export function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/[a-zà-öø-ÿœ']+/g) ?? [];
  let english = 0;
  let other = 0;
  for (const word of words) {
    if (ENGLISH_WORDS.has(word)) english += 1;
    if (GERMAN_WORDS.has(word)) other += 1;
    if (FRENCH_SPANISH_WORDS.has(word) || /^(?:j|l|d|c|n|m|t|qu)'./.test(word)) other += 2;
  }
  return english >= 2 && english > other;
}

/**
 * The badge a learner's line shows. `learning` is the language being learned ("en", "de"…);
 * `waiting`: Uzywa has not started the reply that carries this line's mark yet.
 */
export function shownMark(
  grammar: GrammarMark | null | undefined,
  text: string,
  learning: string | null,
  waiting: boolean,
  learner: "ar" | "en" = "ar",
): ShownMark | null {
  if (grammar) return grammar;
  if (waiting || !text.trim()) return null;
  // A learner who learns through English and says a line in English: show it in the language
  // being learned, as an Arabic line is shown for an Arabic speaker.
  if (learner === "en" && learning !== "en" && looksEnglish(text)) return "say";
  if (learning !== "ar" && hasArabic(text)) return "say";
  // A line in the learner's own letters (Hindi, Russian…) while learning a language in Latin ones.
  const latin = learning !== "hy" && learning !== "ja" && learning !== "ar";
  const other = /\p{L}/u.test(text) && !/[\p{Script=Latin}]/u.test(text);
  return latin && other ? "say" : "check";
}

/** The panel's judgement of an unmarked line, from its first answer. */
export function verdictOf(corrected: string | null): GrammarMark {
  return corrected ? "fix" : "ok";
}
