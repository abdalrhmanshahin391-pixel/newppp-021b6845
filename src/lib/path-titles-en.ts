import { ARMENIAN_TITLES_EN } from "./path-titles-armenian.ts";
import { FRENCH_TITLES_EN } from "./path-titles-french.ts";
import { GERMAN_TITLES_EN } from "./path-titles-german.ts";
import { JAPANESE_TITLES_EN } from "./path-titles-japanese.ts";
import { KOREAN_TITLES_EN } from "./path-titles-korean.ts";
import { SPANISH_TITLES_EN } from "./path-titles-spanish.ts";
import { hasArabic, splitTitle, type Visit } from "./translate/units.ts";

const TITLES: Record<string, Record<string, string>> = {
  // German titles in English (learners of German through English).
  de: GERMAN_TITLES_EN,
  fr: FRENCH_TITLES_EN,
  es: SPANISH_TITLES_EN,
  hy: ARMENIAN_TITLES_EN,
  ja: JAPANESE_TITLES_EN,
  ko: KOREAN_TITLES_EN,
};

/**
 * The title of a path unit or stop as this learner reads it: English for someone who learns German,
 * French, Spanish, Armenian, Japanese or Korean through English. A title not listed shows as written.
 */
export function pathTitleFor(
  title: string,
  learner: string | null | undefined,
  language: string | null | undefined,
): string {
  if (learner !== "en") return title;
  return TITLES[language ?? ""]?.[title.trim()] ?? title;
}

/** Whether a title has to be translated for this learner (their language's code): its name is in Arabic. */
export function titleNeedsTranslation(
  title: string,
  code: string,
  language: string | null | undefined,
): boolean {
  if (code === "ar" || !hasArabic(splitTitle(title).name)) return false;
  return code !== "en" || hasArabic(splitTitle(pathTitleFor(title, "en", language)).name);
}

/**
 * The title in the learner's own language: its translation when there is one (`visit`), and until
 * then what `pathTitleFor` shows. The code before the dot ("B1-U33-W1 · ") stays as it is.
 */
export function pathTitleIn(
  title: string,
  code: string,
  language: string | null | undefined,
  visit: Visit | null,
): string {
  if (code === "ar") return title;
  const now = pathTitleFor(title, "en", language);
  if (!visit || !titleNeedsTranslation(title, code, language)) return now;
  const parts = splitTitle(title);
  const own = visit(parts.name, "");
  return own ? `${parts.code}${own}` : now;
}

/**
 * A quiz answer's explanation as this learner reads it. The stops of the French, Spanish, Armenian,
 * Japanese and Korean courses keep two lines, Arabic then English; anything written another way shows whole.
 */
export function explanationFor(
  explanation: string | null | undefined,
  learner: string | null | undefined,
): string {
  const whole = explanation ?? "";
  const lines = whole.split("\n");
  if (lines.length !== 2) return whole;
  const arabic = /[\u0600-\u06ff]/;
  if (!arabic.test(lines[0]) || arabic.test(lines[1]) || !lines[1].trim()) return whole;
  return learner === "en" ? lines[1] : lines[0];
}
