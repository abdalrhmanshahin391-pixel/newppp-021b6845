import { FRENCH_TITLES_EN } from "./path-titles-french.ts";
import { GERMAN_TITLES_EN } from "./path-titles-german.ts";

/**
 * The title of a path unit or stop as this learner reads it: English for someone who learns French or
 * German through English. Every other language's titles, and a title not listed, show as written.
 */
export function pathTitleFor(
  title: string,
  learner: string | null | undefined,
  language: string | null | undefined,
): string {
  if (learner !== "en") return title;
  const titles = language === "fr" ? FRENCH_TITLES_EN : language === "de" ? GERMAN_TITLES_EN : null;
  return titles?.[title.trim()] ?? title;
}

/**
 * A quiz answer's explanation as this learner reads it. The French stops keep two lines, Arabic then
 * English; anything written another way shows whole.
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
