// The languages whose courses came after German and English. The site's own voice does not speak them,
// so the browser says them, and the written helpers are told which language the lesson is about.

export const COURSE_LANGUAGE_CODES = ["fr", "es", "hy", "ja", "ko"] as const;
export type CourseLanguage = (typeof COURSE_LANGUAGE_CODES)[number];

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
  // Eastern Armenian, the language of Armenia. Most phones and computers have no voice for it.
  hy: {
    name: "Armenian",
    native: "Հայերեն",
    inArabic: "بالأرمني",
    speech: "hy-AM",
    hello: ["Բարև ձեզ", "باريف دزيز", "bah-REV dzez"],
  },
  // Most phones and computers have a Japanese voice of their own.
  ja: {
    name: "Japanese",
    native: "日本語",
    inArabic: "بالياباني",
    speech: "ja-JP",
    hello: ["こんにちは", "كونّيتشي وا", "kohn-nee-chee-wah"],
  },
  // Most phones and computers have a Korean voice of their own.
  ko: {
    name: "Korean",
    native: "한국어",
    inArabic: "بالكوري",
    speech: "ko-KR",
    hello: ["안녕하세요", "أنيونغ هاسيو", "ahn-nyong-ha-seh-yo"],
  },
};

/** The language when it is one of these, else undefined (German, English and anything else). */
export function courseLanguage(code: string | null | undefined): CourseLanguage | undefined {
  return COURSE_LANGUAGE_CODES.find((known) => known === code);
}
