import { useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Compass,
  Gamepad2,
  LayoutGrid,
  Library,
  LogIn,
  LogOut,
  Newspaper,
  Settings,
  Tag,
} from "lucide-react";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { BRAND_NAME } from "@/lib/brand";
import { openUzywaTour } from "@/lib/uzywa-tour";
import type { DayPart } from "@/lib/learn-home";
import { TOOLS } from "@/lib/site-tools";
import "./learn-home.css";

type Lang = "en" | "ar";
export type Bi = { en: string; ar: string };

/** The height of a scene's drawing, in its own pixels; each is 128 wide and kept at four times its size. */
const TALL: Record<string, number> = {
  talk: 138,
  steps: 154,
  garden: 132,
  reading: 118,
  night: 144,
};

/** One of Emith's small pixel scenes, drawn for this page: one for each place. */
function Scene({ name }: { name: string }) {
  return (
    <img
      src={`/media/learn/${name}.webp`}
      alt=""
      aria-hidden="true"
      className="lh-scene"
      width={128}
      height={TALL[name] ?? 130}
      decoding="async"
      draggable={false}
    />
  );
}

/* ---- The side bar (from 1024px; below that the site's own top bar does its work) ---------------- */

/** What Emith is up to at this hour, sitting on the side bar's line. */
const AT_HOME: Record<DayPart, string> = {
  morning: "garden",
  afternoon: "reading",
  evening: "reading",
  night: "night",
};

export function LearnSide({
  lang,
  member,
  part,
  onLogOut,
  onSignIn,
}: {
  lang: Lang;
  /** Signed in or not; null while that is not known yet. */
  member: boolean | null;
  part: DayPart | null;
  onLogOut: () => void;
  onSignIn: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  return (
    <aside className="lh-side">
      <Link to="/" aria-label={`${BRAND_NAME} home`} className="lh-logo">
        <UzyraWordmark size={17} />
      </Link>
      <nav className="lh-nav" aria-label={t("Uzywa", "يوزيوا")}>
        <Link to="/learn" aria-current="page">
          <LayoutGrid size={19} aria-hidden="true" />
          {t("Start learning", "ابدأ التعلّم")}
        </Link>
        <Link to="/games">
          <Gamepad2 size={19} aria-hidden="true" />
          {t("Games", "الألعاب")}
        </Link>
        <Link to="/books">
          <Library size={19} aria-hidden="true" />
          {t("Library", "المكتبة")}
        </Link>
        <Link to="/blog">
          <Newspaper size={19} aria-hidden="true" />
          {t("Blog", "المدونة")}
        </Link>
        <Link to="/pricing">
          <Tag size={19} aria-hidden="true" />
          {t("Pricing", "الأسعار")}
        </Link>
      </nav>
      <div className="lh-perch" aria-hidden="true">
        {part ? <Scene name={AT_HOME[part]} /> : null}
      </div>
      <nav className="lh-nav lh-nav-end" aria-label={t("Account", "الحساب")}>
        <button type="button" onClick={openUzywaTour}>
          <Compass size={19} aria-hidden="true" />
          {t("Tour of Uzywa", "جولة بيوزيوا")}
        </button>
        {member ? (
          <>
            <Link to="/settings" search={{ section: "account" }}>
              <Settings size={19} aria-hidden="true" />
              {t("Settings", "الإعدادات")}
            </Link>
            <button type="button" onClick={onLogOut}>
              <LogOut size={19} aria-hidden="true" className="lh-turn" />
              {t("Log out", "تسجيل الخروج")}
            </button>
          </>
        ) : null}
        {member === false ? (
          <button type="button" onClick={onSignIn}>
            <LogIn size={19} aria-hidden="true" className="lh-turn" />
            {t("Sign in", "سجّل الدخول")}
          </button>
        ) : null}
      </nav>
    </aside>
  );
}

/* ---- The page -------------------------------------------------------------------------------------- */

const HELLO: Record<DayPart, Bi> = {
  morning: { en: "Good morning", ar: "صباح الخير" },
  afternoon: { en: "Good afternoon", ar: "مساء الخير" },
  evening: { en: "Good evening", ar: "مساء الخير" },
  night: { en: "Good evening", ar: "مساء الخير" },
};

type Exam = { title: string; days: number };
type Lesson = { done: number; total: number; title: string | null; level: string | null };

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

/** The seven places around the two Uzywa cards: their names and lines are short, to be read at a glance. */
const PLACES: { key: string; group: "study" | "together"; scene: string; name: Bi; line: Bi }[] = [
  {
    key: "flashcards",
    group: "study",
    scene: "cards",
    name: { en: "Flashcards", ar: "بطاقاتي" },
    line: { en: "Your own words", ar: "كلماتك إنت" },
  },
  {
    key: "shadowing",
    group: "study",
    scene: "shadow",
    name: { en: "Shadowing", ar: "شادوينق" },
    line: { en: "Say it out loud", ar: "احكيها بصوتك" },
  },
  {
    key: "lecture-lab",
    group: "study",
    scene: "lab",
    name: { en: "Lecture Lab", ar: "المحاضرات" },
    line: { en: "Lectures into questions", ar: "محاضرتك بتصير أسئلة" },
  },
  {
    key: "todo",
    group: "study",
    scene: "todo",
    name: { en: "To-do list", ar: "المهام" },
    line: { en: "Plan your day", ar: "رتّب يومك" },
  },
  {
    key: "exams",
    group: "study",
    scene: "exam",
    name: { en: "Exams", ar: "الامتحانات" },
    line: { en: "See what is next", ar: "شوف شو الجاي" },
  },
  {
    key: "shared-decks",
    group: "together",
    scene: "share",
    name: { en: "Shared cards", ar: "كروت مشتركة" },
    line: { en: "Swap with others", ar: "انشر وخذ من غيرك" },
  },
  {
    key: "spaces",
    group: "together",
    scene: "group",
    name: { en: "Classrooms", ar: "الصفوف" },
    line: { en: "Study with a group", ar: "ادرس مع مجموعة" },
  },
];

export type LearnPageProps = {
  lang: Lang;
  member: boolean | null;
  name: string;
  part: DayPart | null;
  /** Flashcards due now, tasks waiting for today, the nearest exam and the lesson path. */
  due: number;
  tasks: number;
  exam: Exam | null;
  lesson: Lesson | null;
  notice?: ReactNode;
};

export function LearnPage(props: LearnPageProps) {
  const { lang, member, name, part, due, tasks, exam, lesson, notice } = props;
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  // What waits in a place, when something does; otherwise its line says what the place is for.
  const live: Record<string, ReactNode> = {
    flashcards: due > 0 ? t(`${due} due`, `${due} مستحقة`) : null,
    todo: tasks > 0 ? t(`${tasks} for today`, `${tasks} لليوم`) : null,
    exams: exam ? (
      <span className="lh-exam">
        <bdi>{exam.title}</bdi> <span>{examDay(exam.days, lang)}</span>
      </span>
    ) : null,
  };
  const row = (group: "study" | "together") => (
    <ul className="lh-row" data-group={group}>
      {PLACES.filter((place) => place.group === group).map((place) => {
        const tool = TOOLS.find((one) => one.key === place.key)!;
        const waiting = live[place.key];
        return (
          <li key={place.key}>
            <Link
              to={tool.to}
              params={tool.params as never}
              data-learn-row={place.key}
              title={tool.line[lang]}
              className="lh-place"
            >
              <span className="lh-pic">
                <Scene name={place.scene} />
              </span>
              <span className="lh-words">
                <span className="lh-name">{place.name[lang]}</span>
                <span className="lh-line" data-live={waiting ? "" : undefined}>
                  {waiting || place.line[lang]}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <main className="lh-main">
      <Hello lang={lang} member={member} name={name} part={part} />
      {notice ? <div className="lh-notice">{notice}</div> : null}
      <section aria-label={t("Talk to Uzywa", "تحدث مع يوزيوا")} id="rita" className="lh-uzywa">
        <TalkCard lang={lang} />
        <LessonCard lang={lang} lesson={lesson} />
      </section>
      <div className="lh-places">
        <section aria-labelledby="lh-study" id="study">
          <h2 id="lh-study" className="lh-h2">
            {t("My study space", "مساحتي الدراسية")}
          </h2>
          {row("study")}
        </section>
        <section aria-labelledby="lh-together" id="together">
          <h2 id="lh-together" className="lh-h2">
            {t("Together", "مع غيري")}
          </h2>
          {row("together")}
        </section>
      </div>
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
  const comma = lang === "ar" ? "،" : ",";
  if (member && part) {
    const hello = HELLO[part][lang];
    return (
      <h1 className="lh-h1" data-shown="">
        {name ? (
          <>
            {hello}
            {comma} <bdi>{name}.</bdi>
          </>
        ) : (
          `${hello}.`
        )}
      </h1>
    );
  }
  return (
    <h1 className="lh-h1" data-shown={member === false ? "" : undefined}>
      {lang === "ar" ? "احكي، تعلّم، وتدرّب." : "Talk, learn and practise."}
    </h1>
  );
}

function TalkCard({ lang }: { lang: Lang }) {
  const levels = useRef({ input: 0, output: 0 });
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  return (
    <Link to="/rita-conversations" data-learn-row="rita-conversations" className="lh-talk">
      <span className="lh-card-words">
        <span className="lh-title" role="heading" aria-level={2}>
          {t("Free talk with Uzywa", "محادثة حرة مع يوزيوا")}
        </span>
        <span className="lh-say">
          {t(
            "Talk about anything. Uzywa answers out loud and corrects you gently.",
            "احكي عن أي شي. يوزيوا بترد بصوتها وبتصحح لك بلطف.",
          )}
        </span>
        <span className="lh-btn">
          {t("Start talking", "ابدأ الحديث")}
          <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" className="lh-turn" />
        </span>
      </span>
      <span className="lh-pair" aria-hidden="true">
        <Scene name="talk" />
        <span className="lh-cube">
          <RitaCube levelsRef={levels} mode="idle" label="" />
        </span>
      </span>
    </Link>
  );
}

function LessonCard({ lang, lesson }: { lang: Lang; lesson: Lesson | null }) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const begun = Boolean(lesson && lesson.done > 0);
  return (
    <Link to="/rita-lessons" data-learn-row="rita-lessons" className="lh-lesson">
      <span className="lh-card-words">
        <span className="lh-title" role="heading" aria-level={2}>
          {t("Lessons", "الدروس")}
        </span>
        <span className="lh-say" dir="auto">
          {lesson?.title ?? t("Short lessons with clear goals.", "دروس قصيرة بأهداف واضحة.")}
        </span>
        {lesson ? (
          <span className="lh-path">
            <span className="lh-bar" aria-hidden="true">
              <i style={{ inlineSize: `${(100 * lesson.done) / lesson.total}%` }} />
            </span>
            <span>
              {lesson.level ? <b dir="ltr">{lesson.level}</b> : null}
              <bdi>
                {t(
                  `${lesson.done} of ${lesson.total} done`,
                  `${lesson.done} من ${lesson.total} منجزة`,
                )}
              </bdi>
            </span>
          </span>
        ) : null}
        <span className="lh-btn lh-btn-quiet">
          {begun ? t("Continue", "كمّل") : t("Start", "ابدأ")}
          <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" className="lh-turn" />
        </span>
      </span>
      <Scene name="steps" />
    </Link>
  );
}
