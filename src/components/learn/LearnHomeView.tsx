import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { DayPart } from "@/lib/learn-home";
import { TOOLS } from "@/lib/site-tools";
import { DeckLines, LevelLines, VoiceLines } from "./LearnLines";
import { LearnStack, type Sheet } from "./LearnStack";
import "./learn-home.css";

type Lang = "en" | "ar";
type Bi = { en: string; ar: string };

type Exam = { title: string; days: number };
type Lesson = {
  done: number;
  total: number;
  title: string | null;
  level: string | null;
  /** The path's levels, in order. */
  levels: string[];
};
/** Flashcards due now, tasks waiting for today, the nearest exam. */
type Waiting = { due: number; tasks: number; exam: Exam | null };

/** The places that are pages of their own, not study tools (those are in site-tools.ts). */
const PAGES: Record<string, string> = {
  "rita-conversations": "/rita-conversations",
  "rita-lessons": "/rita-lessons",
  games: "/games",
};
/** Where a place is, and the line that says what it is for. */
function placeOf(key: string) {
  const tool = TOOLS.find((one) => one.key === key);
  return { to: PAGES[key] ?? tool!.to, params: tool?.params as never, line: tool?.line };
}

/* ---- The menu: every place to learn ---------------------------------------------------------------- */

const PLACES: { key: string; name: Bi }[][] = [
  [
    { key: "rita-conversations", name: { en: "Free talk", ar: "محادثة حرة" } },
    { key: "rita-lessons", name: { en: "Lessons", ar: "الدروس" } },
  ],
  [
    { key: "flashcards", name: { en: "Flashcards", ar: "بطاقاتي" } },
    { key: "shadowing", name: { en: "Shadowing", ar: "شادوينق" } },
    { key: "lecture-lab", name: { en: "Lecture Lab", ar: "المحاضرات" } },
    { key: "todo", name: { en: "To-do list", ar: "المهام" } },
    { key: "exams", name: { en: "Exams", ar: "الامتحانات" } },
    { key: "games", name: { en: "Games", ar: "الألعاب" } },
  ],
  [
    { key: "shared-decks", name: { en: "Shared cards", ar: "كروت مشتركة" } },
    { key: "spaces", name: { en: "Classrooms", ar: "الصفوف" } },
  ],
];

/** How far an exam is, as short as the menu needs it. */
function shortDay(days: number, lang: Lang): string {
  if (lang === "ar") {
    if (days === 0) return "اليوم";
    if (days === 1) return "بكرا";
    if (days === 2) return "يومين";
    return `${days} ${days <= 10 ? "أيام" : "يوم"}`;
  }
  if (days === 0) return "today";
  return days === 1 ? "1 day" : `${days} days`;
}

export function LearnMenu({ lang, due, tasks, exam }: { lang: Lang } & Waiting) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  /** What waits in a place: the little number, and the same in words for a screen reader. */
  const live: Record<string, [string, string] | null> = {
    flashcards:
      due > 0 ? [due > 999 ? "999+" : String(due), t(`${due} due`, `${due} مستحقة`)] : null,
    todo: tasks > 0 ? [String(tasks), t(`${tasks} for today`, `${tasks} لليوم`)] : null,
    exams: exam ? [shortDay(exam.days, lang), `${exam.title}, ${shortDay(exam.days, lang)}`] : null,
  };
  return (
    <nav className="lh-menu" aria-label={t("Places to learn", "أماكن التعلّم")}>
      {PLACES.map((group) => (
        <ul key={group[0].key}>
          {group.map((place) => {
            const { to, params, line } = placeOf(place.key);
            const waiting = live[place.key];
            return (
              <li key={place.key}>
                <Link to={to} params={params} data-learn-row={place.key} title={line?.[lang]}>
                  <span className="lh-name">{place.name[lang]}</span>
                  {waiting ? (
                    <span className="lh-count" aria-label={waiting[1]}>
                      {waiting[0]}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}

/* ---- What to do now: sheets, one behind another ------------------------------------------------------ */

const HELLO: Record<DayPart, Bi> = {
  morning: { en: "Good morning", ar: "صباح الخير" },
  afternoon: { en: "Good afternoon", ar: "مساء الخير" },
  evening: { en: "Good evening", ar: "مساء الخير" },
  night: { en: "Good evening", ar: "مساء الخير" },
};

/** When an exam is, in words. */
function examDay(days: number, lang: Lang): string {
  if (lang === "ar") {
    if (days === 0) return "اليوم";
    if (days === 1) return "بكرا";
    if (days === 2) return "بعد يومين";
    return `بعد ${days} ${days <= 10 ? "أيام" : "يوم"}`;
  }
  if (days === 0) return "today";
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

export type LearnPageProps = {
  lang: Lang;
  member: boolean | null;
  name: string;
  part: DayPart | null;
  lesson: Lesson | null;
  notice?: ReactNode;
} & Waiting;

export function LearnPage(props: LearnPageProps) {
  const { lang, member, name, part, lesson, notice } = props;
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const sheets = [
    {
      id: "talk",
      name: t("Free talk", "محادثة حرة"),
      head: <Hello lang={lang} member={member} name={name} part={part} />,
      body: (front: boolean) => (
        <>
          <VoiceLines live={front} />
          <Words
            title={
              lang === "ar" ? (
                <>
                  احكي مع
                  <br />
                  يوزيوا.
                </>
              ) : (
                <>
                  Talk with
                  <br />
                  Uzywa.
                </>
              )
            }
            go={t("Start talking", "ابدأ الحديث")}
            tool="rita-conversations"
          />
        </>
      ),
    },
    lessonSheet(lang, lesson),
    todaySheet(lang, props),
  ].filter((sheet): sheet is Sheet => Boolean(sheet));
  return (
    <main className="lh-main">
      {notice ? <div className="lh-notice">{notice}</div> : null}
      <LearnStack sheets={sheets} label={t("What to do now", "شو تعمل هسا")} />
    </main>
  );
}

/** A member is greeted by name; a visitor reads what the page is for. Nothing flashes in between. */
function Hello({
  lang,
  member,
  name,
  part,
}: Pick<LearnPageProps, "lang" | "member" | "name" | "part">) {
  const hello = member && part ? HELLO[part][lang] : null;
  return (
    <h1 className="lh-h1" data-shown={hello || member === false ? "" : undefined}>
      {hello ? (
        <>
          {hello}
          {name ? (
            <>
              {lang === "ar" ? "،" : ","} <bdi>{name}</bdi>
            </>
          ) : null}
          .
        </>
      ) : lang === "ar" ? (
        "احكي، تعلّم، وتدرّب."
      ) : (
        "Talk, learn and practise."
      )}
    </h1>
  );
}

/** The few words on a sheet: what it is, large, and one button. The whole sheet can be pressed. */
function Words({
  title,
  note,
  go,
  tool,
  size,
}: {
  title: ReactNode;
  note?: string;
  go: string;
  tool: string;
  size?: "long" | "longer";
}) {
  const { to, params } = placeOf(tool);
  return (
    <div className="lh-words">
      <h2 className="lh-title" data-size={size} dir="auto">
        {title}
      </h2>
      <p className="lh-foot">
        <Link to={to} params={params} className="lh-go">
          {go}
          <ArrowRight size={19} strokeWidth={2.2} aria-hidden="true" className="lh-turn" />
        </Link>
        {note ? <span className="lh-note">{note}</span> : null}
      </p>
    </div>
  );
}

function lessonSheet(lang: Lang, lesson: Lesson | null): Sheet {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const title = lesson?.title ?? t("Short lessons with clear goals.", "دروس قصيرة بأهداف واضحة.");
  const levels = lesson && lesson.levels.length > 1 ? lesson.levels : ["A1", "A2", "B1", "B2"];
  return {
    id: "lesson",
    name: lesson?.title ?? t("Lessons", "الدروس"),
    fact: lesson?.title ? t("Next lesson", "درسك الجاي") : null,
    head: <p className="lh-head">{lesson?.title ? t("Next lesson", "درسك الجاي") : null}</p>,
    body: () => (
      <>
        <LevelLines levels={levels} level={lesson?.level ?? null} rtl={lang === "ar"} />
        <Words
          title={title}
          size={title.length > 60 ? "longer" : title.length > 16 ? "long" : undefined}
          note={
            lesson
              ? t(
                  `${lesson.done} of ${lesson.total} done`,
                  `أنهيت ${lesson.done} من ${lesson.total}`,
                )
              : undefined
          }
          go={lesson && lesson.done > 0 ? t("Continue", "كمّل") : t("Start", "ابدأ")}
          tool="rita-lessons"
        />
      </>
    ),
  };
}

/** The one thing that waits today: cards to review, else today's tasks, else the nearest exam. */
function todaySheet(lang: Lang, { due, tasks, exam }: Waiting): Sheet | null {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const sheet = (
    name: string,
    fact: string,
    title: ReactNode,
    go: string,
    tool: string,
  ): Sheet => ({
    id: "today",
    name,
    fact,
    head: <p className="lh-head">{t("Waiting today", "بستناك اليوم")}</p>,
    body: () => (
      <>
        <DeckLines rtl={lang === "ar"} />
        <Words title={title} go={go} tool={tool} size={tool === "exams" ? "long" : undefined} />
      </>
    ),
  });
  const two = (first: string, second: string) => (
    <>
      {first}
      <br />
      {second}
    </>
  );
  if (due > 0)
    return sheet(
      t("Flashcards", "بطاقاتي"),
      t(`${due} due`, `${due} مستحقة`),
      lang === "ar"
        ? two(`${due} بطاقة`, "للمراجعة.")
        : two(`${due} ${due === 1 ? "card" : "cards"}`, "to review."),
      t("Review", "راجع"),
      "flashcards",
    );
  if (tasks > 0)
    return sheet(
      t("To-do list", "المهام"),
      t(`${tasks} for today`, `${tasks} لليوم`),
      lang === "ar"
        ? two(`${tasks} مهام`, "لليوم.")
        : two(`${tasks} ${tasks === 1 ? "task" : "tasks"}`, "for today."),
      t("Open", "افتح"),
      "todo",
    );
  if (exam)
    return sheet(
      t("Exams", "الامتحانات"),
      examDay(exam.days, lang),
      two(exam.title, `${examDay(exam.days, lang)}.`),
      t("Open", "افتح"),
      "exams",
    );
  return null;
}
