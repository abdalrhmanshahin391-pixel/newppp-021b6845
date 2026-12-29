/**
 * The language Uzywa's written help answers in: what a request may ask for, and how a prompt names
 * it. One place, so the board, the books and the free conversation say it to the model alike.
 */
import { z } from "zod";
import { spokenLanguage } from "./languages.ts";

/** A language of the list ("hi", "es-mx", "ar"…). */
export const LearnerCode = z
  .string()
  .max(12)
  .refine((code) => Boolean(spokenLanguage(code)), "unknown language");

/** "automatic", or a language of the list. */
export const ExplanationCode = z
  .string()
  .max(12)
  .refine((code) => code === "automatic" || Boolean(spokenLanguage(code)), "unknown language");

/** "Mexican Spanish", as a prompt names it. */
export const languageName = (code: string): string => spokenLanguage(code)?.en ?? "English";

/**
 * The line a prompt adds for a language other than Arabic and English, whose prompts are written
 * for them already: which form of it, and that the taught words stay as they are. "" for those two.
 */
export function answerLanguageNote(code: string, taught: string): string {
  const language = spokenLanguage(code);
  if (!language || code === "ar" || code === "en") return "";
  return `Write every explanation and meaning in correct, natural, everyday ${language.en}, as a good teacher of ${language.en} speakers would, never in Arabic or English.${language.note ? ` ${language.note}` : ""} ${taught} words and sentences stay in ${taught}. Give a word the meaning it has in this sentence, and a polite sentence an equally polite meaning. Say nothing about the grammar that the lesson does not say, and speak to the learner as "you", never as "I".`;
}

/** The direction and language of a text in the learner's language, for the element that shows it. */
export function languageAttributes(code: string): { lang: string; dir: "rtl" | "ltr" } {
  const language = spokenLanguage(code);
  return { lang: language?.code ?? "en", dir: language?.rtl ? "rtl" : "ltr" };
}
