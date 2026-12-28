// The quiz of a path quiz stop on a page of its own: one question at a time, instant marking
// with a sound and a short reaction from Uzywa's cube, and a result page at the end.
// Marking happens on the server (answer_path_quiz); the page never holds the answer key.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/legacy-client";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { asksReading } from "@/lib/japanese";
import { ASK_REST_AT, FIRST_ITEMS, twoLines } from "@/lib/translate/units";
import { RitaCube } from "@/components/rita-study/RitaCube";
import {
  installSoundUnlock,
  quizDoneSound,
  rightAnswerSound,
  setSoundOn,
  soundOn,
  unlockSound,
  wrongAnswerSound,
} from "@/components/rita-study/tech-sound";
import { LessonCardSave } from "@/components/rita-lessons/LessonCardSave";
import { quizCards } from "@/lib/lesson-cards";
import {
  NoSoundWhen,
  ReadText,
  SoundLine,
  SoundSwitch,
  useWordSound,
  WordSounds,
} from "../WordSound";
import { optionsShown, wanted, wantedOptions, type Wanted } from "../seen-texts";
import { textLanguage } from "../text-language";
import { EXPLANATION_MS, QUESTION_MS, useSeenTexts, type SeenTexts } from "../useSeenTexts";
import { useStopTitle, type StopName } from "../useStopTitle";
import "./path-quiz-page.css";

type Question = { stem: string; options: string[] };
type Published = { version: string; questions: Question[] };
type Mark = { choice: number; answer: number; explanation: string | null };
type Copy = (en: string, ar: string) => string;
type Reaction = "" | "right" | "wrong";

const LETTERS = "ABCDEFGH";

/** What a question has in Arabic, to be read in the learner's language. */
const questionTexts = (code: string, { stem, options }: Question): Wanted[] => [
  ...wanted(code, stem),
  ...wantedOptions(code, options),
];

/** The question as the learner reads it. An answer is marked by its place, so only its words change. */
const questionShown = ({ code, seen, say }: SeenTexts, { stem, options }: Question): Question => ({
  stem: say(stem),
  options: optionsShown(seen, options, wantedOptions(code, options)),
});

/** An answer's explanation: the Arabic, and under it in some courses the English. */
function explanationTexts(code: string, explanation: string | null): Wanted[] {
  const { ar, en } = twoLines(explanation ?? "");
  return wanted(code, ar, en);
}

function explanationShown({ say }: SeenTexts, explanation: string | null): string {
  const { ar, en } = twoLines(explanation ?? "");
  return say(ar, en);
}

function useCopy(): Copy {
  const ar = useUiLanguage() === "ar";
  return (en, arabic) => (ar ? arabic : en);
}

function message(error: unknown) {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : String(error);
}

function reducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

export function PathQuizPage({ itemId }: { itemId: string }) {
  const t = useCopy();
  const ar = useUiLanguage() === "ar";
  const navigate = useNavigate();
  const [sound, setSound] = useState(true);
  const [run, setRun] = useState(0);
  const leaveCheck = useRef<() => boolean>(() => true);

  useEffect(() => {
    setSound(soundOn());
    return installSoundUnlock();
  }, []);

  const stop = useQuery({
    queryKey: ["path-quiz-stop", itemId],
    queryFn: async (): Promise<StopName> => {
      const r = await supabase
        .from("rita_path_items")
        .select("title,language")
        .eq("id", itemId)
        .maybeSingle();
      if (r.error) throw r.error;
      const row = r.data as { title: string; language: string | null } | null;
      return { title: row?.title ?? "", language: row?.language ?? "en" };
    },
    refetchOnWindowFocus: false,
  });
  const quiz = useQuery({
    queryKey: ["published-path-quiz", itemId],
    queryFn: async () => {
      const r = await supabase.rpc("read_path_quiz", { p_item: itemId });
      if (r.error) throw r.error;
      return r.data as Published | null;
    },
    refetchOnWindowFocus: false,
    staleTime: 0,
  });

  const title = useStopTitle(itemId, stop.data);
  const texts = useSeenTexts("quiz", itemId);

  const back = useCallback(() => {
    if (!leaveCheck.current()) return;
    void navigate({ to: "/rita-lessons" });
  }, [navigate]);

  function toggleSound() {
    const next = !sound;
    setSoundOn(next);
    setSound(next);
    if (next) unlockSound();
  }

  const BackIcon = ar ? ArrowRight : ArrowLeft;
  const questions = quiz.data?.questions ?? [];
  const said = useWordSound(stop.data?.title, stop.data?.language);

  return (
    <main className="edith-premium pqp" dir={ar ? "rtl" : "ltr"}>
      <div className="pqp-dots" aria-hidden="true" />
      <header className="pqp-top">
        <button
          type="button"
          className="pqp-icon"
          onClick={back}
          aria-label={t("Back to the path", "ارجع للمسار")}
        >
          <BackIcon size={20} />
        </button>
        <p className="pqp-name" dir="auto">
          {title || t("Quiz", "اختبار")}
        </p>
        <SoundSwitch sound={said} t={(arabic, english) => t(english, arabic)} />
        <button
          type="button"
          className="pqp-icon"
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? t("Turn sound off", "اطفِ الصوت") : t("Turn sound on", "شغّل الصوت")}
        >
          {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
      </header>

      {quiz.isPending ? (
        <section className="pqp-body" aria-busy="true">
          <p className="sr-only" role="status">
            {t("Loading the quiz…", "عم نحمّل الاختبار…")}
          </p>
          <div className="pqp-skel pqp-skel-bar" />
          <QuestionSkeleton />
        </section>
      ) : quiz.isError ? (
        <Notice
          title={t("The quiz didn't load", "ما قدرنا نحمّل الاختبار")}
          body={message(quiz.error)}
          action={t("Try again", "أعد المحاولة")}
          onAction={() => void quiz.refetch()}
          onBack={back}
          t={t}
        />
      ) : !quiz.data || !questions.length ? (
        <Notice
          title={t("No quiz here yet", "لسا ما في اختبار هون")}
          body={t(
            "This stop's questions haven't been published yet.",
            "أسئلة هاي المحطة لسا ما انتشرت.",
          )}
          onBack={back}
          t={t}
        />
      ) : (
        <WordSounds sound={said}>
          <Round
            key={`${quiz.data.version}-${run}`}
            itemId={itemId}
            title={title}
            quiz={quiz.data}
            texts={texts}
            t={t}
            setLeaveCheck={(check) => (leaveCheck.current = check)}
            onRetry={() => setRun((n) => n + 1)}
            onBack={back}
          />
        </WordSounds>
      )}
    </main>
  );
}

function QuestionSkeleton() {
  return (
    <>
      <div className="pqp-skel pqp-skel-title" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="pqp-skel pqp-skel-option" />
      ))}
    </>
  );
}

function Notice({
  title,
  body,
  action,
  onAction,
  onBack,
  t,
}: {
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  onBack: () => void;
  t: Copy;
}) {
  return (
    <section className="pqp-body pqp-notice" role="alert">
      <h1>{title}</h1>
      <p dir="auto">{body}</p>
      <div className="pqp-row">
        {action && onAction && (
          <button type="button" className="pqp-btn pqp-btn-dark" onClick={onAction}>
            {action}
          </button>
        )}
        <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
          {t("Back to the path", "ارجع للمسار")}
        </button>
      </div>
    </section>
  );
}

function Round({
  itemId,
  title,
  quiz,
  texts,
  t,
  setLeaveCheck,
  onRetry,
  onBack,
}: {
  itemId: string;
  title: string;
  quiz: Published;
  texts: SeenTexts;
  t: Copy;
  setLeaveCheck: (check: () => boolean) => void;
  onRetry: () => void;
  onBack: () => void;
}) {
  const total = quiz.questions.length;
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reaction, setReaction] = useState<Reaction>("");
  const levels = useRef({ input: 0, output: 0 });
  const feedback = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLElement>(null);
  const done = index >= total;
  const asked = quiz.questions[index];
  const { ask, code, prepare, waiting } = texts;
  // The question waits for its words in the learner's language, so they never change under them.
  const pending = !!asked && waiting(questionTexts(code, asked));
  const q = asked && questionShown(texts, asked);
  const count = asked?.options.length ?? 0;
  const mark = marks[index];

  // The first questions' texts on opening, the others' at the third; then their explanations, which
  // the page is given only with an answer, are translated ahead on the server.
  useEffect(() => {
    const list = (from: number, to?: number) =>
      quiz.questions.slice(from, to).flatMap((question) => questionTexts(code, question));
    void ask(list(0, FIRST_ITEMS), QUESTION_MS, true).then(() => prepare("first"));
    if (index >= ASK_REST_AT - 1 && total > FIRST_ITEMS)
      void ask(list(FIRST_ITEMS), QUESTION_MS, true).then(() => prepare("rest"));
  }, [ask, code, index, prepare, quiz.questions, total]);

  useEffect(() => {
    setLeaveCheck(() =>
      done || marks.length === 0
        ? true
        : window.confirm(
            t(
              "Leave the quiz? Your answers so far will be lost.",
              "بدك تطلع من الاختبار؟ رح تضيع إجاباتك.",
            ),
          ),
    );
  }, [done, marks.length, setLeaveCheck, t]);

  const confirm = useCallback(async () => {
    if (choice === null || busy || mark || done || pending) return;
    unlockSound();
    setBusy(true);
    setError("");
    try {
      const r = await supabase.rpc("answer_path_quiz", {
        p_item: itemId,
        p_version: quiz.version,
        p_index: index,
        p_choice: choice,
      });
      if (r.error) throw r.error;
      const result = r.data as { answer: number; explanation: string | null };
      const right = result.answer === choice;
      const { explanation } = result;
      void ask(explanationTexts(code, explanation), EXPLANATION_MS, false);
      setMarks((old) => [...old, { choice, answer: result.answer, explanation }]);
      if (right) rightAnswerSound();
      else wrongAnswerSound();
      setReaction(right ? "right" : "wrong");
      window.setTimeout(() => setReaction(""), 700);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }, [ask, busy, choice, code, done, index, itemId, mark, pending, quiz.version]);

  const next = useCallback(() => {
    if (!mark) return;
    setIndex((i) => i + 1);
    setChoice(null);
    setError("");
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  }, [mark]);

  // The page keeps room under the answers for the fixed action bar, however tall it grows.
  useEffect(() => {
    const bar = foot.current;
    const page = bar?.closest<HTMLElement>(".pqp");
    if (!bar || !page || typeof ResizeObserver === "undefined") return;
    const sizer = new ResizeObserver(() =>
      page.style.setProperty("--pqp-foot", `${Math.ceil(bar.offsetHeight)}px`),
    );
    sizer.observe(bar);
    return () => {
      sizer.disconnect();
      page.style.removeProperty("--pqp-foot");
    };
  }, [done]);

  // The feedback takes the focus so screen readers hear the result and Enter moves on.
  useEffect(() => {
    if (mark) feedback.current?.focus({ preventScroll: true });
  }, [mark]);

  useEffect(() => {
    if (done || pending) return;
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const key = event.key.toUpperCase();
      const at = /^[1-8]$/.test(key) ? Number(key) - 1 : LETTERS.indexOf(key);
      if (key.length === 1 && at >= 0 && at < count && !mark) {
        event.preventDefault();
        setChoice(at);
      } else if (event.key === "Enter" && !(target instanceof HTMLButtonElement)) {
        event.preventDefault();
        if (mark) next();
        else void confirm();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm, count, done, mark, next, pending]);

  if (done)
    return (
      <Result
        quiz={quiz}
        texts={texts}
        title={title}
        marks={marks}
        t={t}
        onRetry={onRetry}
        onBack={onBack}
      />
    );

  const right = mark ? mark.answer === mark.choice : false;
  const explanation = mark ? explanationShown(texts, mark.explanation) : "";
  return (
    <>
      <section className="pqp-body">
        <ol className="pqp-steps" aria-label={t("Progress", "التقدّم")}>
          {quiz.questions.map((_, i) => {
            const m = marks[i];
            const state = m
              ? m.answer === m.choice
                ? "right"
                : "wrong"
              : i === index
                ? "now"
                : "todo";
            return (
              <li
                key={i}
                data-state={state}
                aria-label={`${t("Question", "سؤال")} ${i + 1}: ${
                  state === "right"
                    ? t("right", "صح")
                    : state === "wrong"
                      ? t("wrong", "غلط")
                      : state === "now"
                        ? t("now", "الحالي")
                        : t("not yet", "لسا")
                }`}
              />
            );
          })}
        </ol>

        <div className="pqp-ask">
          <span className="pqp-cube" data-reaction={reaction || undefined} aria-hidden="true">
            <RitaCube levelsRef={levels} mode={busy ? "thinking" : "idle"} label="" />
          </span>
          <p className="pqp-count">
            {t("Question", "سؤال")} {index + 1} {t("of", "من")} {total}
          </p>
        </div>
        {pending ? (
          <QuestionSkeleton />
        ) : (
          <NoSoundWhen when={asksReading(asked.stem) && !mark}>
            <h1 className="pqp-question" dir="auto">
              <ReadText text={q.stem} written={asked.stem} />
              <SoundLine text={q.stem} />
            </h1>

            <div
              className="pqp-options"
              role="radiogroup"
              aria-label={t("Answers", "الإجابات")}
              data-shake={mark && !right ? "" : undefined}
            >
              {q.options.map((body, i) => {
                const state = mark
                  ? i === mark.answer
                    ? "right"
                    : i === mark.choice
                      ? "wrong"
                      : "off"
                  : choice === i
                    ? "picked"
                    : "idle";
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={choice === i}
                    className="pqp-option"
                    data-state={state}
                    disabled={!!mark || busy}
                    onClick={() => {
                      unlockSound();
                      setChoice(i);
                    }}
                  >
                    <span className="pqp-key">{LETTERS[i]}</span>
                    <span className="pqp-text" dir="auto">
                      <ReadText text={body} written={asked.options[i]} />
                      <SoundLine text={body} />
                    </span>
                    {state === "right" && (
                      <Check
                        className="pqp-mark"
                        size={22}
                        aria-label={t("Right answer", "الإجابة الصح")}
                      />
                    )}
                    {state === "wrong" && (
                      <X className="pqp-mark" size={22} aria-label={t("Your answer", "إجابتك")} />
                    )}
                  </button>
                );
              })}
            </div>
          </NoSoundWhen>
        )}
        {error && (
          <p className="pqp-error" role="alert" dir="auto">
            {error}
          </p>
        )}
      </section>

      <footer
        ref={foot}
        className="pqp-foot"
        data-state={mark ? (right ? "right" : "wrong") : undefined}
      >
        <div className="pqp-foot-in">
          {mark ? (
            <div className="pqp-feedback" ref={feedback} tabIndex={-1} role="status">
              <div className="pqp-feedback-text">
                <strong>{right ? t("Right!", "صح!") : t("Not this time", "مش هالمرة")}</strong>
                {!right && (
                  <p dir="auto">
                    {t("The answer:", "الجواب الصح:")}{" "}
                    <ReadText text={q.options[mark.answer]} written={asked.options[mark.answer]} />
                  </p>
                )}
                {waiting(explanationTexts(code, mark.explanation)) ? (
                  <span className="pqp-skel pqp-skel-line" />
                ) : (
                  explanation && (
                    <p dir="auto" lang={textLanguage(explanation, code).lang}>
                      {explanation}
                    </p>
                  )
                )}
              </div>
              <button type="button" className="pqp-btn pqp-btn-dark" onClick={next}>
                {index + 1 === total ? t("See your result", "شوف نتيجتك") : t("Next", "التالي")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="pqp-btn pqp-btn-dark pqp-check"
              disabled={choice === null || busy || pending}
              onClick={() => void confirm()}
            >
              {busy && <Loader2 className="animate-spin" size={18} aria-hidden="true" />}
              {t("Check", "تحقّق")}
            </button>
          )}
        </div>
      </footer>
    </>
  );
}

function Result({
  quiz,
  texts,
  title,
  marks: given,
  t,
  onRetry,
  onBack,
}: {
  quiz: Published;
  texts: SeenTexts;
  title: string;
  marks: Mark[];
  t: Copy;
  onRetry: () => void;
  onBack: () => void;
}) {
  // The questions and the reasons as the learner read them, for the mistakes and the cards.
  const questions = useMemo(
    () => quiz.questions.map((question) => questionShown(texts, question)),
    [quiz.questions, texts],
  );
  const marks = useMemo(
    () => given.map((m) => ({ ...m, explanation: explanationShown(texts, m.explanation) })),
    [given, texts],
  );
  const total = marks.length;
  const score = marks.filter((m) => m.answer === m.choice).length;
  const share = total ? score / total : 0;
  const [shown, setShown] = useState(reducedMotion() ? score : 0);
  const levels = useRef({ input: 0, output: 0 });
  const wrong = marks.map((m, i) => ({ m, i })).filter(({ m }) => m.answer !== m.choice);
  // Each question with its right answer, for the learner to keep as flashcards.
  const cards = useMemo(() => quizCards(questions, marks), [marks, questions]);

  useEffect(() => {
    quizDoneSound(share);
    if (reducedMotion() || score === 0) return;
    const start = performance.now();
    const length = Math.min(900, 120 * score);
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / length);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score, share]);

  const verdict =
    share >= 0.8
      ? t("Excellent work.", "ممتاز!")
      : share >= 0.5
        ? t("Good. Go over your mistakes below.", "شغل حلو. راجع غلطاتك تحت.")
        : t(
            "Keep going. Try it again after a look at the answers.",
            "ولا يهمك. راجع الأجوبة وجرّب كمان مرة.",
          );

  return (
    <section className="pqp-body pqp-result">
      <span className="pqp-cube pqp-cube-big" aria-hidden="true">
        <RitaCube levelsRef={levels} mode="speaking" label="" />
      </span>
      <p className="pqp-count">{t("Your result", "نتيجتك")}</p>
      <p className="pqp-score" aria-label={`${score} / ${total}`}>
        <span>{shown}</span>
        <small>/ {total}</small>
      </p>
      <p className="pqp-verdict">{verdict}</p>
      <div className="pqp-row">
        <button type="button" className="pqp-btn pqp-btn-dark" onClick={onBack}>
          {t("Back to the path", "ارجع للمسار")}
        </button>
        <button type="button" className="pqp-btn pqp-btn-line" onClick={onRetry}>
          <RotateCcw size={17} aria-hidden="true" />
          {t("Try again", "أعد المحاولة")}
        </button>
      </div>

      <LessonCardSave
        cards={cards}
        title={title}
        heading={t("Keep these questions", "احفظ هالأسئلة")}
      />

      {wrong.length > 0 && (
        <div className="pqp-review">
          <h2>{t("Your mistakes", "غلطاتك")}</h2>
          <ol>
            {wrong.map(({ m, i }) => (
              <li key={i}>
                <p className="pqp-review-q" dir="auto">
                  <ReadText text={questions[i].stem} written={quiz.questions[i].stem} />
                  <SoundLine text={questions[i].stem} />
                </p>
                <p className="pqp-review-line" data-state="wrong" dir="auto">
                  <X size={16} aria-hidden="true" />{" "}
                  <ReadText
                    text={questions[i].options[m.choice]}
                    written={quiz.questions[i].options[m.choice]}
                  />
                </p>
                <p className="pqp-review-line" data-state="right" dir="auto">
                  <Check size={16} aria-hidden="true" />{" "}
                  <ReadText
                    text={questions[i].options[m.answer]}
                    written={quiz.questions[i].options[m.answer]}
                  />
                </p>
                {m.explanation && (
                  <p
                    className="pqp-review-why"
                    dir="auto"
                    lang={textLanguage(m.explanation, texts.code).lang}
                  >
                    {m.explanation}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
