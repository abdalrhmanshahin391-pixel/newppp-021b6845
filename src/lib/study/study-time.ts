// A study lesson (green on the path) counts once the learner has spent three minutes inside it. The
// time lives in the learner's own progress row, beside the spoken lessons' goals:
// objectives.study_time = {seconds, at}. Pure: no React, no database.

/** How long a learner studies a lesson before it counts, in seconds. */
export const STUDY_SECONDS = 180;
/** The page saves the time this often, so a reload loses a few seconds at most. */
export const SAVE_EVERY = 15;
/** Two saves are never exactly as far apart as the page counted. */
const SLACK = 2;
/** The most one save may add when nothing was saved before it. */
const FIRST_SAVE = 30;

export type StudyTime = { seconds: number; at: number | null };

/** The time kept in a progress row's objectives; nothing readable is no time. */
export function readStudyTime(objectives: unknown): StudyTime {
  const kept = (objectives as { study_time?: { seconds?: unknown; at?: unknown } } | null)
    ?.study_time;
  const seconds = Number(kept?.seconds);
  const at = typeof kept?.at === "string" ? Date.parse(kept.at) : NaN;
  return {
    seconds: Number.isFinite(seconds) ? Math.min(STUDY_SECONDS, Math.max(0, seconds)) : 0,
    at: Number.isFinite(at) ? at : null,
  };
}

/**
 * Adds the seconds the page counted, but never more than have passed since the last save: the same
 * lesson open twice does not count twice, and three minutes always take three minutes.
 */
export function addStudyTime(before: StudyTime, counted: number, now: number): StudyTime {
  const passed =
    before.at === null ? FIRST_SAVE : Math.max(0, Math.floor((now - before.at) / 1000) + SLACK);
  const add = Math.max(0, Math.min(Math.round(counted), passed));
  return { seconds: Math.min(STUDY_SECONDS, before.seconds + add), at: now };
}

export function studiedEnough(seconds: number): boolean {
  return seconds >= STUDY_SECONDS;
}

/** What is left, as the timer shows it: "3:00", "0:07". */
export function studyTimeLeft(seconds: number): string {
  const left = Math.max(0, Math.ceil(STUDY_SECONDS - seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}
