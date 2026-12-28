import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { LanguageGate } from "@/components/language/LanguageGate";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { LessonIntro } from "@/components/rita-study/LessonIntro";
import { StudyPage } from "@/components/rita-study/StudyPage";
import { useAuth } from "@/hooks/useAuth";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useSiteTranslation } from "@/hooks/useSiteTranslation";
import { forgetLesson, knownLesson, loadLesson } from "@/lib/study/lesson-entry";
import type { StudyPageResult } from "@/lib/study/study.functions";
import { uiText } from "@/lib/ui-language";

type Ui = "en" | "ar";
const text = (ui: Ui, en: string, ar: string) => (ui === "ar" ? ar : en);

type StudySearch = { lesson?: string; preview?: boolean };

export const Route = createFileRoute("/rita-study")({
  // The tab's title in the site's language: the root's bootstrap says which (cookie «ysmu-lang»).
  head: ({ matches }) => {
    const site = matches[0]?.loaderData as { language?: string } | undefined;
    const title = site?.language === "ar" ? "دراسة تفاعلية — Uzywa" : "Interactive study — Uzywa";
    return { meta: [{ title }, { name: "robots", content: "noindex" }] };
  },
  validateSearch: (search: Record<string, unknown>): StudySearch => {
    const lesson = typeof search.lesson === "string" ? search.lesson.trim() : "";
    // preview=1 is an admin's "preview as a learner": checked on the server, nothing is saved.
    const preview = search.preview === "1" || search.preview === "true" || search.preview === true;
    return {
      ...(/^[0-9a-f-]{36}$/i.test(lesson) ? { lesson } : {}),
      ...(preview ? { preview: true } : {}),
    };
  },
  component: () => (
    <LanguageGate>
      <RitaStudyRoute />
    </LanguageGate>
  ),
});

/** How long the lesson may take to arrive before the intro offers to try again. */
const SLOW_MS = 12_000;

function RitaStudyRoute() {
  const { lesson, preview } = Route.useSearch();
  const navigate = useNavigate();
  const ui = useUiLanguage();
  const { user, loading } = useAuth();
  const [result, setResult] = useState<StudyPageResult | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // The entering intro plays over the page while the lesson loads, then leaves. The page itself is
  // built only once the intro's word is drawn (building it is heavy and would stall the drawing),
  // and the intro leaves once the page says its guide is drawn.
  const [introDone, setIntroDone] = useState(false);
  const [introDrawn, setIntroDrawn] = useState(false);
  const [pageReady, setPageReady] = useState(false);
  const finishIntro = useCallback(() => setIntroDone(true), []);
  const drawn = useCallback(() => setIntroDrawn(true), []);
  const ready = useCallback(() => setPageReady(true), []);
  // The page in the learner's own language is asked for beside the lesson itself (StudyPage reads
  // the same answer). English readers mostly have a written copy: StudyPage asks when it has none.
  const { value: learner, code } = useLearnerLanguage();
  useSiteTranslation("guide", lesson ?? "", {
    preview,
    enabled: Boolean(lesson && user) && code !== "en",
  });
  const retry = useCallback(() => {
    if (lesson) forgetLesson(lesson, Boolean(preview));
    setError("");
    setAttempt((value) => value + 1);
  }, [lesson, preview]);

  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/login" });
  }, [loading, navigate, user]);

  // The lesson loads straight away (the request carries the session saved in this browser), or is
  // already on its way from the tap in the lessons list. It never waits forever: after SLOW_MS the
  // intro says so and offers to try again.
  useEffect(() => {
    if (!lesson) return;
    let live = true;
    const slow = window.setTimeout(() => {
      if (live)
        setError(
          uiText(
            "The lesson is taking a long time to load. Check your connection and try again.",
            "الدرس طوّل بالتحميل. تأكد من النت وجرّب كمان مرة.",
          ),
        );
    }, SLOW_MS);
    loadLesson(lesson, Boolean(preview))
      .then((value) => {
        if (!live) return;
        window.clearTimeout(slow);
        setError("");
        // A lesson that opens as the current lesson (switch off, no guide yet...) goes there.
        if (value.status === "classic") {
          void navigate({
            to: "/rita-live",
            search: { lesson, ...(preview ? { preview: true } : {}) },
            replace: true,
          });
          return;
        }
        setResult(value);
      })
      .catch((cause) => {
        if (!live) return;
        window.clearTimeout(slow);
        setError(
          cause instanceof Error
            ? cause.message
            : uiText("Couldn't open the lesson.", "تعذّر فتح الدرس."),
        );
      });
    return () => {
      live = false;
      window.clearTimeout(slow);
    };
  }, [attempt, lesson, navigate, preview]);

  if (!lesson) {
    return (
      <main
        className="edith-premium flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center"
        dir={ui === "ar" ? "rtl" : "ltr"}
      >
        <p className="text-[17px] font-semibold">
          {text(ui, "This lesson isn't available.", "هاد الدرس مش متاح.")}
        </p>
        <Link to="/rita-lessons" className="rita-btn rita-btn-primary">
          {text(ui, "Back to the lessons", "رجوع للدروس")}
        </Link>
      </main>
    );
  }
  const data = result?.status === "study" ? result.data : null;
  // Signed out: the sign-in page takes over, so no error flashes on the intro first.
  const failed =
    !user && !loading
      ? ""
      : error ||
        (result?.status === "unavailable"
          ? text(ui, "This lesson isn't available.", "هاد الدرس مش متاح.")
          : "");
  const known = knownLesson(lesson);
  // The Arabic title under the lesson's own is for Arabic readers.
  const titleAr = (ar: string) => (learner === "ar" ? ar : "");
  const shown = data
    ? {
        title: data.lesson.title,
        titleAr: titleAr(data.lesson.title_ar),
        sections: data.guide.content.sections.length,
      }
    : known
      ? { title: known.title, titleAr: titleAr(known.titleAr), sections: 0 }
      : null;
  return (
    <>
      {data && (introDrawn || introDone) && (
        <StudyPage key={`${lesson}:${preview ? 1 : 0}`} data={data} onReady={ready} />
      )}
      {!introDone && (
        <LessonIntro
          error={failed}
          lesson={shown}
          loaded={Boolean(data)}
          pageReady={pageReady}
          onDrawn={drawn}
          onRetry={error && !result ? retry : undefined}
          onDone={finishIntro}
        />
      )}
    </>
  );
}
