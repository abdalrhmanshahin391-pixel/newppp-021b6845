import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { forgetLessonPaths } from "@/lib/lesson-path-cache";
import { SAVE_EVERY, STUDY_SECONDS, studiedEnough } from "@/lib/study/study-time";
import { saveStudyTime } from "@/lib/study/study-time.functions";

/** After a save that didn't get through, seconds before the next try. */
const RETRY_AFTER = 5;

/**
 * The time a learner spends inside a study lesson. It runs while the lesson is on screen and stops
 * when they go to another tab or app; it is saved every few seconds and when they leave, so coming
 * back goes on from there. The server's answer is the truth. In an admin's preview nothing is saved.
 */
export function useStudyTime(lessonId: string, preview: boolean) {
  const save = useServerFn(saveStudyTime);
  const [seconds, setSeconds] = useState(0);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Finished while the learner was here, not on an earlier visit. */
  const [justDone, setJustDone] = useState(false);
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    let live = true;
    let kept = 0;
    let waiting = 0;
    let saving = false;
    let over = false;
    let opened = preview;
    let quiet = 0;
    let last = performance.now();

    async function send() {
      if (saving || over || preview) return;
      saving = true;
      const adding = Math.min(STUDY_SECONDS, Math.round(waiting));
      try {
        const answer = await saveRef.current({ data: { lessonId, seconds: adding } });
        waiting = Math.max(0, waiting - adding);
        kept = answer.seconds;
        if (answer.done) {
          over = true;
          forgetLessonPaths();
        }
        if (live) {
          setSeconds(kept + waiting);
          setFailed(false);
          setDone(answer.done);
          if (answer.done && opened) setJustDone(true);
        }
        opened = true;
      } catch {
        quiet = RETRY_AFTER;
        if (live) setFailed(true);
      } finally {
        saving = false;
      }
    }

    function count() {
      const now = performance.now();
      const passed = (now - last) / 1000;
      last = now;
      // A device that slept wakes with one long step: that was not studying.
      if (over || document.visibilityState !== "visible" || passed > 5) return;
      waiting += passed;
      quiet = Math.max(0, quiet - passed);
      const total = kept + waiting;
      setSeconds(Math.min(STUDY_SECONDS, total));
      if (preview) {
        if (studiedEnough(total)) {
          over = true;
          setDone(true);
          setJustDone(true);
        }
        return;
      }
      if (quiet === 0 && (!opened || waiting >= SAVE_EVERY || studiedEnough(total))) void send();
    }

    function shown() {
      if (document.visibilityState === "visible") last = performance.now();
      else {
        count();
        if (waiting >= 1) void send();
      }
    }

    // Asks first how much there is from earlier visits.
    void send();
    const timer = window.setInterval(count, 500);
    document.addEventListener("visibilitychange", shown);
    return () => {
      count();
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", shown);
      if (waiting >= 1) void send();
    };
  }, [lessonId, preview]);

  return { seconds, done, justDone, failed };
}
