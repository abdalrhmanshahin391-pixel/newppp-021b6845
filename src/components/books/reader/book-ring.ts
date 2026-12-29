// Emith's wheel on a book page: which tools it shows, and which of them suit what was selected.
// Kept apart from BookReader so the wheel can be checked on its own (scripts/check-book-helpers.mjs).
import { Languages } from "lucide-react";
import {
  WHEEL_COLORS,
  WHEEL_REASONS,
  WHEEL_REASONS_EN,
  actionItem,
  type RadialItem,
} from "@/components/rita-study/radial-items";
import { currentUiLanguage, type UiLanguage } from "@/lib/ui-language";
import { MAX_PHRASE_CHARS } from "@/lib/rita-phrase";
import { availableActions, type StudyAction } from "@/lib/study/study-actions";
import { hasJapanese } from "@/lib/book-japanese";
import { bookSelectionKind, canMakeCards, canTranslate } from "@/lib/books-reader";
import { canGist } from "@/lib/book-helper-prompt";

/**
 * The wheel on a book page (Dec 19 2026, for a total beginner, like the lessons' wheel): four big
 * slices that help understand. «فهّمني» at the top (the selection taught simply), «كلمة كلمة»
 * (every word with its meaning), «ترجملي» (a faithful translation; on a selection in Uzywa's own
 * answers it is "explain" again), then meaning and pronunciation. Flashcards and highlighting are
 * for after understanding: small buttons under the wheel (BOOK_MORE, and «ظلّل» in BookReader).
 */
export const BOOK_RING: StudyAction[] = ["gist", "each_word", "explain", "meaning"];
export const BOOK_MORE: StudyAction[] = ["make_cards"];
export const BOOK_TOOLS: StudyAction[] = [...BOOK_RING, ...BOOK_MORE];

export const TRANSLATE_ITEM: RadialItem = {
  id: "translate",
  label: "ترجملي",
  Icon: Languages,
  color: WHEEL_COLORS.explain,
};

/** «ترجملي» in the site's language. */
export function translateItem(ui: UiLanguage): RadialItem {
  return ui === "ar" ? TRANSLATE_ITEM : { ...TRANSLATE_ITEM, label: "Translate" };
}

/** Why a book tool is dimmed: what to select instead. */
export const BOOK_REASONS: Partial<Record<string, string>> = {
  ...WHEEL_REASONS,
  translate: "حدّد كلمة أو جملة أو فقرة من الصفحة",
  gist: "حدّد كلمة أو جملة أو فقرة قصيرة من الصفحة",
  each_word: "حدّد جملة أو عبارة من الصفحة عشان نعطيك معنى كل كلمة فيها",
};

/** The same reasons in English. */
export const BOOK_REASONS_EN: Partial<Record<string, string>> = {
  ...WHEEL_REASONS_EN,
  translate: "Select a word, a sentence or a paragraph on the page",
  gist: "Select a word, a sentence or a short paragraph on the page",
  each_word: "Select a sentence or a phrase on the page to get the meaning of each word",
};

/** The book tools that suit a selection (translation is checked on its own: canTranslate). */
export function bookActions(quote: string): StudyAction[] {
  const kind = bookSelectionKind(quote);
  return [
    ...availableActions(kind).filter(
      (action) =>
        BOOK_TOOLS.includes(action) &&
        (action !== "meaning" ||
          ((/[A-Za-zÀ-ÿԱ-և\u3131-\u318e\uac00-\ud7a3]/.test(quote) || hasJapanese(quote)) &&
            quote.length <= MAX_PHRASE_CHARS)),
    ),
    // A long paragraph still makes cards (its important words or its sentences), and a short
    // paragraph is still explained simply («فهّمني»).
    ...(kind === "too_long" && canMakeCards(quote) ? (["make_cards"] as const) : []),
    ...(kind === "too_long" && canGist(quote) ? (["gist"] as const) : []),
  ];
}

/**
 * The wheel's tools for what is selected (null: nothing yet), each dimmed with its reason, in the
 * site's language (`ui`; read from the page when not given).
 */
export function bookRingItems(options: {
  picked: { quote: string; reply?: string } | null;
  making?: boolean;
  ui?: UiLanguage;
}): RadialItem[] {
  const { picked, making = false, ui = currentUiLanguage() } = options;
  const ar = ui === "ar";
  const actions = picked ? bookActions(picked.quote) : [];
  const kind = picked ? bookSelectionKind(picked.quote) : null;
  return BOOK_TOOLS.map((action) => {
    const translating = action === "explain" && !picked?.reply;
    const item = translating ? translateItem(ui) : actionItem(action, ui);
    return {
      ...item,
      disabled: translating
        ? !picked || !canTranslate(picked.quote)
        : !actions.includes(action) || (making && action === "make_cards"),
      disabledReason:
        making && action === "make_cards"
          ? ar
            ? "استنّى لحد ما يخلص تجهيز التدريب الحالي"
            : "Wait until the current practice is ready"
          : kind === "too_long" && !translating && !actions.includes(action)
            ? ar
              ? "التحديد كبير على هاد. حدّد جملة أو فقرة قصيرة"
              : "That selection is too long for this. Select a sentence or a short paragraph"
            : ((ar ? BOOK_REASONS : BOOK_REASONS_EN)[item.id] ??
              (ar ? "حدّد كلمة أو جملة من الصفحة" : "Select a word or a sentence on the page")),
      ...(BOOK_MORE.includes(action) ? { more: true } : {}),
    };
  });
}
