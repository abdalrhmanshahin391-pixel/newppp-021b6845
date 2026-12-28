import { Link } from "@tanstack/react-router";
import { Check, Loader2, MessageCircleQuestion, Play, RotateCcw } from "lucide-react";
import type { LessonStep } from "@/lib/rita-lesson-engine";
import { ChatText } from "@/components/rita/ChatText";
import { LessonStars } from "./LessonArt";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { LessonRunHandle } from "./useLessonRun";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { explainTexts, wanted } from "./seen-texts";
import { taughtOf } from "@/lib/translate/units";
import { LessonCardSave } from "./LessonCardSave";
import { ArmenianSounds, SoundLine, SoundSwitch, useArmenianSound } from "./ArmenianSound";
import { armenianText } from "@/lib/armenian";
import { talkLessonCards, type LessonCard, type SeenLessonPart } from "@/lib/lesson-cards";

type PickText = <T>(ar: T, en: T) => T;

/**
 * The lesson inside the conversation: what is being taught now, as a card in the chat. The intro,
 * the explanation of each part (rule, table, examples) and the end of the lesson live here; the
 * questions open in the exercise window. Every button sends one event to the lesson engine, which
 * decides what comes next.
 */
export function LessonFlow({
  run,
  callActive,
  nextLessonId,
}: {
  run: LessonRunHandle;
  callActive: boolean;
  nextLessonId: string | null;
}) {
  const { t, value: learner } = useLearnerLanguage();
  const view = run.view;
  const step = run.step;
  const cards = useSeenLessonCards(run);
  const armenian = useArmenianSound(view?.title);
  if (!view || !step) return null;
  const english = learner === "en";
  const { texts } = run;
  const intro = texts.say(view.intro_ar, view.intro_en);
  const summary = texts.say(step.summary?.summary_ar, step.summary?.summary_en);
  return (
    <section
      dir={t("rtl", "ltr")}
      className="flex flex-col gap-4"
      aria-label={t("الدرس", "Lesson")}
    >
      {armenianText(view.title ?? "") && (
        <div className="flex">
          <SoundSwitch
            on={armenian.on}
            onToggle={armenian.toggle}
            label={t("اللفظ", "Sound")}
            hint={t("الكلمات بحروف لاتينية", "The words in Latin letters")}
          />
        </div>
      )}
      <SectionTrail step={step} />
      {step.offer_end && <OfferEnd run={run} />}
      {step.phase === "intro" && (
        <article className="rita-lesson-card">
          <p className="text-[13px] font-semibold text-[var(--pp-accent-text)]">
            {t("درس اليوم", "Today's lesson")}
          </p>
          <h2 className="mt-1 text-[24px] font-bold leading-tight">
            {english ? view.title || view.title_ar : view.title_ar || view.title}
          </h2>
          {!english && view.title_ar && view.title && (
            <p className="text-[15px] font-semibold text-[var(--pp-muted)]">
              <bdi dir="ltr">{view.title}</bdi>
            </p>
          )}
          {texts.waiting(wanted(texts.code, view.intro_ar, view.intro_en)) ? (
            <TextSkeleton />
          ) : (
            intro && <ChatText text={intro} className="mt-3 text-[16px] leading-relaxed" />
          )}
          <p className="mt-2 text-[14px] text-[var(--pp-muted)]">
            {t(
              `حوالي ${view.estimated_minutes} دقيقة · ${partsLabel(view.section_count, t)}، وبعد كل شرح تمارين قصيرة`,
              `About ${view.estimated_minutes} minutes · ${partsLabel(view.section_count, t)}, with short practice after each explanation`,
            )}
          </p>
          <PrimaryAction
            run={run}
            label={t("ابدأ الدرس", "Start the lesson")}
            event="ready"
            icon={<Play size={16} />}
          />
        </article>
      )}
      {step.phase === "explain" && (
        <ArmenianSounds on={armenian.on && view.language === "hy"}>
          <ExplainCard step={step} run={run} callActive={callActive} />
        </ArmenianSounds>
      )}
      {(step.phase === "guided" ||
        step.phase === "practice" ||
        step.phase === "remediation" ||
        step.phase === "section_result") &&
        !step.paused && (
          <p className="rita-lesson-note" role="status">
            {t(
              "التمرين مفتوح فوق. جاوب هناك، وبترجع هون بعد ما يخلص الجزء.",
              "The practice is open above. Answer there, and you'll come back here when the part is done.",
            )}
          </p>
        )}
      {step.phase === "wrap" && step.summary && (
        <article className="rita-lesson-card">
          <p className="text-[13px] font-semibold text-[var(--pp-accent-text)]">
            {t("ملخص الدرس", "Lesson summary")}
          </p>
          {texts.waiting(explainTexts(texts.code, step)) ? (
            <TextSkeleton />
          ) : (
            <ChatText text={summary} className="mt-2 text-[17px] leading-relaxed" />
          )}
          {!english && step.summary.summary_en && (
            <p className="mt-1 text-[15px] text-[var(--pp-muted)]" dir="ltr">
              {step.summary.summary_en}
            </p>
          )}
          <PrimaryAction
            run={run}
            label={t("خلصنا الدرس", "Finish the lesson")}
            event="ready"
            icon={<Check size={16} />}
          />
        </article>
      )}
      {step.phase === "done" && (
        <DoneCard run={run} step={step} nextLessonId={nextLessonId} cards={cards} />
      )}
      {run.failed && !exerciseShowing(step) && (
        <div role="alert" className="rita-ex-alert">
          <span>
            {t("ما وصل طلبك. جرّب كمان مرة.", "Your request didn't get through. Try again.")}
          </span>
          <button
            type="button"
            className="rita-btn rita-btn-soft rita-btn-sm gap-1.5"
            onClick={() => void run.retry()}
          >
            <RotateCcw size={15} aria-hidden="true" />
            {t("أعد الإرسال", "Send again")}
          </button>
        </div>
      )}
    </section>
  );
}

function exerciseShowing(step: LessonStep) {
  return (
    ["guided", "practice", "remediation", "section_result"].includes(step.phase) && !step.paused
  );
}

/** The place of an explanation while it is put in the learner's language. */
function TextSkeleton() {
  const line = "block h-5 animate-pulse rounded bg-[var(--pp-grey)] motion-reduce:animate-none";
  return (
    <span className="mt-3 flex flex-col gap-2" role="status">
      <span className="sr-only">Loading</span>
      <span className={`${line} w-full`} />
      <span className={`${line} w-4/5`} />
    </span>
  );
}

function partsLabel(count: number, t: PickText) {
  if (count === 1) return t("جزء واحد", "one part");
  if (count === 2) return t("جزئين", "two parts");
  return t(`${count} أجزاء`, `${count} parts`);
}

function PrimaryAction({
  run,
  label,
  event,
  icon,
}: {
  run: LessonRunHandle;
  label: string;
  event: "ready" | "no_question";
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      className="rita-btn rita-btn-primary mt-4 gap-2"
      disabled={run.busy}
      onClick={() => void run.send({ type: event })}
    >
      {run.busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : icon}
      {label}
    </button>
  );
}

/** Finished parts, one quiet line each, so the learner sees how far they are. */
function SectionTrail({ step }: { step: LessonStep }) {
  if (!step.section || step.section.index === 0) return null;
  const done = step.section.index;
  const count = step.section.count;
  return (
    <p className="text-[14px] font-semibold text-[var(--pp-muted)]">
      <Check size={14} className="inline align-[-2px]" aria-hidden="true" />{" "}
      <TrailText done={done} count={count} />
    </p>
  );
}

function ExplainCard({
  step,
  run,
  callActive,
}: {
  step: LessonStep;
  run: LessonRunHandle;
  callActive: boolean;
}) {
  const [asked, setAsked] = useState(false);
  const { t, value: learner } = useLearnerLanguage();
  const english = learner === "en";
  const { texts } = run;
  const explain = step.explain;
  const section = step.section;
  if (!explain || !section) return null;
  const waiting = texts.waiting(explainTexts(texts.code, step));
  return (
    <article className="rita-lesson-card" aria-labelledby="lesson-explain-title">
      <p className="text-[13px] font-semibold text-[var(--pp-muted)]">
        {t(
          `الجزء ${section.index + 1} من ${section.count}`,
          `Part ${section.index + 1} of ${section.count}`,
        )}
      </p>
      <h2 id="lesson-explain-title" className="mt-1 text-[22px] font-bold leading-tight">
        {waiting ? "\u00a0" : partTitle(texts, section)}
      </h2>
      {!english && section.title_ar && (
        <p className="text-[15px] font-semibold text-[var(--pp-muted)]">
          <bdi dir="ltr">{section.title}</bdi>
        </p>
      )}
      {waiting ? (
        <TextSkeleton />
      ) : (
        <ChatText
          text={texts.say(explain.rule_ar, explain.rule_en)}
          className="mt-3 text-[17px] leading-relaxed"
        />
      )}
      {!waiting && explain.table.length > 0 && (
        <table className="rita-lesson-table" dir="ltr">
          <tbody>
            {explain.table.map((row) => (
              <tr key={`${row.left}-${row.right}`}>
                <th scope="row">
                  {row.left}
                  <SoundLine text={row.left} />
                </th>
                <td>{texts.say(row.right)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!waiting && explain.examples.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {explain.examples.map((example) => (
            <li key={example.text} className="rita-lesson-example">
              <span dir="ltr" lang="en" className="self-start font-semibold">
                {example.text}
                <SoundLine text={example.text} />
              </span>
              {texts.say(example.note_ar, example.note_en) && (
                <ChatText
                  text={texts.say(example.note_ar, example.note_en)}
                  className="self-start text-[14px] text-[var(--pp-muted)]"
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-5 text-[16px] font-semibold">
        {t("عندك سؤال قبل ما نتمرن؟", "Any question before we practise?")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="rita-btn rita-btn-primary gap-2"
          disabled={run.busy}
          onClick={() => void run.send({ type: "no_question" })}
        >
          {run.busy ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <Play size={16} />
          )}
          {t("فهمت، يلا نتمرن", "Got it, let's practise")}
        </button>
        <button
          type="button"
          className="rita-btn rita-btn-soft gap-2"
          disabled={run.busy}
          onClick={() => {
            setAsked(true);
            void run.send({ type: "question" });
          }}
        >
          <MessageCircleQuestion size={16} aria-hidden="true" />
          {t("عندي سؤال", "I have a question")}
        </button>
      </div>
      {asked && (
        <p role="status" className="mt-3 text-[15px] text-[var(--pp-muted)]">
          {callActive
            ? t(
                "احكي سؤالك ليوزيوا هلأ، وبعد ما تجاوب اضغط «فهمت، يلا نتمرن».",
                'Ask Uzywa your question now, and when she has answered press "Got it, let\'s practise".',
              )
            : t(
                "ابدأ المكالمة واسأل يوزيوا بصوتك، أو كمّل للتمرين إذا الأمور واضحة.",
                "Start the call and ask Uzywa out loud, or go on to the practice if it's clear.",
              )}
        </p>
      )}
    </article>
  );
}

function OfferEnd({ run }: { run: LessonRunHandle }) {
  const { t } = useLearnerLanguage();
  return (
    <article
      className="rita-lesson-card"
      role="alertdialog"
      aria-label={t("نكمل الدرس؟", "Go on with the lesson?")}
    >
      <p className="text-[17px] font-bold">
        {t(
          "طلعنا شوي عن الدرس. نكمل ولا ننهيه هلأ؟",
          "We drifted from the lesson a little. Go on, or end it now?",
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="rita-btn rita-btn-primary"
          disabled={run.busy}
          onClick={() => void run.send({ type: "resume" })}
        >
          {t("نكمل الدرس", "Go on")}
        </button>
        <button
          type="button"
          className="rita-btn rita-btn-soft"
          disabled={run.busy}
          onClick={() => void run.send({ type: "end" })}
        >
          {t("ننهيه هلأ", "End it now")}
        </button>
      </div>
    </article>
  );
}

function DoneCard({
  run,
  step,
  nextLessonId,
  cards,
}: {
  run: LessonRunHandle;
  step: LessonStep;
  nextLessonId: string | null;
  cards: LessonCard[];
}) {
  const { t, value: learner } = useLearnerLanguage();
  const view = run.view;
  const lessonTitle =
    (learner === "en" ? view?.title || view?.title_ar : view?.title_ar || view?.title) ?? "";
  const stars = step.summary?.stars ?? 0;
  const ended = run.view?.status === "abandoned";
  return (
    <article className="rita-lesson-card text-center">
      {ended ? (
        <p className="text-[20px] font-bold">
          {t(
            "وقّفنا الدرس. مكانك ما بينحسب، وبتقدر تبدأه من جديد.",
            "We stopped the lesson. Your place isn't counted, and you can start it again.",
          )}
        </p>
      ) : (
        <>
          <div className="flex justify-center">
            <LessonStars stars={stars} size={40} />
          </div>
          <p className="mt-2 text-[24px] font-bold">
            {stars === 3
              ? t("ممتاز!", "Excellent!")
              : stars === 2
                ? t("شغل حلو!", "Nice work!")
                : t("خلصت الدرس", "Lesson done")}
          </p>
          <p className="mt-1 text-[15px] text-[var(--pp-muted)]">
            {t(
              `${step.summary?.score ?? 0}% صح من أول مرة`,
              `${step.summary?.score ?? 0}% right the first time`,
            )}
          </p>
        </>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {nextLessonId && !ended && (
          <Link
            to="/rita-live"
            search={{ lesson: nextLessonId }}
            className="rita-btn rita-btn-primary"
          >
            {t("الدرس التالي", "Next lesson")}
          </Link>
        )}
        <button
          type="button"
          className="rita-btn rita-btn-soft gap-2"
          disabled={run.busy}
          onClick={() => void run.restart()}
        >
          <RotateCcw size={16} aria-hidden="true" />
          {t("أعد الدرس", "Repeat the lesson")}
        </button>
      </div>
      {!ended && <LessonCardSave cards={cards} title={lessonTitle} />}
    </article>
  );
}

type Part = SeenLessonPart & { id: string; index: number };

/** A part's name as the learner reads it. */
const partTitle = (
  texts: LessonRunHandle["texts"],
  { title, title_ar, title_en }: NonNullable<LessonStep["section"]>,
) => texts.say(title_ar, title_en || title, taughtOf(title_ar, title)) || title;

/** Where a run's explained parts are kept for this tab (not a `rita_` key: never synced). */
const SEEN_PREFIX = "uzy_lesson_seen_";

function readSeen(runId: string): SeenLessonPart[] {
  try {
    const raw = window.sessionStorage.getItem(SEEN_PREFIX + runId);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SeenLessonPart[]) : [];
  } catch {
    return [];
  }
}

/**
 * The page only ever sees the part being explained, so each part's examples and table are noted as
 * it is shown, for the save at the end of the lesson. Kept per run in this tab, so a reload before
 * the end keeps them too.
 */
function useSeenLessonCards(run: LessonRunHandle): LessonCard[] {
  const { texts } = run;
  const runId = run.view?.run_id ?? "";
  const step = run.step;
  const [parts, setParts] = useState<Part[]>([]);

  useEffect(() => {
    if (!runId || typeof window === "undefined") return;
    setParts(readSeen(runId) as Part[]);
  }, [runId]);

  useEffect(() => {
    if (!runId || step?.phase !== "explain" || !step.explain || !step.section) return;
    if (texts.waiting(explainTexts(texts.code, step))) return;
    const section = step.section;
    const explain = step.explain;
    const part: Part = {
      id: section.id,
      index: section.index,
      title: partTitle(texts, section),
      table: explain.table.map((row) => ({ left: row.left, right: texts.say(row.right) })),
      examples: explain.examples.map((example) => ({
        text: example.text,
        note: texts.say(example.note_ar, example.note_en),
      })),
    };
    setParts((old) => {
      const next = [...old.filter((p) => p.id !== part.id), part].sort((a, b) => a.index - b.index);
      try {
        window.sessionStorage.setItem(SEEN_PREFIX + runId, JSON.stringify(next));
      } catch {
        /* private mode: the save still has this tab's parts */
      }
      return next;
    });
  }, [runId, step, texts]);

  return useMemo(() => talkLessonCards(parts), [parts]);
}

function TrailText({ done, count }: { done: number; count: number }) {
  const { t } = useLearnerLanguage();
  return <>{t(`خلصت ${done} من ${count} أجزاء`, `${done} of ${count} parts done`)}</>;
}
