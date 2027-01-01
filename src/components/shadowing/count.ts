// How many cards and sessions, in words. Pure: no DOM.
type Lang = "en" | "ar";

/** "3 cards", counted the Arabic way, like the sessions. */
export const cardsIn = (lang: Lang, n: number) =>
  lang === "en"
    ? `${n} ${n === 1 ? "card" : "cards"}`
    : n === 1
      ? "كرت واحد"
      : n === 2
        ? "كرتين"
        : `${n} ${n <= 10 ? "كروت" : "كرت"}`;

/** "3 sessions", counted the Arabic way: one, two, three to ten, more. */
export const sessionsCount = (lang: Lang, n: number) =>
  lang === "en"
    ? `${n} ${n === 1 ? "session" : "sessions"}`
    : n === 1
      ? "جلسة وحدة"
      : n === 2
        ? "جلستين"
        : `${n} ${n <= 10 ? "جلسات" : "جلسة"}`;
