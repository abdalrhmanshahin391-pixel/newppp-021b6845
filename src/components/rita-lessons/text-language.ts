import { languageAttributes } from "../../lib/translate/answer-language.ts";
import { spokenLanguage, writtenIn } from "../../lib/translate/languages.ts";
import { hasArabic } from "../../lib/translate/units.ts";

/**
 * The `lang` and `dir` of an explanation or a meaning, for a learner whose language is `code`. A
 * text that has no translation yet shows in English, or in Arabic as it was written.
 */
export function textLanguage(text: string, code: string): { lang: string; dir: "rtl" | "ltr" } {
  const language = spokenLanguage(code);
  if (!language || code === "ar" || !text || writtenIn(language.script, text))
    return languageAttributes(language?.code ?? "ar");
  return languageAttributes(hasArabic(text) ? "ar" : "en");
}
