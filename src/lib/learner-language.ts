/**
 * The learner's own language («لغتك»): the language everything is explained and translated into,
 * any of the world's languages on the list (translate/languages.ts). It is separate from the
 * language being learned (learning-language.ts) and from the language the site is shown in, and
 * it sets the default of "Uzywa explains in" (explanation-language.ts).
 *
 * Two readings of the one choice:
 * - `readSpokenLanguage` / `code`: the language itself ("hi"), for lessons, books and Emith;
 * - `LearnerLanguage` ("ar" or "en"): which of the site's two written copies to start from. Only an
 *   Arabic speaker starts from the Arabic; everyone else starts from the English, and what a lesson
 *   has only in Arabic is translated (translate/translate.server.ts).
 *
 * Like the explanation language, the choice is a `rita_*` key in localStorage, which the cloud
 * sync mirrors to the account, so it follows the learner to another device without a database
 * change. A missing key means Arabic, so every learner from before this setting keeps what they had.
 */

import { baseCode, spokenLanguage } from "./translate/languages.ts";

export type LearnerLanguage = "ar" | "en";

export const LEARNER_LANGUAGES: readonly LearnerLanguage[] = ["ar", "en"];

/** Shared by every learning language (not a per-language study-kit key). */
export const LEARNER_STORAGE_KEY = "rita_learner_language";

/** Same page, another tab or the cloud sync: anything that can change the stored value. */
export const LEARNER_CHANGED_EVENT = "rita-learner-language";

export const DEFAULT_LEARNER_LANGUAGE: LearnerLanguage = "ar";

/** The stored value: the cloud sync keeps it as JSON ("en" with quotes), a plain en is fine too. */
function stored(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** The learner's language itself; a missing or unknown one is Arabic. */
export function parseSpokenLanguage(raw: unknown): string {
  return spokenLanguage(stored(raw))?.code ?? DEFAULT_LEARNER_LANGUAGE;
}

export function parseLearnerLanguage(raw: unknown): LearnerLanguage {
  return cleanLearnerLanguage(parseSpokenLanguage(raw));
}

/** True when the device (or the account, through the sync) has a choice at all. */
export function hasLearnerChoice(raw: string | null | undefined): boolean {
  return Boolean(spokenLanguage(stored(raw)));
}

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function readLearnerLanguage(storage: ReadableStorage | null): LearnerLanguage {
  try {
    return parseLearnerLanguage(storage?.getItem(LEARNER_STORAGE_KEY) ?? null);
  } catch {
    return DEFAULT_LEARNER_LANGUAGE;
  }
}

export function readSpokenLanguage(storage: ReadableStorage | null): string {
  try {
    return parseSpokenLanguage(storage?.getItem(LEARNER_STORAGE_KEY) ?? null);
  } catch {
    return DEFAULT_LEARNER_LANGUAGE;
  }
}

export function writeLearnerLanguage(storage: WritableStorage | null, value: string) {
  try {
    storage?.setItem(LEARNER_STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* a private window or a full device: the choice still applies to this page */
  }
}

/**
 * Which learning languages a learner can pick: never their own language (an English speaker
 * learns German, not English; a Mexican does not learn Spanish). Takes the language itself
 * (`code`), and works on any list of objects with a `code`.
 */
export function learnableLanguages<T extends { code: string }>(
  learner: string,
  languages: readonly T[],
): T[] {
  return languages.filter((language) => language.code !== baseCode(learner));
}

/**
 * The learning language to switch to when the learner's own language changes and the one they
 * learn is no longer allowed (an Arabic speaker learning English who says they speak English).
 * Null when nothing has to change.
 */
export function learningAfterLearnerChange<T extends { code: string; enabled?: boolean }>(
  learner: string,
  current: string | null,
  languages: readonly T[],
): string | null {
  if (!current || current !== baseCode(learner)) return null;
  const next = learnableLanguages(
    learner,
    languages.filter((language) => language.enabled !== false),
  )[0];
  return next?.code ?? null;
}

/** Pick the words for the learner's language: `pick(learner, arabic, english)`. */
export function byLearner<T>(learner: LearnerLanguage, ar: T, en: T): T {
  return learner === "en" ? en : ar;
}

/**
 * A lesson's own text for this learner: the English copy for an English learner when the lesson
 * has one, otherwise the Arabic (older lessons have only Arabic, and some text beats none).
 */
export function lessonText(
  learner: LearnerLanguage,
  ar: string | null | undefined,
  en: string | null | undefined,
): string {
  const arabic = ar ?? "";
  if (learner !== "en") return arabic;
  const english = (en ?? "").trim();
  return english ? english : arabic;
}

/** What the learner's language is called, in the words of the page. */
export function learnerLanguageLabel(value: string, ui: "ar" | "en"): string {
  const language = spokenLanguage(value) ?? spokenLanguage(DEFAULT_LEARNER_LANGUAGE)!;
  return ui === "ar" ? language.native : language.en;
}

/** The copy to start from; also what the voice worker is told (calls are in Arabic or English). */
export function cleanLearnerLanguage(value: unknown): LearnerLanguage {
  const language = spokenLanguage(value);
  return !language || language.code === "ar" ? "ar" : "en";
}

/**
 * A line in the learner's own language, read from this device's choice when it is drawn: for
 * places outside React's hooks (helpers, small parts of big screens). Arabic outside a browser.
 */
export function learnerText(ar: string, en: string): string {
  try {
    const storage = typeof localStorage === "undefined" ? null : localStorage;
    return readLearnerLanguage(storage) === "en" ? en : ar;
  } catch {
    return ar;
  }
}

/** `lessonText` for the learner on this device, outside React. */
export function learnerLessonText(
  ar: string | null | undefined,
  en: string | null | undefined,
): string {
  let learner: LearnerLanguage = "ar";
  try {
    learner = readLearnerLanguage(typeof localStorage === "undefined" ? null : localStorage);
  } catch {
    learner = "ar";
  }
  return lessonText(learner, ar, en);
}
