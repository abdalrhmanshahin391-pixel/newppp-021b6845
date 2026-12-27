import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { STUDY_SECONDS, studyTimeLeft } from "@/lib/study/study-time";
import { LessonStars } from "@/components/rita-lessons/LessonArt";
import { ExerciseWindow } from "@/components/rita-lessons/ExerciseWindow";
import { useLessonRun } from "@/components/rita-lessons/useLessonRun";
import { quizDoneSound } from "./tech-sound";
import { useStudyTime } from "./useStudyTime";
import "./lesson-practice-bar.css";

/** The same step may be sent on by itself this many times before the learner is asked. */
const MAX_SAME_STEP = 3;

/** Stars that mean every part of the exercises was passed. */
const ALL_PASSED = 2;
/** The timer's ring: a circle of radius 15. */
const RING = 2 * Math.PI * 15;

/**
 * The strip over a study lesson that finishes it: a timer counts down the three minutes the learner
 * studies here (useStudyTime), then the lesson counts, the path ticks it and opens the next one of
 * its colour. Beside it, the lesson's own exercises for whoever wants them: they open in the exercise
 * window over the page and the server marks every answer (rita-lesson-run); they are not a condition.
 */
export function LessonPracticeBar({ lessonId, preview }: { lessonId: string; preview: boolean }) {
  const { t } = useLearnerLanguage();
  const [open, setOpen] = useState(false);
  // Nothing is asked of the server before the learner starts, so reading a lesson opens no attempt.
  const [begun, setBegun] = useState(false);
  const run = useLessonRun({ lessonId, preview }, begun);
  const { step, view, busy, failed, send } = run;
  const [restarting, setRestarting] = useState(false);
  const study = useStudyTime(lessonId, preview);
  const left = studyTimeLeft(study.seconds);
  useEffect(() => {
    if (study.justDone) quizDoneSound(1);
  }, [study.justDone]);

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
  const passed = stars >= ALL_PASSED;
  useEffect(() => {
    if (done) quizDoneSound(passed ? 1 : 0.4);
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
    <div className="st-finishbar" data-done={study.done ? "" : undefined}>
      {study.done ? (
        <span className="st-finishbar-tick" data-new={study.justDone ? "" : undefined}>
          <Check size={20} strokeWidth={3.4} aria-hidden="true" />
        </span>
      ) : (
        <span
          className="st-finishbar-time"
          role="timer"
          aria-label={t(`ضايل ${left}`, `${left} left`)}
        >
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15" />
            <circle
              cx="18"
              cy="18"
              r="15"
              style={{
                strokeDasharray: RING,
                strokeDashoffset: RING * (1 - study.seconds / STUDY_SECONDS),
              }}
            />
          </svg>
          <b dir="ltr">{left}</b>
        </span>
      )}
      <p className="st-finishbar-text" role="status">
        {study.done
          ? preview
            ? t("هاي معاينة أدمن، ما بينحفظ إشي", "Admin preview: nothing is saved")
            : t("انحسب الدرس، والأخضر اللي بعده مفتوح", "Lesson done. The next green one is open")
          : study.failed
            ? t(
                "الوقت مش عم ينحفظ. شيّك على الإنترنت.",
                "Your time isn't being saved. Check your connection.",
              )
            : t(
                "ادرس 3 دقايق هون، وبينحسب الدرس وبيفتح اللي بعده",
                "Study here for 3 minutes to finish the lesson and open the next one",
              )}
      </p>
      <button
        type="button"
        className="st-finishbar-go"
        data-quiet=""
        disabled={starting}
        onClick={start}
      >
        {starting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
        {missing ? (
          <span role="alert">{t("ما فتحت، جرّب كمان", "Didn't open, retry")}</span>
        ) : midway ? (
          t("كمّل التمارين", "Go on")
        ) : (
          t("تمارين", "Exercises")
        )}
      </button>
      {study.done && (
        <Link to="/rita-lessons" className="st-finishbar-go">
          {t("للمسار", "To the path")}
        </Link>
      )}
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
              <h2>
                {passed
                  ? t("حلّيتهم كلهم!", "All solved!")
                  : t("في جزء بده إعادة", "One part to redo")}
              </h2>
              <p role="status">
                {study.done
                  ? t("والدرس محسوب إلك.", "And the lesson counts as done.")
                  : t(
                      `ضايلك ${left} دراسة وبينحسب الدرس.`,
                      `${left} more of studying and the lesson counts.`,
                    )}
              </p>
              <LessonStars stars={stars} size={30} />
              <div className="st-finishbar-actions">
                {study.done ? (
                  <Link to="/rita-lessons" className="rita-btn rita-btn-primary">
                    {t("ارجع للمسار", "Back to the path")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="rita-btn rita-btn-primary"
                    onClick={() => setOpen(false)}
                  >
                    {t("ارجع للدرس", "Back to the lesson")}
                  </button>
                )}
                <button
                  type="button"
                  className="rita-btn rita-btn-soft gap-2"
                  disabled={starting}
                  onClick={() => void restart()}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  {t("أعد التمارين", "Practise again")}
                </button>
              </div>
            </div>
          ),
        }}
      />
    </div>
  );
}
