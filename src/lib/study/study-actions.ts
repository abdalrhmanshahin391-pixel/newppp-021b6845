// What the floating circle's menu offers for a selection. Pure, tested with node.
// The kind of selection decides the list: a menu never shows an action that does not fit it.
import type { GuideSegment, SegmentRole } from "../guides/guide-blocks.ts";
import { japaneseText, japaneseWords } from "../japanese.ts";
import { currentUiLanguage, type UiLanguage } from "../ui-language.ts";
import {
  MAX_SELECTION_CHARS,
  MAX_TABLE_CHARS,
  MAX_TABLE_PIECES,
  type QuotaGroup,
} from "./study-limits.ts";

export const SELECTION_KINDS = [
  "word",
  "phrase",
  "sentence",
  "rule",
  "table_cells",
  "multi_block",
  "arabic_only",
  "too_long",
  "non_text",
] as const;
export type SelectionKind = (typeof SELECTION_KINDS)[number];

/** Actions Uzywa answers (the voice worker knows the same names; a test keeps them equal). */
export const RITA_ACTIONS = [
  "explain",
  "simplify",
  "explain_back",
  "compare_arabic",
  "word_by_word",
  "why_form",
  "common_mistake",
  "summarize_section",
  // A part of Uzywa's own answer, explained as to a complete beginner (selected on the left).
  "explain_reply",
  // The lesson wheel's two quick helpers for a learner studying alone (Dec 2026): "explain it to
  // me" in four lines, and every word of the selection with its meaning.
  "gist",
  "each_word",
] as const;
export type RitaAction = (typeof RITA_ACTIONS)[number];

/** Made on the page from the selection, without Uzywa's call: flashcards and four-option questions. */
export const PRACTICE_ACTIONS = ["make_cards", "make_mcq"] as const;
export type PracticeAction = (typeof PRACTICE_ACTIONS)[number];

export type StudyAction = RitaAction | PracticeAction | "meaning" | "report";

export type ActionInfo = {
  label: string;
  /** The same name in English, for a site shown in English. */
  labelEn: string;
  /** Shown first in the menu; the others sit under "More". */
  primary: boolean;
  group: QuotaGroup | null;
  /** Needs Uzywa's call (the learner talks back). */
  voiceOnly?: boolean;
};

export const ACTION_INFO: Record<StudyAction, ActionInfo> = {
  explain: { label: "اشرحلي", labelEn: "Explain", primary: true, group: "explain" },
  simplify: { label: "بسّط بمثال", labelEn: "Simple example", primary: true, group: "explain" },
  meaning: { label: "معنى ونطق", labelEn: "Meaning & sound", primary: false, group: null },
  explain_back: {
    label: "أنا بشرح وإنتِ صححي",
    labelEn: "I explain, you correct me",
    primary: false,
    group: "explain",
    voiceOnly: true,
  },
  compare_arabic: {
    label: "قارنها بالعربي",
    labelEn: "Compare with English",
    primary: false,
    group: "explain",
  },
  word_by_word: {
    label: "فكّك الجملة",
    labelEn: "Break it down",
    primary: false,
    group: "explain",
  },
  why_form: { label: "ليش هيك؟", labelEn: "Why this form?", primary: false, group: "explain" },
  common_mistake: {
    label: "انتبه للغلطة",
    labelEn: "Common mistake",
    primary: false,
    group: "explain",
  },
  summarize_section: {
    label: "لخّصلي القسم",
    labelEn: "Sum up the section",
    primary: false,
    group: "explain",
  },
  explain_reply: {
    label: "اشرحلي ببساطة",
    labelEn: "Explain simply",
    primary: true,
    group: "explain",
  },
  gist: { label: "فهّمني", labelEn: "Explain it", primary: true, group: "explain" },
  each_word: { label: "كلمة كلمة", labelEn: "Word by word", primary: true, group: "explain" },
  make_cards: { label: "بطاقات", labelEn: "Flashcards", primary: true, group: "cards" },
  make_mcq: { label: "أسئلة اختيار", labelEn: "Multiple choice", primary: true, group: "practice" },
  report: {
    label: "في غلط بالدرس؟",
    labelEn: "Mistake in the lesson?",
    primary: false,
    group: "report",
  },
};

/** An action's name in the site's language (in the chat: "[Explain] «…»"). */
export function actionLabel(action: StudyAction, ui: UiLanguage = currentUiLanguage()): string {
  const info = ACTION_INFO[action];
  return ui === "ar" ? info.label : info.labelEn;
}

const ALL_TEXT: SelectionKind[] = [
  "word",
  "phrase",
  "sentence",
  "rule",
  "table_cells",
  "multi_block",
  "arabic_only",
];

const AVAILABLE: Record<StudyAction, SelectionKind[]> = {
  explain: ALL_TEXT,
  simplify: ALL_TEXT,
  explain_back: ["sentence", "rule", "table_cells", "multi_block", "phrase"],
  meaning: ["word", "phrase", "table_cells"],
  compare_arabic: ["phrase", "sentence", "rule", "table_cells", "arabic_only"],
  word_by_word: ["phrase", "sentence"],
  why_form: ["word", "phrase"],
  common_mistake: ["phrase", "sentence", "rule", "table_cells", "arabic_only"],
  // The lesson wheel offers it for any selection (see StudyPage): it summarizes the section.
  summarize_section: [],
  gist: ALL_TEXT,
  // A lone word is "meaning"'s job; a rule or an Arabic explanation has no words to translate.
  each_word: ["phrase", "sentence", "table_cells", "multi_block"],
  // Only for a selection in Uzywa's answers, never for the guide (see reply-selection.ts).
  explain_reply: [],
  // A rule or an Arabic explanation is not a card (agreed with the owner): its examples are,
  // selected on their own. Practice questions still test a rule.
  make_cards: ["word", "phrase", "sentence", "table_cells", "multi_block"],
  make_mcq: ALL_TEXT,
  report: [...ALL_TEXT, "too_long"],
};

export function availableActions(kind: SelectionKind): StudyAction[] {
  return (Object.keys(AVAILABLE) as StudyAction[]).filter((action) =>
    AVAILABLE[action].includes(kind),
  );
}

const CELL_ROLES: SegmentRole[] = ["cell", "label", "rowlabel"];
const TEACHING_ROLES: SegmentRole[] = ["rule", "callout", "intro", "heading"];
const LETTER = /\p{L}/u;
/** Letters of the languages learned here: Latin, Armenian, Japanese and Korean. */
const LATIN = /[A-Za-zÀ-ÿԱ-և\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e]/;

function words(text: string): string[] {
  return japaneseText(text)
    ? japaneseWords(text).map(({ word }) => word)
    : text.split(/\s+/).filter((word) => LETTER.test(word));
}

/** Cells of one table (its head row too, and its heading at most), more than one: a table. */
export function isTableSelection(segments: Pick<GuideSegment, "role">[]): boolean {
  const cells = segments.filter((segment) => CELL_ROLES.includes(segment.role)).length;
  return (
    cells > 1 &&
    segments.every((segment) => CELL_ROLES.includes(segment.role) || segment.role === "heading")
  );
}

/**
 * What kind of piece the learner selected (see the plan, section 7.2). With `wholeTables` (the
 * lesson page and its server), a whole table of any number of rows is table cells, not too big.
 */
export function classifySelection(
  input: {
    exact: string;
    segments: Pick<GuideSegment, "seg" | "block" | "role" | "lang" | "text">[];
  },
  options: { wholeTables?: boolean } = {},
): SelectionKind {
  const exact = input.exact.trim();
  if (!exact || !LETTER.test(exact) || !input.segments.length) return "non_text";
  if (
    options.wholeTables &&
    isTableSelection(input.segments) &&
    exact.length <= MAX_TABLE_CHARS &&
    input.segments.length <= MAX_TABLE_PIECES
  )
    return input.segments.every((segment) => segment.lang === "ar") || !LATIN.test(exact)
      ? "arabic_only"
      : "table_cells";
  const blocks = new Set(input.segments.map((segment) => segment.block));
  if (exact.length > MAX_SELECTION_CHARS || blocks.size > 3) return "too_long";
  if (input.segments.every((segment) => segment.lang === "ar") || !LATIN.test(exact))
    return "arabic_only";
  const cellsOnly = input.segments.every((segment) => CELL_ROLES.includes(segment.role));
  if (input.segments.length > 1 && cellsOnly) return "table_cells";
  if (blocks.size > 1) return "multi_block";
  const count = words(exact).length;
  if (count <= 1) return "word";
  const only = input.segments[0];
  const whole = only && exact.length >= only.text.length * 0.8;
  if (count <= 6) return whole && only.role === "example" ? "sentence" : "phrase";
  if (input.segments.some((segment) => TEACHING_ROLES.includes(segment.role))) return "rule";
  return "sentence";
}
