/**
 * The study page as its learner sees it: the Arabic page for an Arabic reader, the reviewed English
 * copy for an English one, and for any other language («لغتك») the page with its Arabic texts
 * translated, each text without a translation in English. The page and the server build it with the
 * same function, so a selection is checked against the words that were on the screen. Pure.
 */
import { guideSegments } from "../guides/guide-blocks.ts";
import { slideOfSection, type GuideContent } from "../guides/guide-content.ts";
import { spokenLanguage, translatedLanguage } from "../translate/languages.ts";
import { filledWith, hasArabic, mapGuide, type Visit } from "../translate/units.ts";
import {
  resolveSelection,
  type ResolvedSelection,
  type SelectionInput,
  type SelectionRefusal,
} from "./study-resolve.ts";
import type { StudyAction } from "./study-actions.ts";

export type StoredGuide = { content: GuideContent; content_en?: GuideContent | null };

/** Shows every text in English (or as written when it has no English). */
export const UNTRANSLATED: Visit = filledWith(new Map());

const stillArabic = (page: GuideContent) => hasArabic(JSON.stringify({ ...page, arabic_note: "" }));

/** Whether a text of this page has to be translated for the learner. */
export function needsTranslation(guide: StoredGuide, code: string): boolean {
  if (!translatedLanguage(code)) return false;
  const page = code === "en" ? (guide.content_en ?? guide.content) : guide.content;
  return stillArabic(page);
}

function mapped(guide: StoredGuide, code: string, visit: Visit, native: string): GuideContent {
  // The English copy is a page of its own: only what was left in Arabic inside it changes.
  if (code === "en" && guide.content_en) return mapGuide(guide.content_en, null, visit, native);
  return mapGuide(guide.content, guide.content_en, visit, native);
}

export function seenGuide(guide: StoredGuide, code: string, visit: Visit | null): GuideContent {
  const language = translatedLanguage(code);
  if (!language || !visit) return guide.content;
  if (code === "en" && guide.content_en && !stillArabic(guide.content_en)) return guide.content_en;
  return mapped(guide, code, visit, language.native);
}

/** Pieces of the page by name (data-seg; "slide1" is the title of slide 1). */
export type ReaderPieces = {
  code: string;
  /** In the learner's own language: all of it, or what follows the dash after a taught sentence. */
  own: ReadonlyMap<string, "whole" | "meaning">;
  /** After the first slide and still without a translation: it was not asked for on opening. */
  late: ReadonlySet<string>;
};

const OWN = "\u0001";
const MISSING = "\u0002";

/**
 * Which pieces are the learner's language and which still wait for it, so the page can give each
 * its own direction and `lang`. The same walk as the page itself, with a mark on every text. Null
 * for a page with nothing to translate, which is drawn as it always was.
 */
export function readerPieces(guide: StoredGuide, code: string, visit: Visit): ReaderPieces | null {
  const language = spokenLanguage(code);
  if (!language || !needsTranslation(guide, code)) return null;
  const page = mapped(
    guide,
    code,
    (ar, en, about, choice) => {
      const text = visit(ar, en, about, choice);
      const mark = text === UNTRANSLATED(ar, en) ? MISSING : OWN;
      return `${mark}${text}`;
    },
    `${OWN}${language.native}`,
  );
  const own = new Map<string, "whole" | "meaning">();
  const late = new Set<string>();
  const slides = page.slides?.length ?? 0;
  const opens = (name: string) => {
    const section = /^s(\d+)\./.exec(name);
    if (section) return slideOfSection(page, Number(section[1]) - 1) === 0;
    return name === "c" ? slides < 2 : name === "slide1" || !name.startsWith("slide");
  };
  const read = (name: string, text: string) => {
    const at = text.indexOf(OWN);
    if (at >= 0) own.set(name, at > 0 && text.slice(0, at).includes(" — ") ? "meaning" : "whole");
    else if (text.includes(MISSING) && !opens(name)) late.add(name);
  };
  for (const piece of guideSegments(page)) read(piece.seg, piece.text);
  (page.slides ?? []).forEach((slide, index) => read(`slide${index + 1}`, slide.title));
  return { code, own, late };
}

/**
 * A selection checked against the pages the learner can have on the screen: the translated one,
 * and the one before its translations arrived (they come in while the learner is reading).
 */
export function resolveSeen(
  pages: readonly GuideContent[],
  selection: SelectionInput,
  action: StudyAction,
  objectives: string[] = [],
): ResolvedSelection | SelectionRefusal {
  let refused: SelectionRefusal | null = null;
  for (const page of pages) {
    const resolved = resolveSelection(page, selection, action, objectives);
    if (resolved.ok) return resolved;
    refused ??= resolved;
  }
  return refused ?? { ok: false, code: "empty" };
}
