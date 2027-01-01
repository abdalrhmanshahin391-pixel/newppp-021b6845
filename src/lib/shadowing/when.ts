// Dates and times on the sessions, in the learner's own time zone. Pure: no DOM.
type Lang = "en" | "ar";

const format = (lang: Lang, ms: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-JO-u-nu-latn" : "en-GB", options).format(ms);
const clock = (lang: Lang, ms: number) =>
  format(lang, ms, { hour: "numeric", minute: "2-digit", hour12: true });
const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

/** "23 December, 8:10 pm"; the year only when it is not this one. */
export function dateText(lang: Lang, ms: number, now: number): string {
  const year = new Date(ms).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric";
  const day = format(lang, ms, { day: "numeric", month: "long", year });
  return `${day}${lang === "ar" ? "، " : ", "}${clock(lang, ms)}`;
}

/** The same, with today and yesterday by name. */
export function lastText(lang: Lang, ms: number, now: number): string {
  const days = Math.round((midnight(now) - midnight(ms)) / 86_400_000);
  if (days !== 0 && days !== 1) return dateText(lang, ms, now);
  const day = lang === "ar" ? (days ? "مبارح" : "اليوم") : days ? "Yesterday" : "Today";
  return `${day}${lang === "ar" ? "، " : ", "}${clock(lang, ms)}`;
}

/** Only the day: today, yesterday, or its date. */
export function dayText(lang: Lang, ms: number, now: number): string {
  const days = Math.round((midnight(now) - midnight(ms)) / 86_400_000);
  if (days === 0) return lang === "ar" ? "اليوم" : "Today";
  if (days === 1) return lang === "ar" ? "مبارح" : "Yesterday";
  return format(lang, ms, { day: "numeric", month: "long" });
}
