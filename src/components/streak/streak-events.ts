/** Anything can open the streak sheet (the flame in the bar, the pop-up's calendar button). */
export const STREAK_OPEN_EVENT = "uz:open-streak";
export const openStreakSheet = () => window.dispatchEvent(new Event(STREAK_OPEN_EVENT));
