// What the round menu offers. The actions come from `study-actions.ts` (they depend on what is
// selected); RING_ACTIONS says which of them the ring shows.

import {
  AlertTriangle,
  BookOpenText,
  Lightbulb,
  Layers,
  ListChecks,
  ListOrdered,
  Languages,
  ListTree,
  MessageCircleQuestion,
  Mic,
  Undo2,
  RotateCcw,
  Sparkles,
  Volume2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ACTION_INFO, type SelectionKind, type StudyAction } from "@/lib/study/study-actions";
import { explanationChoices, type ExplanationLanguage } from "@/lib/explanation-language";
import { MAX_PHRASE_CHARS } from "@/lib/rita-phrase";
import {
  cleanLearnerLanguage,
  readLearnerLanguage,
  readSpokenLanguage,
  type LearnerLanguage,
} from "@/lib/learner-language";
import { baseCode, spokenLanguage } from "@/lib/translate/languages";

/**
 * The learner's own language right now (Settings, «لغتك»): an English speaker sees the wheel in
 * English. Read when an item is built, so a change applies at the next open; outside a browser
 * (the node tests) it is Arabic.
 */
export function wheelLearner(): LearnerLanguage {
  try {
    return readLearnerLanguage(typeof localStorage === "undefined" ? null : localStorage);
  } catch {
    return "ar";
  }
}

export type RadialItem = {
  id: string;
  label: string;
  Icon: LucideIcon;
  /** A trial option with nothing behind it yet. */
  placeholder?: boolean;
  /** Short text drawn in the disc instead of the icon (a language: "ع", "EN"). */
  glyph?: string;
  /** "reply": an option about Uzywa's own answer, drawn in dark red like that selection. */
  tone?: "reply";
  /** One of a set of choices: true for the chosen one, false for the others. */
  checked?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  /** Its own colour on the wheel, as "r g b" (the rim light, the icon, the glow when chosen). */
  color?: string;
  /**
   * A tool that is not about understanding the lesson (practice, a summary): shown as a small
   * button under the wheel instead of a slice, so the wheel itself keeps only the few tools that
   * explain.
   */
  more?: boolean;
};

const ICONS: Record<StudyAction, LucideIcon> = {
  explain: MessageCircleQuestion,
  simplify: Sparkles,
  meaning: Volume2,
  explain_back: RotateCcw,
  compare_arabic: Languages,
  word_by_word: ListTree,
  why_form: Lightbulb,
  common_mistake: AlertTriangle,
  summarize_section: BookOpenText,
  explain_reply: Lightbulb,
  make_cards: Layers,
  make_mcq: ListChecks,
  report: AlertTriangle,
  gist: Zap,
  each_word: ListOrdered,
};

/** Short names for the ring (the full wording is still used for Uzywa's requests). */
const SHORT: Partial<Record<StudyAction, string>> = {
  explain: "اشرحلي",
  simplify: "بسّط بمثال",
  meaning: "معنى ونطق",
  explain_back: "أنا بشرح",
  compare_arabic: "بالعربي",
  word_by_word: "فكّك الجملة",
  why_form: "ليش هيك؟",
  common_mistake: "انتبه للغلطة",
  make_cards: "فلاش كاردز",
  make_mcq: "تمارين",
  summarize_section: "لخّص القسم",
  gist: "فهّمني",
  each_word: "كلمة كلمة",
};

/** The same short names for a learner who learns through English. */
const SHORT_EN: Partial<Record<StudyAction, string>> = {
  explain: "Explain",
  explain_reply: "Explain simply",
  simplify: "Simple example",
  meaning: "Meaning & sound",
  explain_back: "I'll explain",
  compare_arabic: "In English",
  word_by_word: "Break it down",
  why_form: "Why this form?",
  common_mistake: "Common mistake",
  make_cards: "Flashcards",
  make_mcq: "Practice",
  summarize_section: "Sum up section",
  gist: "Explain it",
  each_word: "Word by word",
  report: "Report",
};

/**
 * The study wheel of the books and the free conversation: eight slices, each always in the same
 * place (clockwise from the top) and the same colour, so the hand learns where each one is.
 */
export const RING_ACTIONS: StudyAction[] = [
  "explain",
  "meaning",
  "make_cards",
  "make_mcq",
  "compare_arabic",
  "why_form",
  "word_by_word",
  "common_mistake",
];

/**
 * The lessons' wheel (Dec 17 2026, for a weak learner studying alone): only the four tools that
 * help understand, big, with «فهّمني» at the top: explain it to me, the whiteboard, every word
 * with its meaning, and one word's meaning and sound. The rest (flashcards, practice, the
 * section's summary) are clear from their names and are for after understanding, so they sit as
 * small buttons under the wheel (LESSON_MORE_ACTIONS).
 */
export const LESSON_RING_ACTIONS: StudyAction[] = ["gist", "explain", "each_word", "meaning"];

/** The lessons' smaller tools, as buttons under the wheel. */
export const LESSON_MORE_ACTIONS: StudyAction[] = ["make_cards", "make_mcq", "summarize_section"];

/** Each slice's colour ("r g b"), bright enough on the wheel's dark navy. */
export const WHEEL_COLORS: Partial<Record<StudyAction, string>> = {
  explain: "110 168 255",
  explain_reply: "255 122 140",
  meaning: "62 224 200",
  make_cards: "255 201 92",
  make_mcq: "183 155 255",
  compare_arabic: "126 224 143",
  why_form: "255 143 200",
  word_by_word: "95 214 255",
  common_mistake: "255 138 122",
  gist: "126 224 143",
  each_word: "255 201 92",
  summarize_section: "255 138 122",
};

/** Why a slice is dimmed (what to select instead), the same words in the lessons and books. */
export const WHEEL_REASONS: Partial<Record<StudyAction, string>> = {
  meaning: "حدّد كلمة أو عبارة قصيرة بالإنجليزي أو الألماني",
  word_by_word: "حدّد جملة أو عبارة عشان نوضح تركيبها",
  why_form: "حدّد كلمة أو صيغة قصيرة داخل الجملة",
  compare_arabic: "حدّد عبارة أو جملة عشان نقارنها بالعربي",
  common_mistake: "حدّد قاعدة أو جملة عشان نعرض غلطة مرتبطة فيها",
  make_cards: "حدّد جزء عشان نجهّز البطاقات",
  make_mcq: "حدّد جزء عشان نجهّز التمارين",
  gist: "حدّد كلمة أو جملة أو قاعدة من الدرس",
  each_word: "حدّد جملة أو عبارة بالألماني عشان نترجم كل كلمة فيها",
  summarize_section: "حدّد أي جزء من القسم عشان نلخّصه",
};

/** The same reasons for a learner who learns through English. */
export const WHEEL_REASONS_EN: Partial<Record<StudyAction, string>> = {
  meaning: "Select a word or a short phrase in German",
  word_by_word: "Select a sentence or phrase to see how it is built",
  why_form: "Select a word or a short form inside the sentence",
  compare_arabic: "Select a phrase or sentence to compare it with English",
  common_mistake: "Select a rule or sentence to see a mistake people make with it",
  make_cards: "Select a part to make the cards",
  make_mcq: "Select a part to make the practice",
  gist: "Select a word, sentence or rule from the lesson",
  each_word: "Select a German sentence or phrase to translate each word",
  summarize_section: "Select any part of the section to sum it up",
};

/** Why a slice is dimmed, in the learner's own language. */
export function wheelReason(
  action: StudyAction,
  learner: LearnerLanguage = wheelLearner(),
): string {
  return learner === "en"
    ? (WHEEL_REASONS_EN[action] ?? "Select a word or sentence")
    : (WHEEL_REASONS[action] ?? "حدّد كلمة أو جملة");
}

export function actionItem(
  action: StudyAction,
  learner: LearnerLanguage = wheelLearner(),
): RadialItem {
  const short = learner === "en" ? (SHORT_EN[action] ?? SHORT[action]) : SHORT[action];
  return {
    id: action,
    label: short ?? ACTION_INFO[action].label,
    Icon: ICONS[action],
    color: WHEEL_COLORS[action],
  };
}

export const KIND_LABEL: Record<SelectionKind, string> = {
  word: "كلمة",
  phrase: "عبارة",
  sentence: "جملة",
  rule: "قاعدة",
  table_cells: "خلايا من جدول",
  multi_block: "أكثر من جزء",
  arabic_only: "شرح عربي",
  too_long: "تحديد كبير",
  non_text: "",
};

export const KIND_LABEL_EN: Record<SelectionKind, string> = {
  word: "word",
  phrase: "phrase",
  sentence: "sentence",
  rule: "rule",
  table_cells: "table cells",
  multi_block: "several parts",
  arabic_only: "explanation",
  too_long: "large selection",
  non_text: "",
};

/** What was selected, in the learner's own language. */
export function kindLabel(kind: SelectionKind, learner: LearnerLanguage = wheelLearner()): string {
  return learner === "en" ? KIND_LABEL_EN[kind] : KIND_LABEL[kind];
}

/** Why the flashcards slice is dimmed for a rule or an explanation: say what to do instead. */
export const RULE_NO_CARDS = "القواعد ما بتنعمل بطاقات. جرّب «تمارين»، أو حدّد جملة مثال لحالها";
export const RULE_NO_CARDS_EN =
  "Rules can't become flashcards. Try Practice, or select one example sentence on its own";

export function ruleNoCards(learner: LearnerLanguage = wheelLearner()): string {
  return learner === "en" ? RULE_NO_CARDS_EN : RULE_NO_CARDS;
}

/**
 * The lessons' wheel: its slices, then the smaller tools under it (marked `more`). A tool that
 * does not suit the selection stays, dimmed, with the reason.
 */
export function ringItems(options: {
  actions: StudyAction[];
  kind?: SelectionKind;
  learner?: LearnerLanguage;
}): RadialItem[] {
  const learner = options.learner ?? wheelLearner();
  const ruleLike = options.kind === "rule" || options.kind === "arabic_only";
  return [...LESSON_RING_ACTIONS, ...LESSON_MORE_ACTIONS].map((action) => ({
    ...actionItem(action, learner),
    disabled: !options.actions.includes(action),
    disabledReason:
      action === "make_cards" && ruleLike ? ruleNoCards(learner) : wheelReason(action, learner),
    ...(LESSON_MORE_ACTIONS.includes(action) ? { more: true } : {}),
  }));
}

/** What may be done with a selection in Uzywa's own answers (the lesson page's left column). */
export function replyActions(exact: string): StudyAction[] {
  const latin = /[A-Za-zÀ-ÿ]/.test(exact);
  const actions: StudyAction[] = ["make_mcq", "gist"];
  if (latin) actions.push("make_cards", "each_word");
  if (latin && exact.trim().length <= MAX_PHRASE_CHARS) actions.push("meaning");
  return actions;
}

/**
 * The wheel for a selection in Uzywa's own answers (the left column): the same places, with
 * "explain it simply" in the explain slice (in her dark red). Dec 2026: the other slices work on
 * her answers too (a word-by-word table becomes flashcards or questions); only the section's
 * summary stays with the guide, and a slice that needs German words dims without them.
 */
export function replyRingItems(
  exact = "",
  learner: LearnerLanguage = wheelLearner(),
): RadialItem[] {
  const actions = replyActions(exact);
  return [...LESSON_RING_ACTIONS, ...LESSON_MORE_ACTIONS].map((action) =>
    action === "explain"
      ? { ...actionItem("explain_reply", learner), tone: "reply" as const }
      : {
          ...actionItem(action, learner),
          disabled: !actions.includes(action),
          disabledReason:
            action === "summarize_section"
              ? learner === "en"
                ? "To sum up the section, select any part of the lesson itself"
                : "لتلخيص القسم حدّد أي جزء من الدرس نفسه"
              : wheelReason(action, learner),
          ...(LESSON_MORE_ACTIONS.includes(action) ? { more: true } : {}),
        },
  );
}

export const LANGUAGE_NAMES: Record<string, string> = {
  ar: "العربي",
  en: "English",
  automatic: "حسب كلامي",
};

export const LANGUAGE_NAMES_EN: Record<string, string> = {
  ar: "Arabic",
  en: "English",
  automatic: "As I speak",
};

/** The learner's own language itself ("hi"): a page that only knows "en" is asked of the device. */
function ownCode(learner: string): string {
  if (learner !== "en") return learner;
  try {
    const code = readSpokenLanguage(typeof localStorage === "undefined" ? null : localStorage);
    return code === "ar" ? learner : code;
  } catch {
    return learner;
  }
}

/** An explanation language's name: in the words of the page, or the language's own name. */
export function languageName(value: ExplanationLanguage, learner: string = wheelLearner()): string {
  const names = cleanLearnerLanguage(learner) === "en" ? LANGUAGE_NAMES_EN : LANGUAGE_NAMES;
  return names[value] ?? spokenLanguage(value)?.native ?? value;
}

/** The wheel's hint while choosing: «يوزيوا بتشرح بـ: …» / "Uzywa explains in: …". */
export function explainsInLine(
  value: ExplanationLanguage,
  learner: string = wheelLearner(),
): string {
  return cleanLearnerLanguage(learner) === "en"
    ? `Uzywa explains in: ${languageName(value, learner)}`
    : `يوزيوا بتشرح بـ: ${languageName(value, learner)}`;
}

/**
 * The ring while choosing the language: the choices (the current one ticked) and back: the
 * learner's own language, English, and as they speak. Only an Arabic speaker is offered Arabic.
 */
export function languageItems(
  current: ExplanationLanguage,
  learner: string = wheelLearner(),
): RadialItem[] {
  const [automatic, ...languages] = explanationChoices(ownCode(learner), current);
  const order = [...languages, automatic];
  return [
    ...order.map((value) => ({
      id: `lang:${value}`,
      label: languageName(value, learner),
      Icon: value === "automatic" ? Mic : Languages,
      glyph:
        value === "ar" ? "ع" : value === "automatic" ? undefined : baseCode(value).toUpperCase(),
      checked: value === current,
      color: "110 168 255",
    })),
    {
      id: "lang:back",
      label: cleanLearnerLanguage(learner) === "en" ? "Back" : "رجوع",
      Icon: Undo2,
      color: "156 193 255",
    },
  ];
}

/** The language named by a ring id ("lang:ar"), or null. */
export function languageFromId(id: string): ExplanationLanguage | null {
  const value = id.startsWith("lang:") ? id.slice(5) : "";
  return value === "automatic" ? value : (spokenLanguage(value)?.code ?? null);
}
