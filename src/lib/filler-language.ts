// The language of Uzywa's small listening sound ("mm-hm") while her answer is on its way: the one the
// learner just spoke. Pure: tested with node (filler-language.test.ts).
import { courseLanguage, type CourseLanguage } from "./course-language.ts";
import { looksEnglish } from "./rita-grammar-mark.ts";

export type FillerLanguage = "ar" | "en" | "de" | CourseLanguage;

export function fillerLanguage(
  spoken: string,
  call: {
    /** The language being learned. */
    learning: string | null | undefined;
    /** "Uzywa explains in": "ar", "en" or "automatic". */
    explains: string;
    dialect: string;
  },
): FillerLanguage {
  if (/[\u0600-\u06ff]/u.test(spoken)) return "ar";
  // A learner of French, Spanish, Armenian, Japanese or Korean speaks it or English, never German ("du", "die").
  const course = courseLanguage(call.learning);
  if (course && /\p{L}/u.test(spoken)) return looksEnglish(spoken) ? "en" : course;
  if (/[äöüß]|\b(?:ich|du|der|die|das|nicht|bitte|danke|guten|morgen)\b/iu.test(spoken))
    return "de";
  if (call.explains === "en" || call.explains === "ar") return call.explains;
  return call.dialect.startsWith("ar") ? "ar" : "en";
}
