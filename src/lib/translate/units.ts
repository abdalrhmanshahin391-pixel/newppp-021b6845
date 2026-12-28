/**
 * What of a lesson, a words stop, a quiz or a page has to be translated, and how the translation is
 * put back in its place. The same walk collects the texts and fills them in, so a text can never
 * land somewhere else. Only texts written in Arabic (the language the lessons are explained in) are
 * collected: words and sentences of the language being taught are never sent to be translated.
 *
 * The texts are cut into small parts that are translated side by side, so a whole lesson takes about
 * as long as one of its parts. Pure: no React, no database, no model.
 */
import type { GuideContent, Section } from "../guides/guide-content.ts";
import type { StopSentence, StopWord } from "../path-words.ts";

/** One text to translate. */
export type Unit = {
  /** The text itself in Arabic, and the taught text it belongs to: what makes two units the same. */
  id: string;
  ar: string;
  /** The reviewed English copy of the same text, when the lesson has one (better to translate from). */
  en?: string;
  /** The text of the taught language this one explains or gives the meaning of. */
  about?: string;
  /** Set on the answer choices of one question: two of them must never read the same. */
  choice?: number;
};

/** Gives the text to show for an Arabic one. Collecting returns it as it is. */
export type Visit = (ar: string, en: string | undefined, about?: string, choice?: number) => string;

const ARABIC = /[\u0600-\u06ff]/;
export const hasArabic = (text: string | null | undefined): text is string =>
  Boolean(text) && ARABIC.test(text as string);

export const unitId = (ar: string, about?: string) => (about ? `${ar}\u0001${about}` : ar);

/** Texts of a document to translate, each once, in the order the learner meets them. */
export function collect(walk: (visit: Visit) => unknown): Unit[] {
  const units = new Map<string, Unit>();
  walk((ar, en, about, choice) => {
    const id = unitId(ar, about);
    if (!units.has(id))
      units.set(id, {
        id,
        ar,
        ...(en ? { en } : {}),
        ...(about ? { about } : {}),
        ...(choice === undefined ? {} : { choice }),
      });
    return ar;
  });
  return [...units.values()];
}

/** Fills in what was translated; a text not translated yet shows in English, or as written. */
export function filledWith(done: ReadonlyMap<string, string>): Visit {
  return (ar, en, about) => done.get(unitId(ar, about)) ?? en ?? ar;
}

export function partsOf<T>(units: readonly T[], size: number): T[][] {
  const parts: T[][] = [];
  for (let at = 0; at < units.length; at += size) parts.push(units.slice(at, at + size));
  return parts;
}

/** Changes when any Arabic text of the part (or what it is about) changes: then it is done again. */
export function partHash(units: readonly Unit[]): string {
  const text = units.map((unit) => unit.id).join("\u0002");
  // Two 53-bit cyrb53 sums: the same on the server and in tests, with no crypto to wait for.
  const sum = (seed: number) => {
    let a = 0xdeadbeef ^ seed;
    let b = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  };
  return `${sum(1)}-${sum(2)}`;
}

// ---- a study page (a green lesson) -------------------------------------------------------------

/** How many texts of a study page go together. */
export const GUIDE_PART = 12;

const ARABIC_NAME = "العربية";

/** "Bonjour, Omar. — مرحبًا، عمر.": the taught sentence stays, only its meaning is translated. */
function meaningAfterDash(text: string): { said: string; meaning: string } | null {
  const at = text.indexOf(" — ");
  if (at < 1) return null;
  const said = text.slice(0, at);
  const meaning = text.slice(at + 3);
  return !hasArabic(said) && hasArabic(meaning) ? { said, meaning } : null;
}

/** The same place in the English copy, when that copy has the same shape there. */
type Copy = GuideContent | null | undefined;

function sameShape(a: Section, b: Section | undefined): b is Section {
  if (!b || a.kind !== b.kind) return false;
  if (a.kind === "table" && b.kind === "table")
    return (
      a.columns.length === b.columns.length &&
      a.rows.length === b.rows.length &&
      a.rows.every((row, r) => row.length === b.rows[r].length)
    );
  if (a.kind === "matrix" && b.kind === "matrix")
    return a.columns.length === b.columns.length && a.rows.length === b.rows.length;
  if (a.kind === "usage" && b.kind === "usage") return a.items.length === b.items.length;
  if (a.kind === "rules" && b.kind === "rules")
    return (
      a.items.length === b.items.length &&
      a.items.every((item, i) => item.examples.length === b.items[i].examples.length)
    );
  return false;
}

/**
 * A study page with every Arabic text passed through `visit`. `nativeName` is written over the
 * column that said «العربية». The page's note for Arabic readers is left out.
 */
export function mapGuide(
  content: GuideContent,
  english: Copy,
  visit: Visit,
  nativeName: string = ARABIC_NAME,
): GuideContent {
  const say = (ar: string, en?: string, about?: string): string => {
    if (!hasArabic(ar)) return ar;
    if (ar.trim() === ARABIC_NAME) return nativeName;
    const copy = en && !hasArabic(en) ? en : undefined;
    const split = meaningAfterDash(ar);
    if (split) {
      const at = copy?.indexOf(" — ") ?? -1;
      const meaning = visit(split.meaning, at > 0 ? copy!.slice(at + 3) : undefined, split.said);
      return `${split.said} — ${meaning}`;
    }
    return visit(ar, copy, about && !hasArabic(about) ? about : undefined);
  };
  const same = english && english.sections.length === content.sections.length ? english : null;
  const sectionOf = (index: number): Section => {
    const section = content.sections[index];
    const other = same?.sections[index];
    const copy = sameShape(section, other) ? other : undefined;
    const heading = say(section.heading, copy?.heading);
    if (section.kind === "table") {
      const c = copy as typeof section | undefined;
      return {
        ...section,
        heading,
        columns: section.columns.map((column, i) => ({
          ...column,
          label: say(column.label, c?.columns[i].label),
        })),
        rows: section.rows.map((row, r) => {
          const about = row.find((cell) => cell && !hasArabic(cell));
          return row.map((cell, i) => say(cell, c?.rows[r][i], about));
        }),
      };
    }
    if (section.kind === "matrix") {
      const c = copy as typeof section | undefined;
      return {
        ...section,
        heading,
        columns: section.columns.map((label, i) => say(label, c?.columns[i])),
        rows: section.rows.map((row, r) => {
          const about = row.cells.find((cell) => cell && !hasArabic(cell));
          return {
            label: say(row.label, c?.rows[r].label),
            cells: row.cells.map((cell, i) => say(cell, c?.rows[r].cells[i], about)),
          };
        }),
      };
    }
    if (section.kind === "usage") {
      const c = copy as typeof section | undefined;
      return {
        ...section,
        heading,
        items: section.items.map((item, i) => ({
          label: say(item.label, c?.items[i].label, item.example),
          example: say(item.example, c?.items[i].example, item.label),
        })),
      };
    }
    const c = copy as typeof section | undefined;
    return {
      ...section,
      heading,
      items: section.items.map((item, i) => ({
        rule: say(item.rule, c?.items[i].rule),
        examples: item.examples.map((example, e) => say(example, c?.items[i].examples[e])),
      })),
    };
  };
  // The title and the opening first: they are what the learner reads first.
  const title = say(content.title, same?.title);
  const intro = say(content.intro, same?.intro);
  const sections = content.sections.map((_, index) => sectionOf(index));
  return {
    ...content,
    title,
    intro,
    sections,
    ...(content.slides
      ? {
          slides: content.slides.map((slide, i) => ({
            ...slide,
            title: say(slide.title, same?.slides?.[i]?.title),
          })),
        }
      : {}),
    callout: say(content.callout, same?.callout),
    arabic_note: "",
  };
}

export const guideUnits = (content: GuideContent, english: Copy): Unit[] =>
  collect((visit) => mapGuide(content, english, visit));

// ---- a words stop (yellow) ----------------------------------------------------------------------

/** Five words go together: each one's meaning and its example's. */
export const WORDS_PART = 10;

/** The stop with every meaning passed through `visit`, in the fields the page already reads. */
export function mapWords(
  words: readonly StopWord[],
  sentences: readonly StopSentence[],
  visit: Visit,
): { words: StopWord[]; sentences: StopSentence[] } {
  const say = (ar: string, en: string | undefined, about: string) =>
    hasArabic(ar) ? visit(ar, en?.trim() && !hasArabic(en) ? en.trim() : undefined, about) : ar;
  return {
    words: words.map((word) => ({
      ...word,
      meaning: say(
        word.meaning,
        word.meaning_en,
        word.article && !word.article.endsWith("'") ? `${word.article} ${word.word}` : word.word,
      ),
      example_ar: say(word.example_ar, word.example_en, word.example),
    })),
    sentences: sentences.map((sentence) => ({
      ...sentence,
      meaning: say(sentence.meaning, sentence.meaning_en, sentence.text),
    })),
  };
}

export const wordsUnits = (
  words: readonly StopWord[],
  sentences: readonly StopSentence[],
): Unit[] => collect((visit) => mapWords(words, sentences, visit));

// ---- a quiz's explanations, and a lesson's exercises --------------------------------------------

/** Five questions go together, as the learner meets them. */
export const QUESTIONS_PART = 5;

/** The French, Spanish and Armenian quizzes keep an explanation in Arabic, then English under it. */
export function twoLines(text: string): { ar: string; en?: string } {
  const lines = text.split("\n");
  if (lines.length !== 2 || !hasArabic(lines[0]) || hasArabic(lines[1]) || !lines[1].trim())
    return { ar: text };
  return { ar: lines[0], en: lines[1] };
}

type QuizQuestion = {
  stem?: unknown;
  explanation?: unknown;
  options?: unknown;
};

/** One list per question: a question with nothing in Arabic keeps its place with an empty list. */
export function quizUnits(questions: unknown): Unit[][] {
  if (!Array.isArray(questions)) return [];
  return questions.map((raw, number) => {
    const question = (raw ?? {}) as QuizQuestion;
    const stem = typeof question.stem === "string" ? question.stem : "";
    const options = (Array.isArray(question.options) ? question.options : []).map((option) =>
      String((option as { body?: unknown } | null)?.body ?? ""),
    );
    return collect((visit) => {
      const about = hasArabic(stem) ? undefined : stem.replace(/\s+/g, " ").trim() || undefined;
      if (hasArabic(stem)) visit(stem, undefined);
      for (const option of options) if (hasArabic(option)) visit(option, undefined, about, number);
      if (typeof question.explanation === "string") {
        const { ar, en } = twoLines(question.explanation);
        if (hasArabic(ar)) visit(ar, en, about);
      }
    });
  });
}

type ExerciseItem = Record<string, unknown>;

/** The Arabic texts of a lesson's written exercises, one list per exercise, in the lesson's order. */
export function exerciseUnits(content: unknown): Unit[][] {
  const sections = (content as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(sections)) return [];
  const string = (value: unknown) => (typeof value === "string" ? value : "");
  const english = (value: unknown) => {
    const text = string(value).trim();
    return text && !hasArabic(text) ? text : undefined;
  };
  const list = (value: unknown) => (Array.isArray(value) ? (value as ExerciseItem[]) : []);
  const later: Unit[][] = [];
  const main: Unit[][] = [];
  let number = 0;
  for (const section of sections as Record<string, unknown>[]) {
    const read = (item: ExerciseItem, head?: Unit[]) =>
      collect((visit) => {
        number += 1;
        for (const unit of head ?? []) visit(unit.ar, unit.en, unit.about);
        const prompt = string(item.prompt);
        const about = prompt && !hasArabic(prompt) ? prompt : undefined;
        const say = (ar: unknown, en: unknown, of?: string, choice?: number) => {
          const text = string(ar);
          if (hasArabic(text)) visit(text, english(en), of, choice);
        };
        say(item.instruction_ar, item.instruction_en);
        say(item.prompt, item.prompt_en);
        const copies = Array.isArray(item.options_en) ? item.options_en : [];
        (Array.isArray(item.options) ? item.options : []).forEach((option, i) =>
          say(option, copies[i], about, number),
        );
        say(item.clue_ar, item.clue_en);
        say(item.hint_ar, item.hint_en, about);
        say(item.explain_ar, item.explain_en, about);
      });
    const title = collect((visit) => {
      const ar = string(section.title_ar);
      if (hasArabic(ar)) visit(ar, english(section.title_en), string(section.title) || undefined);
    });
    const shown = [...list(section.guided), ...list(section.practice)];
    shown.forEach((item, i) => main.push(read(item, i === 0 ? title : undefined)));
    // Only a learner who gets some wrong meets these: they come last.
    for (const item of list(section.remediation)) later.push(read(item));
  }
  return [...main, ...later];
}

/** Questions grouped five by five, each group's texts in one list. */
export function questionParts(questions: Unit[][]): Unit[][] {
  return partsOf(questions, QUESTIONS_PART).map((group) => {
    const units = new Map<string, Unit>();
    for (const unit of group.flat()) if (!units.has(unit.id)) units.set(unit.id, unit);
    return [...units.values()];
  });
}

// ---- the path's titles --------------------------------------------------------------------------

export const TITLES_PART = 20;

/** "B1-U33-W1 · مراحل الحياة": the code before the dot is not part of the title. */
export function splitTitle(title: string): { code: string; name: string } {
  const match = /^([A-C]\d-\S+ · )([\s\S]+)$/.exec(title);
  return match ? { code: match[1], name: match[2] } : { code: "", name: title };
}

export function titleUnits(titles: readonly string[], english?: (title: string) => string): Unit[] {
  return collect((visit) => {
    for (const title of titles) {
      const { name } = splitTitle(title);
      if (!hasArabic(name)) continue;
      const copy = english ? splitTitle(english(title)).name : "";
      visit(name, copy && !hasArabic(copy) ? copy : undefined);
    }
  });
}
