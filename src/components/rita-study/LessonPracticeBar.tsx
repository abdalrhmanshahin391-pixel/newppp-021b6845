import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { getLegacySupabase } from "@/integrations/supabase/lazy";
import { forgetLessonPaths } from "@/lib/lesson-path-cache";
import { lessonCounts } from "@/lib/rita-path-chains";
import { LessonStars } from "@/components/rita-lessons/LessonArt";
import { ExerciseWindow } from "@/components/rita-lessons/ExerciseWindow";
import { useLessonRun } from "@/components/rita-lessons/useLessonRun";
import { quizDoneSound } from "./tech-sound";
import "./lesson-practice-bar.css";

/** The same step may be sent on by itself this many times before the learner is asked. */
const MAX_SAME_STEP = 3;

/**
 * The strip over a study lesson that finishes it: reading the page is not enough, the lesson counts
 * once the learner solves its own exercises. They open in the exercise window over the page; the
 * server marks every answer and saves the result to the account (rita-lesson-run), and the path
 * then ticks the lesson and opens the next one of its colour. Closing the window keeps the place.
 */
export function LessonPracticeBar({ lessonId, preview }: { lessonId: string; preview: boolean }) {
  const { t } = useLearnerLanguage();
  const [open, setOpen] = useState(false);
  // Nothing is asked of the server before the learner starts, so reading a lesson opens no attempt.
  const [begun, setBegun] = useState(false);
  const run = useLessonRun({ lessonId, preview }, begun);
  const { step, view, busy, failed, send } = run;
  const [restarting, setRestarting] = useState(false);
  const [counted, setCounted] = useState(false);

  // Finished on an earlier visit, on any device.
  useEffect(() => {
    if (preview) return;
    let live = true;
    void (async () => {
      try {
        const supabase = await getLegacySupabase();
        const { data } = await supabase
          .from("rita_lesson_progress")
          .select("status, stars")
          .eq("lesson_id", lessonId)
          .eq("status", "completed")
          .order("stars", { ascending: false })
          .limit(1)
          .maybeSingle();
        const row = data as { status: string; stars: number } | null;
        if (live && row && lessonCounts(row, true)) setCounted(true);
      } catch {
        /* the strip then offers the exercises as if they were new; nothing is lost */
      }
    })();
    return () => {
      live = false;
    };
  }, [lessonId, preview]);

  // The learner has just read the page, so the talk between the exercises (the opening, each
  // part's explanation, the summary) is passed by itself and one question follows the other.
  const sent = useRef({ key: "", times: 0 });
  useEffect(() => {
    if (!open || !step || busy || failed) return;
    const event = step.paused
      ? "resume"
      : step.phase === "intro" || step.phase === "wrap"
        ? "ready"
        : step.phase === "explain"
          ? "no_question"
          : null;
    if (!event) return;
    const key = `${view?.run_id}:${step.step_id}:${step.revision}:${event}`;
    const times = sent.current.key === key ? sent.current.times + 1 : 1;
    if (times > MAX_SAME_STEP) return;
    sent.current = { key, times };
    void send({ type: event });
  }, [busy, failed, open, send, step, view?.run_id]);

  const done = step?.phase === "done";
  const stars = step?.summary?.stars ?? 0;
  const passed = done && lessonCounts({ status: view?.status ?? "", stars }, true);
  useEffect(() => {
    if (!done) return;
    if (passed) {
      setCounted(true);
      forgetLessonPaths();
    }
    quizDoneSound(passed ? 1 : 0.4);
  }, [done, passed]);

  const starting = restarting || (begun && run.available === null);
  const missing = run.available === false;

  async function restart() {
    setRestarting(true);
    await run.restart();
    setRestarting(false);
  }

  function start() {
    setOpen(true);
    if (!begun) setBegun(true);
    else if (done || missing) void restart();
  }

  const midway = Boolean(step && !done);
  return (
    <div className="st-finishbar" data-done={counted ? "" : undefined}>
      <p className="st-finishbar-text">
        {counted && (
          <span className="st-finishbar-tick" aria-hidden="true">
            <Check size={14} strokeWidth={3.4} />
          </span>
        )}
        <span role={missing ? "alert" : undefined}>
          {missing
            ? t("ما فتحت التمارين. جرّب كمان مرة.", "The exercises didn't open. Try again.")
            : counted
              ? t("هالدرس محسوب إلك", "This lesson counts as done")
              : midway && step?.item_count
                ? t(
                    `وقفت عند سؤال ${step.item_number} من ${step.item_count}`,
                    `You stopped at question ${step.item_number} of ${step.item_count}`,
                  )
                : t(
                    "حل تمارين الدرس عشان ينحسب ويفتح اللي بعده",
                    "Solve this lesson's exercises to finish it and open the next one",
                  )}
        </span>
      </p>
      <button
        type="button"
        className="st-finishbar-go"
        data-quiet={counted && !midway ? "" : undefined}
        disabled={starting}
        onClick={start}
      >
        {starting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
        {missing
          ? t("جرّب كمان مرة", "Try again")
          : midway
            ? t("كمّل التمارين", "Go on")
            : counted
              ? t("أعد التمارين", "Practise again")
              : t("حل التمارين", "Exercises")}
      </button>
      <ExerciseWindow
        run={run}
        alone={{
          open: open && !missing,
          onClose: () => setOpen(false),
          finish: (
            <div className="st-finishbar-end">
              {passed ? (
                <span className="st-finishbar-big" aria-hidden="true">
                  <Check size={44} strokeWidth={3.2} />
                </span>
              ) : (
                <span className="st-finishbar-big is-open" aria-hidden="true">
                  <RotateCcw size={36} strokeWidth={2.4} />
                </span>
              )}
              <h2>{passed ? t("انحسب الدرس!", "Lesson done!") : t("ضايلك شوي", "Almost there")}</h2>
              <p role="status">
                {passed
                  ? preview
                    ? t(
                        "هاي معاينة أدمن، فما بينحفظ إشي.",
                        "This is an admin preview: nothing is saved.",
                      )
                    : t(
                        "حلّيت كل تمارينه، وانفتحلك الدرس الأخضر اللي بعده.",
                        "You solved all its exercises, and the next green lesson is open.",
                      )
                  : t(
                      "في جزء لسا ما زبط معك. أعد التمارين، ولما تنجح بكل الأجزاء بينحسب الدرس.",
                      "One part isn't there yet. Do the exercises again: the lesson counts once you pass every part.",
                    )}
              </p>
              <LessonStars stars={stars} size={30} />
              <div className="st-finishbar-actions">
                {passed && (
                  <Link to="/rita-lessons" className="rita-btn rita-btn-primary">
                    {t("ارجع للمسار", "Back to the path")}
                  </Link>
                )}
                <button
                  type="button"
                  className={`rita-btn gap-2 ${passed ? "rita-btn-soft" : "rita-btn-primary"}`}
                  disabled={starting}
                  onClick={() => void restart()}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  {t("أعد التمارين", "Practise again")}
                </button>
                <button
                  type="button"
                  className="rita-btn rita-btn-quiet"
                  onClick={() => setOpen(false)}
                >
                  {passed
                    ? t("ضل بالدرس", "Stay in the lesson")
                    : t("راجع الدرس", "Read the lesson again")}
                </button>
              </div>
            </div>
          ),
        }}
      />
    </div>
  );
}
