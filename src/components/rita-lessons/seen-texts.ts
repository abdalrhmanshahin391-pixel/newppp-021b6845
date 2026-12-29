/**
 * The texts of a quiz or an exercise in the learner's language, one by one as they come on the
 * screen (useSeenTexts.ts). Pure: which texts to ask for, and what shows for each.
 */
import { hasArabic, taughtOf, unitId } from "../../lib/translate/units.ts";
import type { Feedback, LessonStep } from "../../lib/rita-lesson-engine.ts";

/** A text to ask for: as it is on the page, and the name its translation comes back under. */
export type Wanted = { ask: string; id: string };

/** What came back by name; "" for a text that shows in English or as written. */
export type Seen = Readonly<Record<string, string>>;

/** The text to ask for, or nothing: an Arabic reader's, or one the learner can read already. */
export function wanted(
  code: string,
  ar: string | null | undefined,
  en?: string | null,
  about?: string,
): Wanted[] {
  if (code === "ar" || !ar || !hasArabic(ar)) return [];
  if (code === "en" && en?.trim()) return [];
  return [{ ask: ar, id: unitId(ar, about) }];
}

/** A meaning the lesson already put in English for this learner (rita-lesson-content.ts). */
function wantedMeaning(code: string, text: string): Wanted[] {
  if (code === "ar" || (code === "en" && !hasArabic(text))) return [];
  return [{ ask: text, id: text }];
}

/** What came back. With `hold`, a text already on the screen in English stays as it is. */
export function arrived(
  seen: Seen,
  asked: readonly Wanted[],
  texts: Readonly<Record<string, string>>,
  hold: boolean,
): Seen {
  const next: Record<string, string> = { ...seen };
  for (const { id } of asked)
    if (next[id] === undefined || (!next[id] && !hold)) next[id] = texts[id] ?? "";
  return next;
}

/** Waited long enough: what is not here shows in English. */
export const waitedFor = (seen: Seen, asked: readonly Wanted[]): Seen =>
  arrived(seen, asked, {}, true);

export const stillWaiting = (seen: Seen, list: readonly Wanted[]): boolean =>
  list.some(({ id }) => seen[id] === undefined);

/** What shows: the translation, else the English, else as written. */
export function textShown(
  seen: Seen,
  code: string,
  ar: string | null | undefined,
  en?: string | null,
  about?: string,
): string {
  const arabic = ar ?? "";
  if (code === "ar") return arabic;
  return seen[unitId(arabic, about)] || en?.trim() || arabic;
}

/**
 * The answers of a question as they show, by their place. They are all translated or none is, and
 * two never read the same: otherwise they show as they are written. What is sent stays the original.
 */
export function optionsShown(
  seen: Seen,
  options: readonly string[],
  asked: readonly Wanted[],
): string[] {
  const names = new Set(asked.map(({ id }) => id));
  const shown = options.map((option) => (names.has(option) ? seen[option] : option));
  const different = new Set(shown.map((text) => text?.trim().toLowerCase())).size;
  return shown.every(Boolean) && different === options.length ? (shown as string[]) : [...options];
}

/** The answers of a quiz question that are written in Arabic. */
export const wantedOptions = (code: string, options: readonly string[]): Wanted[] =>
  options.flatMap((option) => wanted(code, option));

/** The answers of an exercise: a word's meanings, or words of the language itself. */
export function exerciseOptions(code: string, item: LessonStep["item"]): Wanted[] {
  if (!item) return [];
  return item.template === "meaning_choice"
    ? item.options.flatMap((option) => wantedMeaning(code, option))
    : wantedOptions(code, item.options);
}

export const sectionTitle = (code: string, section: LessonStep["section"] | undefined): Wanted[] =>
  section
    ? wanted(
        code,
        section.title_ar,
        section.title_en || section.title,
        taughtOf(section.title_ar, section.title),
      )
    : [];

/** Everything in the learner's language on the screen of one question. */
export function questionTexts(code: string, { item, section }: LessonStep): Wanted[] {
  if (!item) return [];
  return [
    ...sectionTitle(code, section),
    ...wanted(code, item.instruction_ar, item.instruction_en),
    ...(item.template === "choice_fill" ? wanted(code, item.prompt) : []),
    ...wanted(code, item.clue_ar, item.clue_en),
    ...exerciseOptions(code, item),
  ];
}

/** The line under an answer: why it is right, or a hint for the next try. */
export function feedbackText(feedback: Feedback): { ar: string; en: string } {
  switch (feedback.status) {
    case "correct":
    case "revealed":
      return { ar: feedback.explain_ar, en: feedback.explain_en };
    case "wrong":
    case "hint":
      return { ar: feedback.hint_ar, en: feedback.hint_en };
    default:
      return { ar: "", en: "" };
  }
}

export function feedbackTexts(code: string, feedback: Feedback | null | undefined): Wanted[] {
  if (!feedback) return [];
  const { ar, en } = feedbackText(feedback);
  return wanted(code, ar, en);
}

/** A row's right side when it is a meaning: in Arabic, or the English put in its place. */
type Row = { right: string; right_en?: string };

/** What a talk lesson says beside its questions: the part being explained, and its summary. */
export function explainTexts(
  code: string,
  { explain, section, summary }: Pick<LessonStep, "explain" | "section" | "summary">,
): Wanted[] {
  if (summary) return wanted(code, summary.summary_ar, summary.summary_en);
  if (!explain || !section) return [];
  return [
    ...sectionTitle(code, section),
    ...wanted(code, explain.rule_ar, explain.rule_en),
    ...explain.table.flatMap((row: Row) =>
      row.right_en?.trim() === row.right
        ? wantedMeaning(code, row.right)
        : wanted(code, row.right, row.right_en),
    ),
    ...explain.examples.flatMap((example) => wanted(code, example.note_ar, example.note_en)),
  ];
}
