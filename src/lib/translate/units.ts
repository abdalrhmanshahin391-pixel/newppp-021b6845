/**
 * What of a lesson, a words stop, a quiz or a page has to be translated, and how the translation is
 * put back in its place. The same walk collects the texts and fills them in, so a text can never
 * land somewhere else. Only texts written in Arabic (the language the lessons are explained in) are
 * collected: words and sentences of the language being taught are never sent to be translated.
 *
 * A document comes as two groups: `first` is what the learner meets on opening (the page's first
 * slide, the first five words, the first five questions) and `rest` is asked for once they are on
 * the third. Pure: no React, no database, no model.
 */
import type { GuideContent, Section } from "../guides/guide-content.ts";
import type { StopSentence, StopWord } from "../path-words.ts";
import { HANGUL } from "../korean.ts";

/** One text to translate. */
export type Unit = {
  /** The text itself in Arabic, and the taught text it belongs to: what makes two units the same. */
  id: string;
  ar: string;
  /** The reviewed English copy of the same text, when the lesson has one (better to translate from). */
  en?: string;
  /** The text of the taught language whose meaning this is. */
  about?: string;
  /** Set on the answer choices of one question: two of them must never read the same. */
  choice?: number;
};

/** Gives the text to show for an Arabic one. Collecting returns it as it is. */
export type Visit = (ar: string, en: string | undefined, about?: string, choice?: number) => string;

const ARABIC = /[\u0600-\u06ff]/;
export const hasArabic = (text: string | null | undefined): boolean => ARABIC.test(text ?? "");

/** The taught text beside an Arabic one that is its meaning; a note names taught words of its own. */
export const taughtOf = (arabic: unknown, taught: unknown): string | undefined =>
  typeof arabic === "string" &&
  typeof taught === "string" &&
  !/(?!\p{Script=Arabic})\p{L}/u.test(arabic) &&
  !hasArabic(taught)
    ? taught || undefined
    : undefined;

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

/** What opens a document, and everything after it. A text of both belongs to the first. */
export type Doc = { first: Unit[]; rest: Unit[] };

/** How many words or questions open a stop; the rest is asked for at the third. */
export const FIRST_ITEMS = 5;
export const ASK_REST_AT = 3;

function docOf(first: readonly Unit[], rest: readonly Unit[]): Doc {
  const seen = new Set<string>();
  const once = (units: readonly Unit[]) =>
    units.filter((unit) => !seen.has(unit.id) && Boolean(seen.add(unit.id)));
  return { first: once(first), rest: once(rest) };
}

/** The dictionary form a Korean verb's meaning ends with: «يأكل (먹다)». */
const FORM = new RegExp(`\\s*\\([^()\\u0600-\\u06ff]*[${HANGUL}][^()\\u0600-\\u06ff]*\\)$`);

/** A meaning passed through `visit`; the dictionary form after it is the lesson's, and stays. */
function sayMeaning(visit: Visit, ar: string, en: string | undefined, about?: string): string {
  const form = about ? FORM.exec(ar)?.[0] : undefined;
  if (!form) return visit(ar, en, about);
  return `${visit(ar.slice(0, -form.length), en?.replace(FORM, ""), about)}${form}`;
}

// ---- a study page (a green lesson) -------------------------------------------------------------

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
  onSlide: (slide: number) => void = () => {},
): GuideContent {
  const slides = content.slides ?? [];
  /** The slide a section is on (0 for a guide of one page). */
  const slideOf = (index: number): number => {
    let end = 0;
    for (let slide = 0; slide < slides.length; slide += 1) {
      end += slides[slide].count;
      if (index < end) return slide;
    }
    return Math.max(0, slides.length - 1);
  };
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
    return sayMeaning(visit, ar, copy, about && !hasArabic(about) ? about : undefined);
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
          // A situation and what is said in it: not always the same words.
          label: say(item.label, c?.items[i].label),
          example: say(item.example, c?.items[i].example),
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
  onSlide(0);
  const title = say(content.title, same?.title);
  const intro = say(content.intro, same?.intro);
  const titles = slides.map((slide, i) => {
    onSlide(i);
    return { ...slide, title: say(slide.title, same?.slides?.[i]?.title) };
  });
  const sections = content.sections.map((_, index) => {
    onSlide(slideOf(index));
    return sectionOf(index);
  });
  onSlide(Math.max(0, slides.length - 1));
  return {
    ...content,
    title,
    intro,
    sections,
    ...(content.slides ? { slides: titles } : {}),
    callout: say(content.callout, same?.callout),
    arabic_note: "",
  };
}

/** The first slide opens the page; the other slides are the rest. */
export function guideDoc(content: GuideContent, english: Copy): Doc {
  let slide = 0;
  const first: Unit[] = [];
  const rest: Unit[] = [];
  collect((visit) =>
    mapGuide(
      content,
      english,
      (ar, en, about) => {
        const unit = collect((one) => one(ar, en, about));
        (slide === 0 ? first : rest).push(...unit);
        return visit(ar, en, about);
      },
      undefined,
      (at) => (slide = at),
    ),
  );
  return docOf(first, rest);
}

// ---- a words stop (yellow) ----------------------------------------------------------------------

/** The stop with every meaning passed through `visit`, in the fields the page already reads. */
export function mapWords(
  words: readonly StopWord[],
  sentences: readonly StopSentence[],
  visit: Visit,
): { words: StopWord[]; sentences: StopSentence[] } {
  const say = (ar: string, en: string | undefined, about: string) =>
    hasArabic(ar)
      ? sayMeaning(visit, ar, en?.trim() && !hasArabic(en) ? en.trim() : undefined, about)
      : ar;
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

/** The first five words with their examples; then the other words and the stop's sentences. */
export function wordsDoc(words: readonly StopWord[], sentences: readonly StopSentence[]): Doc {
  const units = (w: readonly StopWord[], s: readonly StopSentence[]) =>
    collect((visit) => mapWords(w, s, visit));
  return docOf(units(words.slice(0, FIRST_ITEMS), []), units(words.slice(FIRST_ITEMS), sentences));
}

// ---- a film stop's clips --------------------------------------------------------------------------

type ClipTexts = { en: string; ar: string; target: string; target_ar: string; context_ar: string };

/** The clips with their Arabic lines passed through `visit`; the lines of the film stay. */
export function mapClips<T extends ClipTexts>(clips: readonly T[], visit: Visit): T[] {
  const say = (ar: string, of?: string) => (hasArabic(ar) ? visit(ar, of || undefined, of) : ar);
  return clips.map((clip) => ({
    ...clip,
    ar: say(clip.ar, clip.en),
    target_ar: say(clip.target_ar, clip.target),
    context_ar: say(clip.context_ar),
  }));
}

export function clipsDoc(clips: readonly ClipTexts[]): Doc {
  const units = (some: readonly ClipTexts[]) => collect((visit) => mapClips(some, visit));
  return docOf(units(clips.slice(0, FIRST_ITEMS)), units(clips.slice(FIRST_ITEMS)));
}

// ---- a quiz's explanations, and a lesson's exercises --------------------------------------------

/** The French, Spanish, Armenian, Japanese and Korean quizzes keep an explanation in Arabic, then English under it. */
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
      if (hasArabic(stem)) visit(stem, undefined);
      for (const option of options)
        if (hasArabic(option)) visit(option, undefined, undefined, number);
      if (typeof question.explanation === "string") {
        const { ar, en } = twoLines(question.explanation);
        if (hasArabic(ar)) visit(ar, en);
      }
    });
  });
}

type ExerciseItem = Record<string, unknown>;

/** The Arabic texts of a lesson's written exercises, one list per exercise, in the lesson's order. */
export function exerciseUnits(content: unknown): Unit[][] {
  const lesson = (content ?? {}) as Record<string, unknown>;
  const { sections } = lesson;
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
        for (const { ar, en, about } of head ?? []) visit(ar, en, about);
        const say = (ar: unknown, en: unknown, choice?: number) => {
          const text = string(ar);
          if (hasArabic(text)) visit(text, english(en), undefined, choice);
        };
        say(item.instruction_ar, item.instruction_en);
        say(item.prompt, item.prompt_en);
        const copies = Array.isArray(item.options_en) ? item.options_en : [];
        (Array.isArray(item.options) ? item.options : []).forEach((option, i) =>
          say(option, copies[i], number),
        );
        say(item.clue_ar, item.clue_en);
        say(item.hint_ar, item.hint_en);
        say(item.explain_ar, item.explain_en);
      });
    const title = collect((visit) => {
      const say = (ar: unknown, en: unknown, about?: string) => {
        if (hasArabic(string(ar))) visit(string(ar), english(en), about);
      };
      if (section === sections[0]) say(lesson.intro_ar, lesson.intro_en);
      say(section.title_ar, section.title_en, taughtOf(section.title_ar, section.title));
      // The rule shown before the questions, its small table and its examples.
      const explain = (section.explain ?? {}) as Record<string, unknown>;
      say(explain.rule_ar, explain.rule_en);
      for (const row of list(explain.table)) {
        say(row.right, row.right_en, taughtOf(row.right, row.left));
      }
      for (const example of list(explain.examples))
        say(example.note_ar, example.note_en, taughtOf(example.note_ar, example.text));
      if (section === sections.at(-1)) {
        const wrap = (lesson.wrap ?? {}) as Record<string, unknown>;
        say(wrap.summary_ar, wrap.summary_en);
      }
    });
    const shown = [...list(section.guided), ...list(section.practice)];
    shown.forEach((item, i) => main.push(read(item, i === 0 ? title : undefined)));
    // Only a learner who gets some wrong meets these: they come last.
    for (const item of list(section.remediation)) later.push(read(item));
  }
  return [...main, ...later];
}

/** The first five questions' texts, then the others'. */
export const questionsDoc = (questions: readonly Unit[][]): Doc =>
  docOf(questions.slice(0, FIRST_ITEMS).flat(), questions.slice(FIRST_ITEMS).flat());

// ---- the path's titles --------------------------------------------------------------------------

/** The most titles one request may ask for. */
export const MAX_TITLES = 60;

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
