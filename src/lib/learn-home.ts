// Pure rules for the learning home (/learn): what its cards say about the learner's own work.
// Kept free of React and alias imports so node can test it.

export type LessonLite = {
  id: string;
  title: string;
  title_ar: string;
  state: "done" | "current" | "locked";
  in_progress: boolean;
  /** The book's level (A1..C2), where the path says it. */
  level?: string;
};

export function lessonsDone(lessons: LessonLite[] | null): { done: number; total: number } {
  const list = lessons ?? [];
  return { done: list.filter((lesson) => lesson.state === "done").length, total: list.length };
}

/** The lesson to go on with: one already begun, else the first open one. */
export function nextLesson(lessons: LessonLite[] | null): LessonLite | null {
  const open = (lessons ?? []).filter((lesson) => lesson.state === "current");
  return open.find((lesson) => lesson.in_progress) ?? open[0] ?? null;
}

/** The path's levels in the order it teaches them, each once. */
export function pathLevels(lessons: LessonLite[] | null): string[] {
  return [...new Set((lessons ?? []).flatMap((lesson) => lesson.level || []))];
}

export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 23) return "evening";
  return "night";
}

/** First words that are only half a name: «عبد الرحمن», «Abu Bakr». */
const HALF_NAME = /^(عبد|أبو|ابو|أم|abd|abdul|abdel|abu|al|el)$/i;

/** The name to greet with: the first one, and never an email address. */
export function firstName(
  fullName: string | null | undefined,
  username: string | null | undefined,
): string {
  for (const name of [fullName, username]) {
    const [first = "", second] = (name ?? "").trim().split(/\s+/);
    if (!first || first.includes("@")) continue;
    return second && HALF_NAME.test(first) ? `${first} ${second}` : first;
  }
  return "";
}

/** Open tasks for today or still waiting from before, in the to-do list's own saved form. */
export function tasksWaiting(saved: unknown, today: string): number {
  if (!Array.isArray(saved)) return 0;
  return saved.filter((task) => {
    if (!task || typeof task.title !== "string" || task.done || task.parentId) return false;
    // Lists saved before tasks had dates keep «today» as a box.
    const due = task.due ?? (task.list === "today" ? today : null);
    return typeof due === "string" && due <= today;
  }).length;
}

export type ExamLite = { title: string; starts_at: string };

const dayStart = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

/** The nearest exam from today on, and how many calendar days away it is. */
export function nextExam(
  exams: ExamLite[] | null | undefined,
  now: Date,
): { title: string; days: number } | null {
  let best: { title: string; days: number } | null = null;
  for (const exam of exams ?? []) {
    const at = new Date(exam.starts_at);
    if (Number.isNaN(at.getTime())) continue;
    const days = Math.round((dayStart(at) - dayStart(now)) / 86_400_000);
    if (days >= 0 && (!best || days < best.days)) best = { title: exam.title.trim(), days };
  }
  return best;
}

/** The order after choosing a sheet: it comes to the front, and the ones before it go to the back. */
export function bringForward(order: string[], id: string): string[] {
  const at = order.indexOf(id);
  return at < 1 ? order : [...order.slice(at), ...order.slice(0, at)];
}
