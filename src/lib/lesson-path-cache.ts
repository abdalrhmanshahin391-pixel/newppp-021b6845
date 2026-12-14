// The learner's lesson path, kept for the visit so going back to the path (or from /learn to the
// path) shows it at once while a fresh copy loads, and so two pages asking at the same moment share
// one request. Browser only; nothing is stored between visits.
import type { getLessonPath } from "@/lib/rita-curriculum.functions";

export type LessonPathResult = Awaited<ReturnType<typeof getLessonPath>>;

const saved = new Map<string, { at: number; result: LessonPathResult }>();
const loading = new Map<string, Promise<LessonPathResult>>();

export function lessonPathKey(userId: string, language: string | null | undefined): string {
  return `${userId}:${language ?? ""}`;
}

/** The last path loaded for this account and language in this visit, and how old it is. */
export function savedLessonPath(key: string): { result: LessonPathResult; ageMs: number } | null {
  const entry = saved.get(key);
  return entry ? { result: entry.result, ageMs: Date.now() - entry.at } : null;
}

/** Loads the path; a request already on its way for the same key is shared, not repeated. */
export function loadLessonPath(
  key: string,
  fetchPath: () => Promise<LessonPathResult>,
): Promise<LessonPathResult> {
  const pending = loading.get(key);
  if (pending) return pending;
  const request = fetchPath()
    .then((result) => {
      saved.set(key, { at: Date.now(), result });
      return result;
    })
    .finally(() => loading.delete(key));
  loading.set(key, request);
  return request;
}
