// The languages whose courses came after German and English. The site's own voice does not speak them,
// so the browser says them, and the written helpers are told which language the lesson is about.

export type CourseLanguage = "fr" | "es";

export const COURSE_LANGUAGES: Record<
  CourseLanguage,
  {
    name: string;
    native: string;
    inArabic: string;
    speech: string;
    hello: [string, string, string];
  }
> = {
  fr: {
    name: "French",
    native: "Français",
    inArabic: "بالفرنسي",
    speech: "fr-FR",
    hello: ["Bonjour", "بونجور", "bohn-ZHOOR"],
  },
  es: {
    name: "Spanish",
    native: "Español",
    inArabic: "بالإسباني",
    speech: "es-ES",
    hello: ["Buenos días", "بوينوس ديّاس", "BWEH-nos DEE-ahs"],
  },
};

/** The language when it is one of these, else undefined (German, English and anything else). */
export function courseLanguage(code: string | null | undefined): CourseLanguage | undefined {
  return code === "fr" || code === "es" ? code : undefined;
}
