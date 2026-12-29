// The page of a «كلمات» (words) stop: meet each word on its own card (its voice, its article and
// plural for German, the Arabic meaning, an example), understand them (pick the meaning, listen
// and pick, pick the word for a meaning), practise them (match, build from letters, fill the gap,
// say it), then a result with the words learnt and the ones to go over. It shares the quiz page's
// shell and look (path-quiz-page.css) and the film page's stages and match board.
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, RotateCcw, Turtle, Volume2, VolumeX, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/legacy-client";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { currentSpokenLanguage, useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useSiteTranslation } from "@/hooks/useSiteTranslation";
import { ASK_REST_AT } from "@/lib/translate/units";
import { RitaCube } from "@/components/rita-study/RitaCube";
import {
  cardSound,
  installSoundUnlock,
  pairSound,
  quizDoneSound,
  rightAnswerSound,
  setSoundOn,
  soundOn,
  tileSound,
  unlockSound,
  wrongAnswerSound,
} from "@/components/rita-study/tech-sound";
import { LessonCardSave } from "@/components/rita-lessons/LessonCardSave";
import { lessonCardFaces } from "@/lib/lesson-cards";
import { forgetLessonPaths } from "@/lib/lesson-path-cache";
import {
  buildWordSteps,
  cleanStopSentences,
  cleanStopWords,
  exercisesHeard,
  gapIn,
  lacksEnglish,
  owedAfter,
  sameSentence,
  stepForLearner,
  stepSentences,
  stepUntranslated,
  stopForLearner,
  sameWord,
  shuffle,
  spokenWord,
  stepWords,
  roundHistory,
  roundStars,
  wordExerciseList,
  wordRoundResult,
  wordStageOf,
  type LearnerStop,
  type PoolSentence,
  type RoundTargets,
  type StepView,
  type StopSentence,
  type StopWord,
  type WordExercise,
  type WordStage,
  type WordStep,
} from "@/lib/path-words";
import { withoutKorean } from "@/lib/korean";
import { ReadText, SoundLine, SoundSwitch, useWordSound, WordSounds } from "../WordSound";
import { FilmSpeaking } from "../FilmSpeaking";
import { textLanguage } from "../text-language";
import { useStopTitle, type StopName } from "../useStopTitle";
import { wakeAudio } from "@/lib/voice/audio";
import { prepareWord, sayWord, stopWordVoice, wordsHeard } from "./word-voice";
import "../quiz-page/path-quiz-page.css";
import "../clips-page/path-clips-page.css";
import "./path-words-page.css";

type Copy = (en: string, ar: string) => string;
type Graded = { right: boolean; missed?: number[] };
type Mark = "right" | "wrong";
type Saved = {
  words: StopWord[];
  sentences: StopSentence[];
  exercises: WordExercise[];
  version: string;
};

/** Where the finished stop stands with the account ("off": it can't be kept, so nothing is said). */
type Keeping = "off" | "open" | "saving" | "saved" | "failed" | "changed";

const STAGES: { id: WordStage; en: string; ar: string }[] = [
  { id: "learn", en: "Meet", ar: "تعرّف" },
  { id: "understand", en: "Understand", ar: "افهم" },
  { id: "practise", en: "Practise", ar: "تمرّن" },
];
const KEYS = "ABCD";
/** How long a step waits for its words' translations before it shows in English. */
const STEP_PATIENCE_MS = 4_000;

/** False when nothing on this device can say the stop's language: no speakers, no listening questions. */
const Voiced = createContext(true);

function useCopy(): Copy {
  const ar = useUiLanguage() === "ar";
  return (en, arabic) => (ar ? arabic : en);
}

/** The language and direction of a meaning: the learner's, or English until it is translated. */
const meaningIn = (text: string) => textLanguage(text, currentSpokenLanguage());

/** A meaning inside a question: a Korean verb's dictionary form beside it would give the word away. */
const askedMeaning = (word: StopWord): string =>
  currentSpokenLanguage() === "ko" ? word.meaning : withoutKorean(word.meaning);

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

/** «der Hund» for a German noun, the word itself otherwise. */
function shown(word: StopWord) {
  return spokenWord(word);
}

export function PathWordsPage({ itemId }: { itemId: string }) {
  const t = useCopy();
  const ar = useUiLanguage() === "ar";
  const { code } = useLearnerLanguage();
  const navigate = useNavigate();
  const [sound, setSound] = useState(true);
  const leaveCheck = useRef<() => boolean>(() => true);

  useEffect(() => {
    setSound(soundOn());
    const stopUnlock = installSoundUnlock();
    // The first tap anywhere opens the voice too, so the next cards speak by themselves.
    window.addEventListener("click", wakeAudio, { capture: true, once: true });
    return () => {
      window.removeEventListener("click", wakeAudio, { capture: true });
      stopUnlock();
      stopWordVoice();
    };
  }, []);

  const stop = useQuery({
    queryKey: ["path-words-stop", itemId],
    queryFn: async (): Promise<StopName> => {
      const r = await supabase
        .from("rita_path_items")
        .select("title, language")
        .eq("id", itemId)
        .maybeSingle();
      if (r.error) throw r.error;
      const row = r.data as { title: string; language: string | null } | null;
      return { title: row?.title ?? "", language: row?.language ?? "en" };
    },
    refetchOnWindowFocus: false,
  });
  const saved = useQuery({
    queryKey: ["path-words", itemId, stop.data?.language],
    enabled: !!stop.data,
    queryFn: async (): Promise<Saved | null> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = await (supabase as any)
        .from("rita_path_words")
        .select("*")
        .eq("item_id", itemId)
        .maybeSingle();
      if (r.error) throw r.error;
      const row = r.data as {
        words: unknown;
        sentences?: unknown;
        exercises: string[] | null;
        version: string;
      } | null;
      if (!row) return null;
      return {
        words: cleanStopWords(row.words, stop.data?.language ?? "en"),
        sentences: cleanStopSentences(row.sentences ?? []),
        exercises: wordExerciseList(row.exercises),
        version: row.version,
      };
    },
    refetchOnWindowFocus: false,
    staleTime: 0,
  });

  // The meanings in the learner's own language. A stop that is all in English has nothing to ask for
  // an English reader.
  const asked = useMemo(
    () => code !== "en" || (!!saved.data && lacksEnglish(saved.data.words, saved.data.sentences)),
    [code, saved.data],
  );
  const { visit, waiting, waitingMore, more } = useSiteTranslation("words", itemId, {
    enabled: asked,
  });
  const content = useMemo(
    () =>
      saved.data
        ? stopForLearner(saved.data.words, saved.data.sentences, code, asked ? visit : null)
        : null,
    [asked, code, saved.data, visit],
  );
  const title = useStopTitle(itemId, stop.data);

  // Whether this account finished the stop before; null when that can't be read or kept.
  const finished = useQuery({
    queryKey: ["path-words-done", itemId],
    queryFn: async (): Promise<boolean | null> => {
      const r = await supabase
        .from("rita_path_item_progress")
        .select("completed_at")
        .eq("item_id", itemId)
        .maybeSingle();
      return r.error ? null : Boolean(r.data);
    },
    refetchOnWindowFocus: false,
    staleTime: 0,
  });

  const back = useCallback(() => {
    if (!leaveCheck.current()) return;
    stopWordVoice();
    void navigate({ to: "/rita-lessons" });
  }, [navigate]);

  function toggleSound() {
    const next = !sound;
    setSoundOn(next);
    setSound(next);
    if (next) unlockSound();
    else stopWordVoice();
  }

  const BackIcon = ar ? ArrowRight : ArrowLeft;
  const said = useWordSound(stop.data?.title, stop.data?.language);
  const language = stop.data?.language;
  const [voiced, setVoiced] = useState<boolean | null>(null);
  useEffect(() => {
    if (!language) return;
    let here = true;
    void wordsHeard(language).then((can) => here && setVoiced(can));
    return () => {
      here = false;
    };
  }, [language]);
  const loading =
    stop.isPending || saved.isPending || (!!saved.data && (voiced === null || waiting));
  // Once the words are on the screen nothing puts them back to loading: a round would be lost.
  const opened = useRef("");
  useEffect(() => {
    if (!loading) opened.current = itemId;
  }, [itemId, loading]);
  const failed = stop.error ?? saved.error;

  return (
    <main className="edith-premium pqp pcp pwp" dir={ar ? "rtl" : "ltr"}>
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
          {title || t("Words", "كلمات")}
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

      {loading && !failed && !(saved.data && opened.current === itemId) ? (
        <section className="pqp-body" aria-busy="true">
          <p className="sr-only" role="status">
            {t("Loading the words…", "عم نحمّل الكلمات…")}
          </p>
          <div className="pqp-skel pqp-skel-bar" />
          <div className="pqp-skel pwp-skel-card" />
        </section>
      ) : failed ? (
        <Notice
          title={t("The words didn't load", "ما قدرنا نحمّل الكلمات")}
          body={message(failed)}
          action={t("Try again", "أعد المحاولة")}
          onAction={() => void (stop.error ? stop.refetch() : saved.refetch())}
          onBack={back}
          t={t}
        />
      ) : !saved.data || !content || content.words.length < 2 ? (
        <Notice
          title={t("No words here yet", "لسا ما في كلمات هون")}
          body={t("This stop's words haven't been added yet.", "كلمات هاي المحطة لسا ما انضافت.")}
          onBack={back}
          t={t}
        />
      ) : (
        <WordSounds sound={said}>
          <Voiced.Provider value={voiced !== false}>
            <Session
              key={saved.data.version}
              itemId={itemId}
              finished={finished.data ?? null}
              onReload={() => void saved.refetch()}
              stop={content}
              waitingMore={waitingMore}
              onThird={more}
              exercises={exercisesHeard(saved.data.exercises, voiced !== false)}
              language={stop.data?.language ?? "en"}
              title={title}
              t={t}
              setLeaveCheck={(check) => (leaveCheck.current = check)}
              onBack={back}
            />
          </Voiced.Provider>
        </WordSounds>
      )}
    </main>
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

/** The stop in the learner's language, some of it still on its way. */
type Translating = {
  stop: LearnerStop;
  /** The words after the first group were asked for and are not here yet. */
  waitingMore: boolean;
  /** The learner is on the third step: ask for the rest. */
  onThird: () => void;
};

function Session({
  itemId,
  finished,
  onReload,
  stop,
  waitingMore,
  onThird,
  exercises,
  language,
  title,
  t,
  setLeaveCheck,
  onBack,
}: Translating & {
  itemId: string;
  finished: boolean | null;
  onReload: () => void;
  exercises: WordExercise[];
  language: string;
  title: string;
  t: Copy;
  setLeaveCheck: (check: () => boolean) => void;
  onBack: () => void;
}) {
  const { words, sentences } = stop;
  const [round, setRound] = useState(() => ({
    run: 0,
    steps: buildWordSteps(words, exercises, { sentences }),
  }));
  // What the learner still owes, kept from round to round; null until the stop was gone through once.
  const [owed, setOwed] = useState<RoundTargets | null>(null);
  const [keeping, setKeeping] = useState<Exclude<Keeping, "off">>("open");

  // Every word is right, so the stop is finished: the database checks the words against the stop's
  // own list before it keeps it.
  const keep = useCallback(async () => {
    setKeeping("saving");
    try {
      const r = await supabase.rpc("complete_path_words", {
        p_item: itemId,
        p_words: words.map((word) => word.id),
      });
      const answer = r.data as { saved: boolean } | null;
      if (r.error || !answer) return setKeeping("failed");
      if (!answer.saved) return setKeeping("changed");
      forgetLessonPaths();
      setKeeping("saved");
    } catch {
      setKeeping("failed");
    }
  }, [itemId, words]);

  function finishRound(results: Record<number, Graded>) {
    const left = owedAfter(owed, round.steps, results);
    setOwed(left);
    if (!left.words.length && !left.sentences.length && finished === false && keeping !== "saved")
      void keep();
  }

  const restart = useCallback(
    (only?: RoundTargets) => {
      if (!only) setOwed(null);
      setRound((old) => ({
        run: old.run + 1,
        steps: buildWordSteps(words, exercises, { sentences, only }),
      }));
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    },
    [exercises, sentences, words],
  );
  return (
    <Round
      key={round.run}
      steps={round.steps}
      stop={stop}
      waitingMore={waitingMore}
      onThird={onThird}
      language={language}
      title={title}
      t={t}
      setLeaveCheck={setLeaveCheck}
      onBack={onBack}
      onRestart={restart}
      owed={owed ?? { words: [], sentences: [] }}
      onFinish={finishRound}
      keeping={finished === null ? "off" : finished ? "saved" : keeping}
      onKeep={() => void keep()}
      onReload={onReload}
    />
  );
}

/** What the result needs to say whether the stop counts as finished. */
type Ending = {
  owed: RoundTargets;
  keeping: Keeping;
  onKeep: () => void;
  onReload: () => void;
};

function Round({
  steps,
  stop,
  waitingMore,
  onThird,
  language,
  title,
  t,
  setLeaveCheck,
  onBack,
  onRestart,
  onFinish,
  ...ending
}: Ending &
  Translating & {
    steps: WordStep[];
    language: string;
    title: string;
    t: Copy;
    setLeaveCheck: (check: () => boolean) => void;
    onBack: () => void;
    onRestart: (only?: RoundTargets) => void;
    onFinish: (results: Record<number, Graded>) => void;
  }) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<number, Graded>>({});
  const [reaction, setReaction] = useState<"" | Mark>("");
  const levels = useRef({ input: 0, output: 0 });
  const foot = useRef<HTMLElement>(null);
  const done = index >= steps.length;
  const { words, pool } = stop;
  // A step is settled when the learner reaches it, with the translations there are by then, and
  // stays as it is: what comes later only changes the steps after it.
  const [views, setViews] = useState<Record<number, StepView>>({});
  const [tired, setTired] = useState(-1);
  const planned = steps[index];
  const waiting =
    !!planned && !views[index] && waitingMore && tired !== index && stepUntranslated(planned, stop);
  let view: StepView | undefined = views[index];
  if (planned && !view && !waiting) {
    view = stepForLearner(planned, stop);
    setViews({ ...views, [index]: view });
  }
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setTired(index), STEP_PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, [index, waiting]);
  useEffect(() => {
    if (index >= ASK_REST_AT - 1) onThird();
  }, [index, onThird]);
  const step = view?.step ?? planned;
  const stage = step ? wordStageOf(step) : "practise";
  const stages = STAGES.filter((item) => steps.some((s) => wordStageOf(s) === item.id));
  const graded = Object.values(results);

  useEffect(() => {
    setLeaveCheck(() =>
      done || index === 0
        ? true
        : window.confirm(
            t("Leave? Your progress here will be lost.", "بدك تطلع؟ رح يضيع تقدّمك بهاي المحطة."),
          ),
    );
  }, [done, index, setLeaveCheck, t]);

  // The voices of this step and the next two are fetched and decoded ahead.
  useEffect(() => {
    for (const next of steps.slice(index, index + 3)) {
      for (const word of stepWords(next)) {
        prepareWord(shown(words[word]), language);
        if (next.type === "learn" || next.type === "blank")
          prepareWord(words[word].example, language);
      }
      for (const sentence of stepSentences(next)) prepareWord(pool[sentence].text, language);
    }
  }, [index, language, pool, steps, words]);

  // Room under the content for the fixed action bar, however tall it grows.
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
  }, [done, index, waiting]);

  const grade = useCallback(
    (result: Graded) => {
      unlockSound();
      setResults((old) => ({ ...old, [index]: result }));
      if (result.right) rightAnswerSound();
      else wrongAnswerSound();
      setReaction(result.right ? "right" : "wrong");
      window.setTimeout(() => setReaction(""), 700);
    },
    [index],
  );

  const go = useCallback((to: number) => {
    stopWordVoice();
    setIndex(to);
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  }, []);

  if (done)
    return (
      <Finish
        steps={steps}
        results={results}
        pool={pool}
        words={words}
        language={language}
        title={title}
        t={t}
        onBack={onBack}
        onRestart={onRestart}
        {...ending}
      />
    );

  const learnCount = steps.filter((s) => s.type === "learn").length;
  const sentenceCount = steps.filter((s) => s.type === "learn_sentence").length;
  const next = () => {
    if (index + 1 === steps.length) onFinish(results);
    go(index + 1);
  };
  const common = {
    words: view?.words ?? words,
    language,
    t,
    footRef: foot,
    onGrade: grade,
    onNext: next,
  };
  const sentenceProps = { language, t, footRef: foot, onGrade: grade, onNext: next };
  return (
    <section className="pqp-body pcp-body">
      <div className="pcp-head">
        <ol className="pcp-stages" aria-label={t("Stages", "المراحل")}>
          {stages.map((item, i) => {
            const at = stages.findIndex((s) => s.id === stage);
            return (
              <li key={item.id} data-state={i < at ? "done" : i === at ? "now" : "todo"}>
                {i < at ? <Check size={14} aria-hidden="true" /> : <b>{i + 1}</b>}
                {t(item.en, item.ar)}
              </li>
            );
          })}
        </ol>
        <div
          className="pcp-bar pwp-bar"
          data-glint={reaction === "right" ? "" : undefined}
          role="progressbar"
          aria-label={t("Progress", "التقدّم")}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={index}
        >
          <span style={{ transform: `scaleX(${index / steps.length})` }} />
        </div>
        <div className="pqp-ask pcp-ask">
          <span className="pqp-cube" data-reaction={reaction || undefined} aria-hidden="true">
            <RitaCube levelsRef={levels} mode="idle" label="" />
          </span>
          <p className="pqp-count">
            {step.type === "learn"
              ? `${t("Word", "كلمة")} ${index + 1} ${t("of", "من")} ${learnCount}`
              : step.type === "learn_sentence"
                ? `${t("Sentence", "جملة")} ${index - learnCount + 1} ${t("of", "من")} ${sentenceCount}`
                : `${t("Step", "خطوة")} ${index + 1} ${t("of", "من")} ${steps.length}`}
            {graded.length > 0 && (
              <span className="pcp-tally">
                <Check size={14} aria-hidden="true" />{" "}
                <b className="pwp-bump" key={`r${graded.filter((r) => r.right).length}`}>
                  {graded.filter((r) => r.right).length}
                </b>
                <X size={14} aria-hidden="true" />{" "}
                <b className="pwp-bump" key={`w${graded.filter((r) => !r.right).length}`}>
                  {graded.filter((r) => !r.right).length}
                </b>
              </span>
            )}
          </p>
        </div>
      </div>

      {!view ? (
        <div className="pqp-skel pwp-skel-card" role="status">
          <span className="sr-only">{t("Loading the words…", "عم نحمّل الكلمات…")}</span>
        </div>
      ) : step.type === "learn_sentence" ? (
        <SentenceCard
          key={index}
          item={view.pool[step.sentence]}
          language={language}
          t={t}
          footRef={foot}
          onBack={() => go(index - 1)}
          onNext={next}
        />
      ) : step.type === "sentence_meaning" || step.type === "sentence_gap" ? (
        <SentenceChoice key={index} step={step} pool={view.pool} {...sentenceProps} />
      ) : step.type === "sentence_order" ? (
        <SentenceOrder key={index} step={step} pool={view.pool} {...sentenceProps} />
      ) : step.type === "learn" ? (
        <LearnCard
          key={index}
          word={view.words[step.word]}
          language={language}
          t={t}
          footRef={foot}
          canGoBack={index > 0}
          onBack={() => go(index - 1)}
          onNext={next}
        />
      ) : step.type === "match" ? (
        <Match key={index} step={step} {...common} />
      ) : step.type === "letters" ? (
        <Letters key={index} step={step} {...common} />
      ) : step.type === "speak" ? (
        <Speak
          key={index}
          word={view.words[step.word]}
          language={language}
          t={t}
          footRef={foot}
          onNext={next}
        />
      ) : (
        <Choice key={index} step={step} {...common} />
      )}
    </section>
  );
}

function Foot({
  footRef,
  state,
  children,
}: {
  footRef: RefObject<HTMLElement | null>;
  state?: Mark;
  children: ReactNode;
}) {
  return (
    <footer ref={footRef} className="pqp-foot" data-state={state}>
      <div className="pqp-foot-in">{children}</div>
    </footer>
  );
}

function Feedback({
  mark,
  answer,
  extra,
  t,
  onNext,
}: {
  mark: Mark;
  answer?: ReactNode;
  extra?: ReactNode;
  t: Copy;
  onNext: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div
      className="pqp-feedback"
      ref={box}
      tabIndex={-1}
      role="status"
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) {
          event.preventDefault();
          onNext();
        }
      }}
    >
      <div className="pqp-feedback-text">
        <strong>{mark === "right" ? t("Right!", "صح!") : t("Not this time", "مش هالمرة")}</strong>
        {mark === "wrong" && answer && (
          <p>
            {t("The answer:", "الجواب الصح:")} {answer}
          </p>
        )}
        {extra}
      </div>
      <button type="button" className="pqp-btn pqp-btn-dark" onClick={onNext}>
        {t("Next", "التالي")}
      </button>
    </div>
  );
}

/** A round speaker button for a text. */
function VoiceButton({
  text,
  language,
  label,
  t,
  slow = false,
  big = false,
}: {
  text: string;
  language: string;
  label: string;
  t: Copy;
  slow?: boolean;
  big?: boolean;
}) {
  const [on, setOn] = useState(false);
  const [making, setMaking] = useState(false);
  if (!useContext(Voiced)) return null;
  return (
    <button
      type="button"
      className={`pwp-say${big ? " pwp-say-big" : ""}${slow ? " pwp-say-slow" : ""}`}
      data-on={on ? "" : undefined}
      aria-busy={making || undefined}
      aria-label={label}
      title={label}
      onClick={() => {
        unlockSound();
        setOn(true);
        const off = () => window.setTimeout(() => setOn(false), 900);
        // It beats until the sound starts: a word that an admin added is made on the device first.
        const beat = window.setTimeout(() => setMaking(true), 400);
        const started = () => {
          window.clearTimeout(beat);
          setMaking(false);
          off();
        };
        void sayWord(text, language, { asked: true, slow, onStart: started }).finally(started);
      }}
    >
      {slow ? (
        <Turtle size={big ? 26 : 18} aria-hidden="true" />
      ) : (
        <Volume2 size={big ? 30 : 18} aria-hidden="true" />
      )}
      {slow && !big && <span>{t("Slow", "ببطء")}</span>}
    </button>
  );
}

/** Said once, on the first card, where the device has no voice for the language (Japanese and Korean ask). */
function NoVoiceNote({ language, t }: { language: string; t: Copy }) {
  if (useContext(Voiced)) return null;
  const [english, arabic] = language === "ko" ? ["Korean", "كوري"] : ["Japanese", "ياباني"];
  return (
    <p className="pwp-novoice">
      {t(
        `This device has no ${english} voice. You can add one in its settings, under speech or text-to-speech.`,
        `جهازك ما فيه صوت ${arabic}. بتقدر تضيفه من إعدادات الجهاز، من قسم النطق أو تحويل النص لكلام.`,
      )}
    </p>
  );
}

/** A word's voice (or its example's): normal, or slow with `slow`. */
function SayButton({
  word,
  language,
  t,
  slow = false,
  example = false,
  big = false,
}: {
  word: StopWord;
  language: string;
  t: Copy;
  slow?: boolean;
  example?: boolean;
  big?: boolean;
}) {
  return (
    <VoiceButton
      text={example ? word.example : shown(word)}
      language={language}
      label={
        example
          ? slow
            ? t("Hear the sentence slowly", "اسمع الجملة ببطء")
            : t("Hear the sentence", "اسمع الجملة")
          : slow
            ? t("Hear it slowly", "اسمعها ببطء")
            : t("Hear the word", "اسمع الكلمة")
      }
      t={t}
      slow={slow}
      big={big}
    />
  );
}

/** A sentence's voice: normal, or slow with `slow`. */
function SentenceVoice({
  item,
  language,
  t,
  slow = false,
  big = false,
}: {
  item: PoolSentence;
  language: string;
  t: Copy;
  slow?: boolean;
  big?: boolean;
}) {
  return (
    <VoiceButton
      text={item.text}
      language={language}
      label={
        slow
          ? t("Hear the sentence slowly", "اسمع الجملة ببطء")
          : t("Hear the sentence", "اسمع الجملة")
      }
      t={t}
      slow={slow}
      big={big}
    />
  );
}

/** A sentence with its focus word marked. */
function Marked({ text, focus }: { text: string; focus: string }) {
  const gap = focus ? gapIn(text, focus) : null;
  if (!gap) return <ReadText text={text} />;
  return (
    <>
      <ReadText text={gap.before} whole={text} />
      <mark>
        <ReadText text={gap.found} whole={text} at={gap.before.length} />
      </mark>
      <ReadText text={gap.after} whole={text} at={text.length - gap.after.length} />
    </>
  );
}

function ArticleChip({ word }: { word: StopWord }) {
  if (!word.article) return null;
  return (
    <span className="pwp-article" data-article={word.article}>
      {word.article}
    </span>
  );
}

function LearnCard({
  word,
  language,
  t,
  footRef,
  canGoBack,
  onBack,
  onNext,
}: {
  word: StopWord;
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  canGoBack: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  useEffect(() => {
    cardSound();
    const timer = window.setTimeout(() => void sayWord(shown(word), language), 320);
    return () => window.clearTimeout(timer);
  }, [language, word]);

  return (
    <>
      <article className="pwp-card" data-article={word.article ?? undefined}>
        {word.emoji && (
          <span className="pwp-emoji" aria-hidden="true">
            {word.emoji}
          </span>
        )}
        <div className="pwp-head" dir="ltr" lang={language}>
          <ArticleChip word={word} />
          <h1 className="pwp-word">
            <ReadText text={word.word} />
          </h1>
        </div>
        <SoundLine text={word.word} />
        {word.plural && (
          <p className="pwp-plural" dir="ltr" lang="de">
            <span>{t("Plural", "الجمع")}</span> die {word.plural}
          </p>
        )}
        <div className="pwp-says">
          <SayButton word={word} language={language} t={t} />
          <SayButton word={word} language={language} t={t} slow />
        </div>
        {!canGoBack && <NoVoiceNote language={language} t={t} />}
        <p className="pwp-meaning" {...meaningIn(word.meaning)}>
          {word.meaning}
        </p>
        {word.example && (
          <div className="pwp-example">
            <span className="pwp-example-says">
              <SayButton word={word} language={language} t={t} example />
              <SayButton word={word} language={language} t={t} example slow />
            </span>
            <div>
              <p dir="ltr" lang={language}>
                <Marked text={word.example} focus={word.word} />
                <SoundLine text={word.example} />
              </p>
              {word.example_ar && <p {...meaningIn(word.example_ar)}>{word.example_ar}</p>}
            </div>
          </div>
        )}
      </article>
      <Foot footRef={footRef}>
        <div className="pcp-foot-row">
          {canGoBack && (
            <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
              {t("Back", "رجوع")}
            </button>
          )}
          <button type="button" className="pqp-btn pqp-btn-dark pcp-grow" onClick={onNext}>
            {t("Got it", "فهمتها، كمّل")}
          </button>
        </div>
      </Foot>
    </>
  );
}

type ChoiceOption = { key: string | number; text: string; lang: string; dir: "ltr" | "rtl" };

/** Keys 1–4 or A–D choose, Enter checks. */
function useChoiceKeys(
  count: number,
  locked: boolean,
  pick: (index: number) => void,
  check: () => void,
) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const key = event.key.toUpperCase();
      const at = /^[1-4]$/.test(key) ? Number(key) - 1 : KEYS.indexOf(key);
      if (key.length === 1 && at >= 0 && at < count && !locked) {
        event.preventDefault();
        pick(at);
      } else if (event.key === "Enter" && !locked && !(target instanceof HTMLButtonElement)) {
        event.preventDefault();
        check();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [check, count, locked, pick]);
}

/** The answer cards: picked, then right (✓), wrong (✗) or faded once checked. */
function OptionList({
  options,
  choice,
  right,
  mark,
  hideSound = false,
  t,
  onPick,
}: {
  options: ChoiceOption[];
  choice: number | null;
  right: number;
  mark?: Mark;
  /** «Listen and choose»: how a choice is said would be the answer. */
  hideSound?: boolean;
  t: Copy;
  onPick: (index: number) => void;
}) {
  return (
    <div
      className="pqp-options pcp-options pwp-options"
      role="radiogroup"
      aria-label={t("Answers", "الإجابات")}
      data-shake={mark === "wrong" ? "" : undefined}
    >
      {options.map((option, i) => {
        const state = mark
          ? i === right
            ? "right"
            : i === choice
              ? "wrong"
              : "off"
          : choice === i
            ? "picked"
            : "idle";
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={choice === i}
            className="pqp-option"
            data-state={state}
            disabled={!!mark}
            onClick={() => {
              unlockSound();
              onPick(i);
            }}
          >
            <span className="pqp-key">{KEYS[i]}</span>
            <span className="pqp-text" dir={option.dir} lang={option.lang}>
              <ReadText text={option.text} hidden={hideSound} />
              {!hideSound && <SoundLine text={option.text} />}
            </span>
            {state === "right" && <Check className="pqp-mark" size={22} aria-hidden="true" />}
            {state === "wrong" && <X className="pqp-mark" size={22} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A tapped tile flies from the bank to its place on the line (measured once on tap and once when
 * it lands, then a 260ms transform), instead of vanishing and reappearing.
 */
function useTileFlight(placed: number[]) {
  const from = useRef<{ at: number; rect: DOMRect } | null>(null);
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const start = from.current;
    from.current = null;
    if (!start || reducedMotion()) return;
    const tile = line.current?.querySelector<HTMLElement>(`[data-tile="${start.at}"]`);
    if (!tile?.animate) return;
    const end = tile.getBoundingClientRect();
    tile.animate(
      [
        {
          transform: `translate(${start.rect.left - end.left}px, ${start.rect.top - end.top}px) scale(1.06)`,
        },
        { transform: "none" },
      ],
      { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [placed]);
  return {
    line,
    launch(at: number, element: HTMLElement) {
      from.current = { at, rect: element.getBoundingClientRect() };
    },
  };
}

type StepProps = {
  words: StopWord[];
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onGrade: (result: Graded) => void;
  onNext: () => void;
};

function Choice({
  step,
  words,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: StepProps & {
  step: Extract<WordStep, { word: number; options: number[] }>;
}) {
  const word = words[step.word];
  const [choice, setChoice] = useState<number | null>(null);
  const [mark, setMark] = useState<Mark>();

  useEffect(() => {
    if (step.type !== "listen") return;
    const timer = window.setTimeout(() => void sayWord(shown(word), language), 300);
    return () => window.clearTimeout(timer);
  }, [language, step.type, word]);

  const check = useCallback(() => {
    if (choice === null || mark) return;
    const right = step.options[choice] === step.word;
    setMark(right ? "right" : "wrong");
    onGrade({ right });
    // The word is heard once more after the bell, so the sound goes with the answer.
    window.setTimeout(
      () => void sayWord(step.type === "blank" ? word.example : shown(word), language),
      420,
    );
  }, [choice, language, mark, onGrade, step, word]);

  const pick = useCallback(
    (i: number) => {
      setChoice(i);
      const option = step.options[i];
      if (step.type === "listen" || step.type === "reverse")
        void sayWord(shown(words[option]), language, { asked: true });
    },
    [language, step, words],
  );
  useChoiceKeys(step.options.length, !!mark, setChoice, check);

  const meaningOptions = step.type === "meaning";
  const optionText = (i: number) =>
    meaningOptions
      ? askedMeaning(words[i])
      : step.type === "blank"
        ? words[i].word
        : shown(words[i]);
  const right = words[step.word];

  return (
    <>
      {step.type === "meaning" && (
        <>
          <h1 className="pcp-title pwp-title">{t("What does it mean?", "شو معنى هالكلمة؟")}</h1>
          <div className="pwp-prompt">
            <div className="pwp-head" dir="ltr" lang={language}>
              <ArticleChip word={word} />
              <span className="pwp-word">
                <ReadText text={word.word} />
              </span>
            </div>
            <SoundLine text={word.word} />
            <SayButton word={word} language={language} t={t} />
          </div>
        </>
      )}
      {step.type === "listen" && (
        <>
          <h1 className="pcp-title pwp-title">
            {t("Listen and choose the word", "اسمع واختار الكلمة")}
          </h1>
          <div className="pwp-prompt pwp-prompt-listen">
            <SayButton word={word} language={language} t={t} big />
            <SayButton word={word} language={language} t={t} slow big />
          </div>
        </>
      )}
      {step.type === "reverse" && (
        <>
          <h1 className="pcp-title pwp-title">{t("Which word means…", "أي كلمة معناها…")}</h1>
          <div className="pwp-prompt">
            {word.emoji && (
              <span className="pwp-emoji pwp-emoji-small" aria-hidden="true">
                {word.emoji}
              </span>
            )}
            <span className="pwp-meaning-big" {...meaningIn(word.meaning)}>
              {askedMeaning(word)}
            </span>
          </div>
        </>
      )}
      {step.type === "blank" && (
        <>
          <h1 className="pcp-title pwp-title">{t("Fill the gap", "كمّل الجملة")}</h1>
          <div className="pwp-prompt pwp-prompt-blank">
            <p className="pwp-sentence" dir="ltr" lang={language}>
              <ReadText text={step.before} whole={word.example} />
              <span className="pwp-gap" data-state={mark}>
                {mark ? <ReadText text={right.word} /> : " "}
              </span>
              <ReadText
                text={step.after}
                whole={word.example}
                at={word.example.length - step.after.length}
              />
              <SoundLine text={mark ? word.example : `${step.before}…${step.after}`} />
            </p>
            {word.example_ar && (
              <p className="pwp-sentence-ar" {...meaningIn(word.example_ar)}>
                {word.example_ar}
              </p>
            )}
          </div>
        </>
      )}

      <OptionList
        options={step.options.map((option): ChoiceOption => ({
          key: option,
          text: optionText(option),
          ...(meaningOptions
            ? meaningIn(optionText(option))
            : { dir: "ltr" as const, lang: language }),
        }))}
        choice={choice}
        right={step.options.indexOf(step.word)}
        mark={mark}
        hideSound={step.type === "listen" && !mark}
        t={t}
        onPick={pick}
      />

      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              <span dir="auto">
                {meaningOptions
                  ? askedMeaning(right)
                  : step.type === "blank"
                    ? right.word
                    : shown(right)}
              </span>
            }
            extra={
              <p className="pwp-feedback-word">
                {right.emoji && <span aria-hidden="true">{right.emoji} </span>}
                <bdi lang={language}>
                  <ReadText text={shown(right)} />
                </bdi>{" "}
                · <bdi {...meaningIn(right.meaning)}>{right.meaning}</bdi>
              </p>
            }
          />
        ) : (
          <button
            type="button"
            className="pqp-btn pqp-btn-dark pqp-check"
            disabled={choice === null}
            onClick={check}
          >
            {t("Check", "تحقّق")}
          </button>
        )}
      </Foot>
    </>
  );
}

/** A sentence of the stop on its own card: the sentence, its voices and its meaning. */
function SentenceCard({
  item,
  language,
  t,
  footRef,
  onBack,
  onNext,
}: {
  item: PoolSentence;
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onBack: () => void;
  onNext: () => void;
}) {
  useEffect(() => {
    cardSound();
    const timer = window.setTimeout(() => void sayWord(item.text, language), 320);
    return () => window.clearTimeout(timer);
  }, [item, language]);
  return (
    <>
      <article className="pwp-card pwp-card-sentence">
        <p className="pwp-kicker">{t("A whole sentence", "جملة كاملة")}</p>
        <h1 className="pwp-sentence-big" dir="ltr" lang={language}>
          <Marked text={item.text} focus={item.focus} />
        </h1>
        <SoundLine text={item.text} />
        <div className="pwp-says">
          <SentenceVoice item={item} language={language} t={t} />
          <SentenceVoice item={item} language={language} t={t} slow />
        </div>
        <p className="pwp-meaning pwp-meaning-sentence" {...meaningIn(item.meaning)}>
          {item.meaning}
        </p>
      </article>
      <Foot footRef={footRef}>
        <div className="pcp-foot-row">
          <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
            {t("Back", "رجوع")}
          </button>
          <button type="button" className="pqp-btn pqp-btn-dark pcp-grow" onClick={onNext}>
            {t("Got it", "فهمتها، كمّل")}
          </button>
        </div>
      </Foot>
    </>
  );
}

type SentenceProps = {
  pool: PoolSentence[];
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onGrade: (result: Graded) => void;
  onNext: () => void;
};

/** «شو معنى الجملة؟» and «كمّل الجملة» for a sentence: four choices, then the sentence is heard. */
function SentenceChoice({
  step,
  pool,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: SentenceProps & {
  step: Extract<WordStep, { type: "sentence_meaning" | "sentence_gap" }>;
}) {
  const item = pool[step.sentence];
  const [choice, setChoice] = useState<number | null>(null);
  const [mark, setMark] = useState<Mark>();
  const meaning = step.type === "sentence_meaning";
  const right =
    step.type === "sentence_meaning"
      ? step.options.indexOf(step.sentence)
      : step.options.findIndex((option) => option === item.focus);

  useEffect(() => {
    if (!meaning) return;
    const timer = window.setTimeout(() => void sayWord(item.text, language), 300);
    return () => window.clearTimeout(timer);
  }, [item, language, meaning]);

  const check = useCallback(() => {
    if (choice === null || mark) return;
    const ok = choice === right;
    setMark(ok ? "right" : "wrong");
    onGrade({ right: ok });
    window.setTimeout(() => void sayWord(item.text, language), 420);
  }, [choice, item, language, mark, onGrade, right]);
  useChoiceKeys(step.options.length, !!mark, setChoice, check);

  const options: ChoiceOption[] =
    step.type === "sentence_meaning"
      ? step.options.map((index): ChoiceOption => ({
          key: index,
          text: pool[index].meaning,
          ...meaningIn(pool[index].meaning),
        }))
      : step.options.map((option): ChoiceOption => ({
          key: option,
          text: option,
          dir: "ltr",
          lang: language,
        }));

  return (
    <>
      {step.type === "sentence_meaning" ? (
        <>
          <h1 className="pcp-title pwp-title">
            {t("What does the sentence mean?", "شو معنى الجملة؟")}
          </h1>
          <div className="pwp-prompt pwp-prompt-sentence">
            <p className="pwp-sentence" dir="ltr" lang={language}>
              <Marked text={item.text} focus={item.focus} />
              <SoundLine text={item.text} />
            </p>
            <div className="pwp-says">
              <SentenceVoice item={item} language={language} t={t} />
              <SentenceVoice item={item} language={language} t={t} slow />
            </div>
          </div>
        </>
      ) : (
        <>
          <h1 className="pcp-title pwp-title">{t("Fill the gap", "كمّل الجملة")}</h1>
          <div className="pwp-prompt pwp-prompt-blank">
            <p className="pwp-sentence" dir="ltr" lang={language}>
              <ReadText text={step.before} whole={item.text} />
              <span className="pwp-gap" data-state={mark}>
                {mark ? (
                  <ReadText text={item.focus} whole={item.text} at={step.before.length} />
                ) : (
                  " "
                )}
              </span>
              <ReadText
                text={step.after}
                whole={item.text}
                at={item.text.length - step.after.length}
              />
              <SoundLine text={mark ? item.text : `${step.before}…${step.after}`} />
            </p>
            <p className="pwp-sentence-ar" {...meaningIn(item.meaning)}>
              {item.meaning}
            </p>
          </div>
        </>
      )}

      <OptionList
        options={options}
        choice={choice}
        right={right}
        mark={mark}
        t={t}
        onPick={setChoice}
      />

      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              meaning ? (
                <bdi {...meaningIn(item.meaning)}>{item.meaning}</bdi>
              ) : (
                <bdi lang={language}>
                  <ReadText text={item.focus} />
                </bdi>
              )
            }
            extra={
              <p className="pwp-feedback-word">
                <bdi lang={language}>
                  <ReadText text={item.text} />
                </bdi>
              </p>
            }
          />
        ) : (
          <button
            type="button"
            className="pqp-btn pqp-btn-dark pqp-check"
            disabled={choice === null}
            onClick={check}
          >
            {t("Check", "تحقّق")}
          </button>
        )}
      </Foot>
    </>
  );
}

/** «رتّب الجملة»: the sentence's words as tiles, tapped in order; the meaning is the hint. */
function SentenceOrder({
  step,
  pool,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: SentenceProps & { step: Extract<WordStep, { type: "sentence_order" }> }) {
  const item = pool[step.sentence];
  const [placed, setPlaced] = useState<number[]>([]);
  const [mark, setMark] = useState<Mark>();
  const flight = useTileFlight(placed);

  function place(i: number) {
    if (mark || placed.includes(i)) return;
    unlockSound();
    const next = [...placed, i];
    tileSound(next.length - 1);
    setPlaced(next);
    if (next.length === step.tiles.length) {
      const right = sameSentence(
        next.map((at) => step.tiles[at]),
        item.text,
      );
      setMark(right ? "right" : "wrong");
      onGrade({ right });
      window.setTimeout(() => void sayWord(item.text, language), 420);
    }
  }

  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Order the sentence", "رتّب الجملة")}</h1>
      <div className="pwp-prompt pwp-prompt-order">
        <span className="pwp-meaning-big pwp-meaning-sentence" {...meaningIn(item.meaning)}>
          {item.meaning}
        </span>
      </div>
      <div
        ref={flight.line}
        className="pwp-line"
        dir="ltr"
        lang={language}
        data-state={mark}
        data-shake={mark === "wrong" ? "" : undefined}
        aria-label={t("Your sentence", "جملتك")}
      >
        {placed.length === 0 && (
          <span className="pwp-line-hint" dir="auto">
            {t("Tap the words in order", "اكبس على الكلمات بالترتيب")}
          </span>
        )}
        {placed.map((at, slot) => (
          <button
            key={`word-${at}`}
            type="button"
            data-tile={at}
            className="pwp-tile pwp-tile-word pwp-tile-placed"
            style={{ ["--i" as string]: slot }}
            disabled={!!mark}
            aria-label={`${t("Remove", "شيل")} ${step.tiles[at]}`}
            onClick={() => setPlaced(placed.filter((value) => value !== at))}
          >
            <ReadText
              text={step.tiles[at]}
              whole={item.text}
              at={item.text.indexOf(step.tiles[at])}
            />
            <SoundLine text={step.tiles[at]} />
          </button>
        ))}
      </div>
      <div className="pwp-bank" dir="ltr" lang={language}>
        {step.tiles.map((word, i) => (
          <button
            key={i}
            type="button"
            className="pwp-tile pwp-tile-word"
            data-used={placed.includes(i) ? "" : undefined}
            disabled={placed.includes(i) || !!mark}
            onClick={(event) => {
              flight.launch(i, event.currentTarget);
              place(i);
            }}
          >
            <ReadText text={word} whole={item.text} at={item.text.indexOf(word)} />
            <SoundLine text={word} />
          </button>
        ))}
      </div>
      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              <bdi lang={language}>
                <ReadText text={item.text} />
              </bdi>
            }
          />
        ) : (
          <div className="pcp-foot-row">
            <button
              type="button"
              className="pqp-btn pqp-btn-line pcp-grow"
              disabled={!placed.length}
              onClick={() => setPlaced([])}
            >
              <RotateCcw size={17} aria-hidden="true" />
              {t("Clear", "امسح")}
            </button>
          </div>
        )}
      </Foot>
    </>
  );
}

function Match({
  step,
  words,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: StepProps & { step: Extract<WordStep, { type: "match" }> }) {
  const [left] = useState(() => shuffle(step.words));
  const [right] = useState(() => shuffle(step.words));
  const [picked, setPicked] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [miss, setMiss] = useState<number | null>(null);
  const [missed, setMissed] = useState<number[]>([]);
  const [mark, setMark] = useState<Mark>();
  const board = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<{
    id: number;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>();

  /** A short green line drawn from the word to its meaning once they are matched (read once). */
  function drawLink(i: number) {
    const box = board.current;
    const a = box?.querySelector<HTMLElement>(`[data-word="${i}"]`);
    const b = box?.querySelector<HTMLElement>(`[data-meaning="${i}"]`);
    if (!box || !a || !b || reducedMotion()) return;
    const root = box.getBoundingClientRect();
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const leftOf = ra.left < rb.left;
    setLink({
      id: Date.now(),
      x1: (leftOf ? ra.right : ra.left) - root.left,
      y1: ra.top + ra.height / 2 - root.top,
      x2: (leftOf ? rb.left : rb.right) - root.left,
      y2: rb.top + rb.height / 2 - root.top,
    });
  }

  function pickWord(i: number) {
    unlockSound();
    setPicked(i);
    void sayWord(shown(words[i]), language);
  }

  function pickMeaning(i: number) {
    if (picked === null || matched.includes(i)) return;
    unlockSound();
    if (picked === i) {
      const next = [...matched, i];
      drawLink(i);
      setMatched(next);
      setPicked(null);
      if (next.length === step.words.length) {
        const result = { right: missed.length === 0, missed };
        setMark(result.right ? "right" : "wrong");
        onGrade(result);
      } else pairSound(next.length);
    } else {
      wrongAnswerSound();
      setMissed((old) => (old.includes(picked) ? old : [...old, picked]));
      setMiss(i);
      window.setTimeout(() => setMiss(null), 450);
    }
  }

  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Match the words", "وصّل كل كلمة بمعناها")}</h1>
      <p className="pcp-hint">
        {t("Tap a word, then its meaning.", "اكبس على الكلمة، وبعدين على معناها.")}
      </p>
      <div className="pcp-match pwp-match" ref={board}>
        {link && (
          <svg className="pwp-link" aria-hidden="true" key={link.id}>
            <line x1={link.x1} y1={link.y1} x2={link.x2} y2={link.y2} pathLength={1} />
          </svg>
        )}
        <div className="pcp-match-col" dir="ltr" lang={language}>
          {left.map((i) => (
            <button
              key={i}
              type="button"
              data-word={i}
              aria-pressed={picked === i}
              data-state={matched.includes(i) ? "right" : picked === i ? "picked" : undefined}
              disabled={matched.includes(i) || !!mark}
              onClick={() => pickWord(i)}
            >
              <ReadText text={shown(words[i])} />
              <SoundLine text={words[i].word} />
            </button>
          ))}
        </div>
        <div className="pcp-match-col" {...meaningIn(words[right[0]].meaning)}>
          {right.map((i) => (
            <button
              key={i}
              type="button"
              data-meaning={i}
              data-state={matched.includes(i) ? "right" : miss === i ? "wrong" : undefined}
              data-shake={miss === i ? "" : undefined}
              disabled={matched.includes(i) || picked === null || !!mark}
              onClick={() => pickMeaning(i)}
            >
              {words[i].emoji && <span aria-hidden="true">{words[i].emoji} </span>}
              {askedMeaning(words[i])}
            </button>
          ))}
        </div>
      </div>
      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            extra={
              mark === "wrong" ? (
                <p>
                  {t("Go over:", "راجع:")}{" "}
                  <span dir="ltr" lang={language}>
                    {missed.map((i, n) => (
                      <Fragment key={i}>
                        {n > 0 && " · "}
                        <ReadText text={shown(words[i])} />
                      </Fragment>
                    ))}
                  </span>
                </p>
              ) : undefined
            }
          />
        ) : (
          <p className="pcp-foot-note">
            {matched.length} {t("of", "من")} {step.words.length}
          </p>
        )}
      </Foot>
    </>
  );
}

function Letters({
  step,
  words,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: StepProps & { step: Extract<WordStep, { type: "letters" }> }) {
  const word = words[step.word];
  const [placed, setPlaced] = useState<number[]>([]);
  const [mark, setMark] = useState<Mark>();
  const target = word.word.toLocaleLowerCase();
  const flight = useTileFlight(placed);

  function place(i: number) {
    if (mark || placed.includes(i)) return;
    unlockSound();
    const next = [...placed, i];
    tileSound(next.length - 1);
    setPlaced(next);
    if (next.length === step.tiles.length) {
      const right = sameWord(next.map((at) => step.tiles[at]).join(""), target);
      setMark(right ? "right" : "wrong");
      onGrade({ right });
      window.setTimeout(() => void sayWord(shown(word), language), 420);
    }
  }

  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Build the word", "رتّب الحروف وركّب الكلمة")}</h1>
      <div className="pwp-prompt">
        {word.emoji && (
          <span className="pwp-emoji pwp-emoji-small" aria-hidden="true">
            {word.emoji}
          </span>
        )}
        <span className="pwp-meaning-big" {...meaningIn(word.meaning)}>
          {askedMeaning(word)}
        </span>
        <SayButton word={word} language={language} t={t} />
      </div>
      <div
        ref={flight.line}
        className="pwp-slots"
        dir="ltr"
        lang={language}
        data-state={mark}
        data-shake={mark === "wrong" ? "" : undefined}
        aria-label={t("Your word", "كلمتك")}
      >
        {step.tiles.map((_, slot) => {
          const at = placed[slot];
          return at === undefined ? (
            <span key={`empty-${slot}`} className="pwp-slot" />
          ) : (
            <button
              key={`tile-${at}`}
              type="button"
              data-tile={at}
              className="pwp-tile pwp-tile-placed"
              style={{ ["--i" as string]: slot }}
              disabled={!!mark}
              aria-label={`${t("Remove", "شيل")} ${step.tiles[at]}`}
              onClick={() => setPlaced(placed.filter((value) => value !== at))}
            >
              {step.tiles[at]}
            </button>
          );
        })}
      </div>
      <div className="pwp-bank" dir="ltr" lang={language}>
        {step.tiles.map((letter, i) => (
          <button
            key={i}
            type="button"
            className="pwp-tile"
            data-used={placed.includes(i) ? "" : undefined}
            disabled={placed.includes(i) || !!mark}
            onClick={(event) => {
              flight.launch(i, event.currentTarget);
              place(i);
            }}
          >
            {letter}
          </button>
        ))}
      </div>
      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              <span dir="ltr" lang={language}>
                <ReadText text={shown(word)} />
                <SoundLine text={word.word} />
              </span>
            }
          />
        ) : (
          <div className="pcp-foot-row">
            <button
              type="button"
              className="pqp-btn pqp-btn-line pcp-grow"
              disabled={!placed.length}
              onClick={() => setPlaced([])}
            >
              <RotateCcw size={17} aria-hidden="true" />
              {t("Clear", "امسح")}
            </button>
          </div>
        )}
      </Foot>
    </>
  );
}

function Speak({
  word,
  language,
  t,
  footRef,
  onNext,
}: {
  word: StopWord;
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onNext: () => void;
}) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const voiced = useContext(Voiced);
  useEffect(() => {
    const timer = window.setTimeout(() => void sayWord(shown(word), language), 300);
    return () => window.clearTimeout(timer);
  }, [language, word]);
  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Say it", "قولها بصوتك")}</h1>
      <p className="pcp-hint">
        {voiced
          ? t(
              "Listen, record yourself, then play both and compare.",
              "اسمع، سجّل صوتك، وبعدين قارن بين الثنين.",
            )
          : t("Read it aloud, then listen to yourself.", "اقرأها بصوتك، وبعدين اسمع حالك.")}
      </p>
      <div className="pwp-card pwp-card-say" data-article={word.article ?? undefined}>
        {word.emoji && (
          <span className="pwp-emoji pwp-emoji-small" aria-hidden="true">
            {word.emoji}
          </span>
        )}
        <div className="pwp-head" dir="ltr" lang={language}>
          <ArticleChip word={word} />
          <span className="pwp-word">
            <ReadText text={word.word} />
          </span>
        </div>
        <SoundLine text={word.word} />
        <p className="pwp-meaning" {...meaningIn(word.meaning)}>
          {word.meaning}
        </p>
        <div className="pwp-says">
          <SayButton word={word} language={language} t={t} />
          <SayButton word={word} language={language} t={t} slow />
        </div>
      </div>
      <div className="pwp-record">
        <VoiceRings stream={stream} />
        <FilmSpeaking t={t} stopVideo={stopWordVoice} onDone={onNext} onStream={setStream} />
      </div>
      <Foot footRef={footRef}>
        <button type="button" className="pqp-btn pqp-btn-dark pqp-check" onClick={onNext}>
          {t("Continue", "كمّل")}
        </button>
      </Foot>
    </>
  );
}

/**
 * Rings around the microphone that grow with the learner's voice while recording, and the time
 * recorded. The level is read each frame but the ring is restyled only when it changes visibly.
 */
function VoiceRings({ stream }: { stream: MediaStream | null }) {
  const ring = useRef<HTMLSpanElement>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    setSeconds(0);
    if (!stream) return;
    const started = performance.now();
    const clock = window.setInterval(
      () => setSeconds(Math.floor((performance.now() - started) / 1000)),
      250,
    );
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor || reducedMotion()) return () => window.clearInterval(clock);
    let context: AudioContext | null = null;
    let frame = 0;
    try {
      context = new Ctor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let shown = -1;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const value of data) peak = Math.max(peak, Math.abs(value - 128));
        const level = Math.min(1, peak / 64);
        const scale = Math.round((1 + level * 0.55) * 50) / 50;
        if (scale !== shown && ring.current) {
          ring.current.style.transform = `scale(${scale})`;
          shown = scale;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    } catch {
      /* the rings are a nicety; the recording works without them */
    }
    return () => {
      window.clearInterval(clock);
      cancelAnimationFrame(frame);
      void context?.close().catch(() => undefined);
    };
  }, [stream]);
  if (!stream) return null;
  return (
    <>
      <span className="pwp-rings" aria-hidden="true">
        <span ref={ring} className="pwp-ring-live" />
        <span className="pwp-ring-pulse" />
      </span>
      <p className="pwp-rec-time" role="timer">
        <span aria-hidden="true" />
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </p>
    </>
  );
}

function Finish({
  steps,
  results,
  pool,
  words,
  language,
  title,
  t,
  onBack,
  onRestart,
  owed,
  keeping,
  onKeep,
  onReload,
}: Ending & {
  steps: WordStep[];
  results: Record<number, Graded>;
  pool: PoolSentence[];
  words: StopWord[];
  language: string;
  title: string;
  t: Copy;
  onBack: () => void;
  onRestart: (only?: RoundTargets) => void;
}) {
  const summary = useMemo(() => wordRoundResult(steps, results), [results, steps]);
  const total = summary.graded;
  const score = summary.right;
  const share = total ? score / total : 1;
  // After the exercises: the lesson's words and its own sentences, for the learner to pick and keep
  // in their flashcards (LessonCardSave, lesson-cards.ts).
  const faces = useMemo(() => lessonCardFaces(words, pool), [pool, words]);
  const tested = useMemo(() => {
    const seen = new Set<number>();
    for (const step of steps) for (const word of stepWords(step)) seen.add(word);
    return [...seen].sort((a, b) => a - b);
  }, [steps]);
  // What is still owed, from this round and the ones before it.
  const missed = owed.words.length + owed.sentences.length;
  const learnt = summary.learnt.filter((i) => !owed.words.includes(i));
  const percent = Math.round(share * 100);
  const stars = roundStars(score, total);
  const history = useMemo(() => roundHistory(steps, results), [results, steps]);
  const testedSentences = useMemo(() => {
    const seen = new Set<number>();
    for (const step of steps) for (const sentence of stepSentences(step)) seen.add(sentence);
    return [...seen].sort((a, b) => a - b);
  }, [steps]);
  const learntSentences = testedSentences.filter((i) => !owed.sentences.includes(i));
  const [count, setCount] = useState(reducedMotion() ? percent : 0);
  const [filled, setFilled] = useState(reducedMotion());

  // The ring fills, the percentage counts up, then the stars light one by one with a bell each.
  useEffect(() => {
    quizDoneSound(share);
    const timers = Array.from({ length: stars }, (_, i) =>
      window.setTimeout(() => pairSound(i + 2), 700 + i * 240),
    );
    if (reducedMotion()) return () => timers.forEach((timer) => window.clearTimeout(timer));
    const start = performance.now();
    const length = 950;
    let frame = requestAnimationFrame(() => setFilled(true));
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / length);
      setCount(Math.round(percent * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    if (percent > 0) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [percent, share, stars]);

  const verdict = !total
    ? t("Nice work. These words are yours now.", "شغل حلو. هالكلمات صارت إلك.")
    : share >= 0.8
      ? t("Excellent work.", "ممتاز!")
      : share >= 0.5
        ? t("Good. Redo your mistakes to lock them in.", "شغل حلو. أعد الغلطات عشان تثبت.")
        : t(
            "Keep going. Meet the words again and retry.",
            "ولا يهمك. تعرّف عالكلمات مرة ثانية وجرّب.",
          );

  const dots = (answers: boolean[] | undefined) =>
    answers?.length ? (
      <span className="pwp-dots" aria-label={answers.map((a) => (a ? "✓" : "✗")).join(" ")}>
        {answers.map((right, i) => (
          <i key={i} data-right={right ? "" : undefined} />
        ))}
      </span>
    ) : null;

  const wordRow = (i: number, order: number) => (
    <li key={`w-${i}`} style={{ ["--i" as string]: order }}>
      <button
        type="button"
        className="pwp-item"
        onClick={() => {
          unlockSound();
          void sayWord(shown(words[i]), language, { asked: true });
        }}
      >
        <span className="pwp-item-emoji" aria-hidden="true">
          {words[i].emoji || "•"}
        </span>
        <span className="pwp-item-text">
          <bdi className="pwp-item-main" lang={language}>
            <ReadText text={shown(words[i])} />
          </bdi>
          <bdi className="pwp-item-sub" {...meaningIn(words[i].meaning)}>
            {words[i].meaning}
          </bdi>
        </span>
        {dots(history.words.get(i))}
        <Volume2 className="pwp-item-say" size={18} aria-label={t("Hear it", "اسمعها")} />
      </button>
    </li>
  );

  const sentenceRow = (i: number, order: number) => (
    <li key={`s-${i}`} style={{ ["--i" as string]: order }}>
      <button
        type="button"
        className="pwp-item pwp-item-sentence"
        onClick={() => {
          unlockSound();
          void sayWord(pool[i].text, language, { asked: true });
        }}
      >
        <span className="pwp-item-emoji" aria-hidden="true">
          💬
        </span>
        <span className="pwp-item-text">
          <bdi className="pwp-item-main" lang={language}>
            <ReadText text={pool[i].text} />
          </bdi>
          <bdi className="pwp-item-sub" {...meaningIn(pool[i].meaning)}>
            {pool[i].meaning}
          </bdi>
        </span>
        {dots(history.sentences.get(i))}
        <Volume2 className="pwp-item-say" size={18} aria-label={t("Hear it", "اسمعها")} />
      </button>
    </li>
  );

  const RING = 2 * Math.PI * 52;
  const stats = [
    {
      value: `${learnt.length}/${tested.length}`,
      label: t("Words learnt", "كلمات تعلمتها"),
    },
    ...(testedSentences.length
      ? [
          {
            value: `${learntSentences.length}/${testedSentences.length}`,
            label: t("Sentences understood", "جمل فهمتها"),
          },
        ]
      : []),
    ...(total
      ? [{ value: `${score}/${total}`, label: t("Right first time", "صح من أول مرة") }]
      : []),
  ];

  return (
    <section className="pqp-body pwp-result">
      {total > 0 && share >= 0.8 && <Confetti />}
      <div className="pwp-score">
        <div
          className="pwp-ring"
          data-tone={share >= 0.8 ? "high" : share >= 0.5 ? "mid" : "low"}
          data-filled={filled ? "" : undefined}
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="pwp-ring-track" cx="60" cy="60" r="52" />
            <circle
              className="pwp-ring-fill"
              cx="60"
              cy="60"
              r="52"
              style={{
                strokeDasharray: RING,
                strokeDashoffset: filled ? RING * (1 - share) : RING,
              }}
            />
          </svg>
          <p className="pwp-ring-value" aria-label={`${percent}%`}>
            <b>{count}%</b>
            <small>{t("right", "صح")}</small>
          </p>
        </div>
        <div className="pwp-score-side">
          <p className="pqp-count">{t("Your result", "نتيجتك")}</p>
          <div
            className="pwp-stars"
            role="img"
            aria-label={t(`${stars} of 3 stars`, `${stars} من 3 نجوم`)}
          >
            {[0, 1, 2].map((i) => (
              <svg
                key={i}
                viewBox="0 0 24 24"
                data-on={i < stars ? "" : undefined}
                style={{ ["--i" as string]: i }}
                aria-hidden="true"
              >
                <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" />
              </svg>
            ))}
          </div>
          <p className="pwp-verdict">{verdict}</p>
        </div>
      </div>

      <StopFinish missed={missed} keeping={keeping} onKeep={onKeep} onReload={onReload} t={t} />

      <ul className="pwp-stats">
        {stats.map((stat, i) => (
          <li key={stat.label} style={{ ["--i" as string]: i }}>
            <b dir="ltr">{stat.value}</b>
            <span>{stat.label}</span>
          </li>
        ))}
      </ul>

      <div className="pwp-actions">
        {missed > 0 ? (
          <button type="button" className="pqp-btn pqp-btn-dark" onClick={() => onRestart(owed)}>
            <RotateCcw size={17} aria-hidden="true" />
            {t("Redo my mistakes", "أعد غلطاتي بس")}
          </button>
        ) : (
          <button type="button" className="pqp-btn pqp-btn-dark" onClick={onBack}>
            {t("Back to the path", "ارجع للمسار")}
          </button>
        )}
        <div className="pwp-actions-row">
          <button type="button" className="pqp-btn pqp-btn-line" onClick={() => onRestart()}>
            {t("Start over", "من الأول")}
          </button>
          {missed > 0 && (
            <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
              {t("Back to the path", "ارجع للمسار")}
            </button>
          )}
        </div>
      </div>

      <LessonCardSave cards={faces} title={title} />

      {missed > 0 && (
        <section className="pwp-list" data-tone="review">
          <h2>
            {t("Go over these", "راجع هدول")}
            <span>{missed}</span>
          </h2>
          <ul>
            {owed.words.map(wordRow)}
            {owed.sentences.map((i, n) => sentenceRow(i, owed.words.length + n))}
          </ul>
        </section>
      )}
      {learnt.length + learntSentences.length > 0 && (
        <section className="pwp-list" data-tone="learnt">
          <h2>
            {t("You've got these", "تعلّمتها")}
            <span>{learnt.length + learntSentences.length}</span>
          </h2>
          <ul>
            {learnt.map(wordRow)}
            {learntSentences.map((i, n) => sentenceRow(i, learnt.length + n))}
          </ul>
        </section>
      )}
    </section>
  );
}

/** Whether the stop is finished on the path: what is left, or its tick once the account has it. */
function StopFinish({
  missed,
  keeping,
  onKeep,
  onReload,
  t,
}: Omit<Ending, "owed"> & { missed: number; t: Copy }) {
  if (keeping === "off" || (keeping === "open" && !missed)) return null;
  const state = keeping === "open" ? "left" : keeping;
  return (
    <div className="pwp-finish" data-state={state} role="status">
      <span className="pwp-finish-mark" aria-hidden="true">
        {state === "saved" ? <Check size={24} strokeWidth={3.2} /> : state === "left" && missed}
      </span>
      <p>
        <b>
          {state === "saved"
            ? t("This stop is done", "خلّصت هالمحطة")
            : state === "left"
              ? t(
                  `${missed} left to finish this stop`,
                  missed === 1 ? "ضايلك وحدة عشان تخلص المحطة" : `ضايلك ${missed} عشان تخلص المحطة`,
                )
              : state === "saving"
                ? t("Saving…", "عم نحفظها إلك…")
                : state === "changed"
                  ? t("This stop has new words", "انضاف كلمات جديدة لهالمحطة")
                  : t("It wasn't saved", "ما انحفظت")}
        </b>
        <span>
          {state === "saved"
            ? t("The next words on your path are open.", "وانفتحت الكلمات اللي بعدها على المسار.")
            : state === "left"
              ? t(
                  "Redo your mistakes now and the next words open.",
                  "أعد غلطاتك هلأ، وبتنفتح الكلمات اللي بعدها.",
                )
              : state === "saving"
                ? ""
                : state === "changed"
                  ? t("Go through it once more.", "مر عليها كمان مرة.")
                  : t(
                      "Check your connection. Your answers are still here.",
                      "شيّك على الإنترنت. إجاباتك لسا هون.",
                    )}
        </span>
      </p>
      {(state === "failed" || state === "changed") && (
        <button
          type="button"
          className="pqp-btn pqp-btn-line"
          onClick={state === "failed" ? onKeep : onReload}
        >
          {state === "failed" ? t("Save again", "احفظ مرة ثانية") : t("Show them", "افتحها")}
        </button>
      )}
    </div>
  );
}

const CONFETTI_COLORS = ["#f5a524", "#15803d", "#2563eb", "#dc2626", "#7c5cff", "#d6336c"];

/** A single burst of paper from behind the score (a good round only; none with reduced motion). */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const angle = (i / 26) * Math.PI * 2 + ((i * 37) % 10) / 20;
        const distance = 110 + ((i * 53) % 90);
        return {
          x: Math.round(Math.cos(angle) * distance),
          y: Math.round(Math.sin(angle) * distance * 0.75 - 30),
          r: (i * 97) % 360,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          delay: (i % 5) * 30,
        };
      }),
    [],
  );
  return (
    <span className="pwp-confetti" aria-hidden="true">
      {pieces.map((piece, i) => (
        <i
          key={i}
          style={{
            ["--x" as string]: `${piece.x}px`,
            ["--y" as string]: `${piece.y}px`,
            ["--r" as string]: `${piece.r}deg`,
            ["--d" as string]: `${piece.delay}ms`,
            background: piece.color,
          }}
        />
      ))}
    </span>
  );
}
