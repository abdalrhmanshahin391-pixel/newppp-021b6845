import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { SiteHeader } from "@/components/SiteHeader";
import { useLessonPath } from "@/components/learn/useLessonPath";
import { useAuth } from "@/hooks/useAuth";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { LanguageChooserCard } from "@/components/language/LanguageRows";
import { FirstLanguage } from "@/components/language/FirstLanguage";
import { useAutoLanguageFailed } from "@/components/language/AutoLearningLanguage";
import { getLegacySupabase, getSupabase } from "@/integrations/supabase/lazy";
import { openWelcome } from "@/lib/auth-dialog";
import { useActiveLanguage } from "@/lib/language-scope";
import { useStudyOverview } from "@/lib/use-review";
import { pathTitleIn } from "@/lib/path-titles-en";
import {
  dayPart,
  firstName,
  lessonsDone,
  nextExam,
  nextLesson,
  pathLevels,
  tasksWaiting,
  type DayPart,
  type ExamLite,
} from "@/lib/learn-home";
import { LearnPage, LearnSide } from "./LearnHomeView";

const TASKS_KEY = "rita_todo_tasks";

/** The learner's own clock and to-do list: known in the browser only, so they come after the first paint. */
function useToday(signedIn: boolean) {
  const [now, setNow] = useState<{ date: Date; part: DayPart; tasks: number } | null>(null);
  useEffect(() => {
    const read = () => {
      const date = new Date();
      const two = (n: number) => String(n).padStart(2, "0");
      const today = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
      let tasks = 0;
      try {
        const saved = signedIn ? window.localStorage.getItem(TASKS_KEY) : null;
        if (saved) tasks = tasksWaiting(JSON.parse(saved), today);
      } catch {
        /* an unreadable list only leaves its count out */
      }
      setNow({ date, part: dayPart(date.getHours()), tasks });
    };
    read();
    window.addEventListener("rita-cloud-sync", read); // the account's saved list arrived
    return () => window.removeEventListener("rita-cloud-sync", read);
  }, [signedIn]);
  return now;
}

/** The exam calendar's own list (same key, so the two pages share one read). */
function useExams(signedIn: boolean) {
  return useQuery({
    queryKey: ["study-exams"],
    enabled: signedIn,
    staleTime: 60_000,
    queryFn: async () => {
      const supabase = await getLegacySupabase();
      const { data, error } = await supabase
        .from("study_exams")
        .select("id,title,starts_at")
        .order("starts_at");
      if (error) throw error;
      return (data ?? []) as (ExamLite & { id: string })[];
    },
  }).data;
}

/** /learn: the room you come back to. Every place in Uzywa is one tap away on one screen. */
export function LearnHome() {
  const { i18n } = useTranslation();
  const lang = (i18n.language ?? "").startsWith("ar") ? "ar" : "en";
  const navigate = useNavigate();
  const { user, profile, loading } = useAuth();
  const signedIn = Boolean(user);
  const overview = useStudyOverview();
  const lessons = useLessonPath(signedIn).lessons;
  const learning = useLearningLanguage();
  const { code: reader } = useLearnerLanguage();
  const course = useActiveLanguage();
  // A new account gets its learning language quietly; the chooser only shows if that failed.
  const autoFailed = useAutoLanguageFailed();
  const today = useToday(signedIn);
  const exams = useExams(signedIn);
  const path = lessonsDone(lessons);
  const next = nextLesson(lessons);
  const levels = pathLevels(lessons);

  async function logOut() {
    await (await getSupabase()).auth.signOut();
    navigate({ to: "/" });
  }

  return (
    <div className="edith-premium edith-light rh-learn-home lh" dir={lang === "ar" ? "rtl" : "ltr"}>
      <LearnSide
        lang={lang}
        member={loading ? null : signedIn}
        part={today?.part ?? null}
        onLogOut={() => void logOut()}
        onSignIn={() => openWelcome("/learn")}
      />
      <div className="lh-room">
        <SiteHeader />
        <LearnPage
          lang={lang}
          member={loading ? null : signedIn}
          name={firstName(profile?.full_name, profile?.username)}
          part={today?.part ?? null}
          due={overview.data?.due ?? 0}
          tasks={today?.tasks ?? 0}
          exam={today ? nextExam(exams, today.date) : null}
          lesson={
            path.total > 0
              ? {
                  ...path,
                  title: next ? pathTitleIn(next.title, reader, course, null) : null,
                  level: next?.level ?? null,
                  levels,
                }
              : null
          }
          notice={
            user && learning.ready && learning.code === null && autoFailed ? (
              <LanguageChooserCard />
            ) : null
          }
        />
        <FirstLanguage />
      </div>
    </div>
  );
}
