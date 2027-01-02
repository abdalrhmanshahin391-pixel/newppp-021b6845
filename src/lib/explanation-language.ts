/**
 * The language of Uzywa's own answers. There is no setting for it (Jan 2027): what is written comes
 * in the learner's own language («لغتك», learner-language.ts), and what she says starts in it and
 * then follows the language the learner speaks. That is "automatic".
 *
 * The study wheel can still switch the explanations for a while, on the page the learner is on
 * (useExplanationLanguage.ts). Nothing is stored: a choice kept from the old setting
 * ("rita_explanation_language") is left alone and no longer read.
 */
import { cleanLearnerLanguage } from "./learner-language.ts";
import { spokenLanguage } from "./translate/languages.ts";

/** "automatic", or the code of any language on the list (translate/languages.ts). */
export type ExplanationLanguage = "automatic" | "ar" | "en" | (string & {});

/** What the wheel offers: as they speak, their own language, and English beside it. */
export function explanationChoices(learner: string): ExplanationLanguage[] {
  return learner === "en" ? ["automatic", "ar", "en"] : ["automatic", learner, "en"];
}

/** What a call understands: it is held in Arabic or English. */
export function spokenExplanation(value: ExplanationLanguage): "automatic" | "ar" | "en" {
  if (value === "automatic") return "automatic";
  return value === "ar" ? "ar" : "en";
}

/**
 * What a call about a lesson is told. An Arabic speaker's follows them by itself. Two are held in
 * the learner's own language until they ask her for another one: the call of a learner who does not
 * speak Arabic, so that she never opens in it, and a lesson of exercises (`exercises`), whose
 * answers are in the language being learned and would pull her explanations into it.
 */
export function callExplanation(
  value: ExplanationLanguage,
  learner: string,
  exercises = false,
): "automatic" | "ar" | "en" {
  const own = cleanLearnerLanguage(learner);
  if (value === "automatic" && (exercises || own === "en")) return own;
  return spokenExplanation(value);
}

/** A value from a request; anything that is not on the list means "automatic". */
export function parseExplanationLanguage(value: unknown): ExplanationLanguage {
  return spokenLanguage(value)?.code ?? "automatic";
}

/** What the page tells the running worker when the choice changes during a conversation. */
export function settingsMessage(explanationLanguage: "automatic" | "ar" | "en") {
  return { type: "rita-settings" as const, data: { explanationLanguage } };
}
