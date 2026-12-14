import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getLessonPath } from "@/lib/rita-curriculum.functions";
import type { LessonLite } from "@/lib/learn-home";
import { useActiveLanguage } from "@/lib/language-scope";
import { useAuth } from "@/hooks/useAuth";
import { lessonPathKey, loadLessonPath, savedLessonPath } from "@/lib/lesson-path-cache";

export type LessonPathState =
  | { status: "idle" | "loading" | "error"; lessons: null }
  | { status: "ready"; lessons: LessonLite[] };

/** The learner's lesson path, read once. Lessons are a nicety: a failure never blocks the page. */
export function useLessonPath(enabled: boolean): LessonPathState {
  const pathFn = useServerFn(getLessonPath);
  // Each language has its own path.
  const language = useActiveLanguage();
  const [state, setState] = useState<LessonPathState>({ status: "idle", lessons: null });
  const userId = useAuth().user?.id ?? null;

  useEffect(() => {
    if (!enabled) {
      setState({ status: "idle", lessons: null });
      return;
    }
    if (!userId) {
      setState({ status: "loading", lessons: null });
      return;
    }
    let cancelled = false;
    const key = lessonPathKey(userId, language);
    const saved = savedLessonPath(key);
    // A path loaded earlier in this visit shows at once; a fresh copy replaces it when it lands
    // (a lesson finished in between must show as done).
    if (saved) setState({ status: "ready", lessons: saved.result.lessons });
    else setState({ status: "loading", lessons: null });
    loadLessonPath(key, () => pathFn({ data: { language } }))
      .then((result) => {
        if (!cancelled) setState({ status: "ready", lessons: result.lessons });
      })
      .catch(() => {
        // A path already on screen stays when a refresh fails.
        if (!cancelled && !saved) setState({ status: "error", lessons: null });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, pathFn, language, userId]);

  return state;
}
