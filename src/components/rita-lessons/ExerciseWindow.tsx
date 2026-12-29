import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Lightbulb, Loader2, Pause, Play, RotateCcw, X } from "lucide-react";
import { asksReading } from "@/lib/japanese";
import type { Feedback, LessonStep } from "@/lib/rita-lesson-engine";
import type { PublicItem } from "@/lib/rita-lesson-grader";
import { ChatText } from "@/components/rita/ChatText";
import type { LessonRunHandle } from "./useLessonRun";
import {
  NoSoundWhen,
  ReadText,
  SoundLine,
  soundLanguage,
  SoundSwitch,
  useWordSound,
  WordSounds,
} from "./WordSound";
import { learnerText as lt } from "@/lib/learner-language";
import {
  exerciseOptions,
  feedbackText,
  feedbackTexts,
  optionsShown,
  questionTexts,
  sectionTitle,
} from "./seen-texts";
import { taughtOf } from "@/lib/translate/units";
import type { SeenTexts } from "./useSeenTexts";
import { textLanguage } from "./text-language";

/** How long a settled answer stays on screen before the next question, unless "Next" is pressed. */
const HOLD_MS = 1600;

const ITEM_PHASES = new Set(["guided", "practice", "remediation"]);

// Layout effect in the browser (no flash of the next question), plain effect on the server.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function exerciseOpen(step: LessonStep | null): boolean {
  return Boolean(
    step && !step.paused && (ITEM_PHASES.has(step.phase) || step.phase === "section_result"),
  );
}

type Chosen = { kind: "choice"; value: string } | { kind: "tiles"; ids: string[] };

/** A finished question kept on screen with its result, while the next one waits behind it. */
type Held = { item: PublicItem; chosen: Chosen | null; feedback: Feedback; step: LessonStep };

function phaseLabel(step: LessonStep): string {
  if (step.phase === "guided") return lt("مثال مع مساعدة", "Guided example");
  if (step.phase === "remediation") return lt("مراجعة", "Review");
  if (step.phase === "section_result") return lt("نتيجة الجزء", "Part result");
  return lt("تمرين", "Practice");
}

/**
 * The exercise window. It opens over the lesson when the learner is ready to practise: a sheet from
 * the bottom on phones, a centred window on wider screens. One question at a time, answered by
 * tapping; the server checks every answer. Closing it (Esc, back, Pause) pauses the lesson on the
 * same question; nothing is lost.
 *
 * On the study page there is no lesson card beside it (`alone`): the window then stays open between
 * the parts and shows the end of the lesson itself.
 */
export function ExerciseWindow({ run, alone }: { run: LessonRunHandle; alone?: AloneWindow }) {
  const step = run.step;
  const [held, setHeld] = useState<Held | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const open = alone ? alone.open : exerciseOpen(step) || held !== null;
  const shown = held?.step ?? step;
  const sound = useWordSound(run.view?.title, soundLanguage(run.view?.title));

  // The question on screen and what the learner picked, so a finished question can stay visible
  // with its result however it finished (an answer, a reveal, or later a spoken answer).
  const lastShown = useRef<{ item: PublicItem; step: LessonStep } | null>(null);
  const lastChosen = useRef<Chosen | null>(null);
  useIsomorphicLayoutEffect(() => {
    const previous = lastShown.current;
    const feedback = step?.feedback;
    if (
      previous &&
      feedback?.settled &&
      feedback.item_id === previous.item.id &&
      step?.item?.id !== previous.item.id
    ) {
      setHeld({
        item: previous.item,
        chosen: lastChosen.current,
        feedback,
        step: { ...previous.step, feedback },
      });
    }
    if (step?.item && step.item.id !== previous?.item.id) lastChosen.current = null;
    lastShown.current = step?.item ? { item: step.item, step } : null;
  }, [step]);

  // The time to read it starts once the explanation is there, in the learner's language.
  const { texts } = run;
  const explaining = held !== null && texts.waiting(feedbackTexts(texts.code, held.feedback));
  useEffect(() => {
    if (!held || explaining) return;
    const timer = window.setTimeout(() => setHeld(null), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [explaining, held]);

  if (!step || !shown) return null;

  const finished = step.phase === "done" && !held;
  const close = () => {
    setHeld(null);
    if (!finished && !step.paused) void run.send({ type: "pause" });
    alone?.onClose();
  };
  return (
    <>
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          if (!next && !run.busy) close();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="rita-ex-overlay edith-premium" />
          <Dialog.Content
            className="rita-ex-window edith-premium"
            dir={lt("rtl", "ltr")}
            aria-describedby={undefined}
            ref={windowRef}
            // Focus goes to the window itself, not to the first answer, so Enter or Space cannot
            // pick an answer by accident; Tab then moves through the window.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              windowRef.current?.focus();
            }}
          >
            {alone && finished ? (
              <Dialog.Title className="sr-only">
                {lt("نتيجة تمارين الدرس", "The lesson's practice result")}
              </Dialog.Title>
            ) : (
              <WindowHeader step={shown} busy={run.busy} texts={texts} onPause={close}>
                <SoundSwitch sound={sound} t={lt} />
              </WindowHeader>
            )}
            <div className="rita-ex-body">
              <WordSounds sound={sound}>
                {held ? (
                  <QuestionView
                    key={`held-${held.item.id}`}
                    item={held.item}
                    step={held.step}
                    run={run}
                    held={held}
                    onNext={() => setHeld(null)}
                  />
                ) : step.phase === "section_result" ? (
                  <SectionResult step={step} run={run} />
                ) : step.item && texts.waiting(questionTexts(texts.code, step)) ? (
                  <QuestionSkeleton />
                ) : step.item ? (
                  <QuestionView
                    key={`${step.item.id}-${step.tries}`}
                    item={step.item}
                    step={step}
                    run={run}
                    held={null}
                    onChoose={(chosen) => {
                      lastChosen.current = chosen;
                    }}
                  />
                ) : alone ? (
                  finished ? (
                    alone.finish
                  ) : (
                    <Between run={run} />
                  )
                ) : null}
              </WordSounds>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {!alone &&
        step.paused &&
        (ITEM_PHASES.has(step.phase) || step.phase === "section_result") && (
          <PausedBar step={step} run={run} />
        )}
    </>
  );
}

export type AloneWindow = {
  open: boolean;
  onClose: () => void;
  /** What the window shows once the lesson's practice is over. */
  finish: ReactNode;
};

const TAUGHT = { dir: "ltr", lang: "en" } as const;
const SKELETON = "animate-pulse rounded-lg bg-[var(--pp-grey)] motion-reduce:animate-none";

/** The question's place while it is put in the learner's language. */
function QuestionSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status">
      <span className="sr-only">{lt("عم نجهّز السؤال…", "Getting the question…")}</span>
      <span className={`h-5 w-2/5 ${SKELETON}`} />
      <span className={`h-12 w-full ${SKELETON}`} />
      <span className={`h-40 w-full ${SKELETON}`} />
    </div>
  );
}

/** Between two parts the window waits for the next question, or offers to ask for it again. */
function Between({ run }: { run: LessonRunHandle }) {
  if (run.failed)
    return (
      <div role="alert" className="rita-ex-alert">
        <span>{lt("انقطع الاتصال. جرّب كمان مرة.", "The connection dropped. Try again.")}</span>
        <button
          type="button"
          className="rita-btn rita-btn-soft rita-btn-sm gap-1.5"
          onClick={() => void run.retry()}
        >
          <RotateCcw size={15} aria-hidden="true" />
          {lt("أعد المحاولة", "Try again")}
        </button>
      </div>
    );
  return (
    <p className="grid min-h-40 place-items-center" role="status">
      <Loader2 className="animate-spin text-[var(--pp-muted)]" aria-hidden="true" />
      <span className="sr-only">{lt("عم نجهّز السؤال…", "Getting the question…")}</span>
    </p>
  );
}

function WindowHeader({
  step,
  busy,
  texts,
  onPause,
  children,
}: {
  step: LessonStep;
  busy: boolean;
  texts: SeenTexts;
  onPause: () => void;
  children?: ReactNode;
}) {
  const section = step.section;
  const progress = step.item_count ? (step.item_number - 1) / step.item_count : 1;
  const title =
    texts.say(
      section?.title_ar,
      section?.title_en || section?.title,
      taughtOf(section?.title_ar, section?.title),
    ) ||
    section?.title ||
    lt("تمرين", "Practice");
  // On its way with the question under it: its place stays empty rather than change its words.
  const waiting = texts.waiting(sectionTitle(texts.code, section));
  return (
    <header className="rita-ex-header">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-[var(--pp-muted)]">
            {section
              ? lt(
                  `الجزء ${section.index + 1} من ${section.count}`,
                  `Part ${section.index + 1} of ${section.count}`,
                )
              : ""}
            {section ? " · " : ""}
            {phaseLabel(step)}
          </p>
          <Dialog.Title className="mt-0.5 truncate text-[18px] font-bold leading-snug text-[var(--pp-ink)]">
            {waiting ? "\u00a0" : title}
          </Dialog.Title>
        </div>
        {children}
        <button
          type="button"
          onClick={onPause}
          disabled={busy}
          className="rita-btn rita-btn-soft rita-btn-sm shrink-0 gap-1.5"
        >
          <Pause size={15} aria-hidden="true" />
          {lt("إيقاف مؤقت", "Pause")}
        </button>
      </div>
      {step.item_count > 0 && (
        <div className="mt-3 flex items-center gap-3">
          <div
            className="rita-ex-progress"
            role="progressbar"
            aria-label={lt("التقدم في هذا الجزء", "Progress in this part")}
            aria-valuemin={0}
            aria-valuemax={step.item_count}
            aria-valuenow={step.item_number - 1}
          >
            <span style={{ transform: `scaleX(${progress})` }} />
          </div>
          <p className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--pp-muted)]">
            {lt(
              `سؤال ${step.item_number} من ${step.item_count}`,
              `Question ${step.item_number} of ${step.item_count}`,
            )}
          </p>
        </div>
      )}
    </header>
  );
}

/** The prompt with its gap drawn as a line, read left to right inside the Arabic window. */
function Prompt({ item, filled, texts }: { item: PublicItem; filled: string; texts: SeenTexts }) {
  if (item.template === "meaning_choice") {
    return (
      <p dir="ltr" lang="en" className="rita-ex-prompt text-center">
        <ReadText text={item.word ?? ""} />
        <SoundLine text={item.word ?? ""} />
      </p>
    );
  }
  if (item.template === "syllable_tiles") {
    // The word itself is the answer, so the learner sees its meaning (and later hears it).
    const clue = texts.say(item.clue_ar, item.clue_en);
    return clue ? (
      <p {...textLanguage(clue, texts.code)} className="rita-ex-prompt rita-ex-clue">
        {clue}
      </p>
    ) : null;
  }
  if (item.template === "word_order") return null;
  const [before, after] = texts.say(item.prompt).split("___");
  const whole = `${before}${filled}${after ?? ""}`;
  return (
    <p dir="ltr" lang="en" className="rita-ex-prompt">
      <ReadText text={before} whole={whole} />
      <span className={`rita-ex-gap ${filled ? "is-filled" : ""}`}>
        {filled ? <ReadText text={filled} whole={whole} at={before.length} /> : " "}
      </span>
      <ReadText text={after ?? ""} whole={whole} at={whole.length - (after ?? "").length} />
      <SoundLine text={`${before}${filled || "…"}${after ?? ""}`} />
    </p>
  );
}

function QuestionView({
  item,
  step,
  run,
  held,
  onChoose,
  onNext,
}: {
  item: PublicItem;
  step: LessonStep;
  run: LessonRunHandle;
  held: Held | null;
  onChoose?: (chosen: Chosen) => void;
  onNext?: () => void;
}) {
  const [placed, setPlaced] = useState<string[]>(
    held?.chosen?.kind === "tiles" ? held.chosen.ids : [],
  );
  const [pending, setPending] = useState<Chosen | null>(null);
  const lastChoice = useRef<Chosen | null>(held?.chosen ?? null);
  const feedback = held?.feedback ?? (step.feedback?.item_id === item.id ? step.feedback : null);
  const locked = Boolean(held) || run.busy;
  const usesTiles = item.template === "word_order" || item.template === "syllable_tiles";
  const tileText = useMemo(
    () => new Map(item.tiles.map((tile) => [tile.id, tile.text])),
    [item.tiles],
  );

  const submit = useCallback(
    async (chosen: Chosen) => {
      if (locked) return;
      lastChoice.current = chosen;
      onChoose?.(chosen);
      setPending(chosen);
      const response =
        chosen.kind === "choice"
          ? { kind: "choice" as const, value: chosen.value }
          : { kind: "tiles" as const, order: chosen.ids };
      await run.answer(item.id, response, "tap");
      setPending(null);
    },
    [item, locked, onChoose, run],
  );

  // Number keys pick an option; Enter confirms the tiles.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (locked || event.altKey || event.ctrlKey || event.metaKey) return;
      const index = Number(event.key) - 1;
      if (item.options.length && index >= 0 && index < item.options.length) {
        event.preventDefault();
        void submit({ kind: "choice", value: item.options[index] });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item.options, locked, submit]);

  // How the answers read; `item.options` is what is compared and sent.
  const { texts } = run;
  const labels = optionsShown(texts.seen, item.options, exerciseOptions(texts.code, item));
  const labelOf = (option: string) => labels[item.options.indexOf(option)] ?? option;
  const instruction =
    texts.say(item.instruction_ar, item.instruction_en) ||
    lt("رتّب الكلمات", "Put the words in order");

  const chosenValue =
    (held?.chosen?.kind === "choice" && held.chosen.value) ||
    (pending?.kind === "choice" && pending.value) ||
    (feedback && lastChoice.current?.kind === "choice" ? lastChoice.current.value : "");
  const filled =
    feedback?.settled && item.template === "choice_fill" ? feedback.answer : chosenValue || "";

  return (
    <div className="flex flex-col gap-5">
      {(item.instruction_ar || item.instruction_en || item.template === "word_order") && (
        <p
          className="text-[15px] font-semibold text-[var(--pp-muted)]"
          {...textLanguage(instruction, texts.code)}
        >
          {instruction}
        </p>
      )}
      <NoSoundWhen when={asksReading(item.prompt) && !feedback?.settled}>
        <Prompt
          item={item}
          filled={item.template === "choice_fill" && filled ? labelOf(filled) : ""}
          texts={texts}
        />

        {item.options.length > 0 && (
          <div
            role="group"
            aria-label={lt("الخيارات", "Choices")}
            className="rita-ex-options"
            dir="ltr"
          >
            {item.options.map((option, index) => {
              const isChosen = chosenValue === option;
              const isAnswer = Boolean(feedback?.settled && feedback.answer === option);
              const state = isAnswer
                ? "right"
                : isChosen &&
                    feedback &&
                    feedback.status !== "unclear" &&
                    feedback.status !== "hint"
                  ? "wrong"
                  : isChosen
                    ? "chosen"
                    : "idle";
              return (
                <button
                  key={option}
                  type="button"
                  data-state={state}
                  disabled={locked}
                  aria-pressed={isChosen}
                  onClick={() => void submit({ kind: "choice", value: option })}
                  className="rita-ex-option"
                  dir="auto"
                >
                  <span className="rita-ex-key" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-start">
                    {labels[index] === option ? <ReadText text={option} /> : labels[index]}
                    <SoundLine text={option} />
                  </span>
                  {pending?.kind === "choice" && pending.value === option && (
                    <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  )}
                  {state === "right" && (
                    <Check size={20} aria-label={lt("الجواب الصحيح", "Right answer")} />
                  )}
                  {state === "wrong" && <X size={20} aria-label={lt("مش هاد", "Not this one")} />}
                </button>
              );
            })}
          </div>
        )}
      </NoSoundWhen>

      {usesTiles && (
        <TileBuilder
          item={item}
          placed={placed}
          tileText={tileText}
          locked={locked}
          onPlace={(id) => setPlaced((list) => [...list, id])}
          onRemove={(id) => setPlaced((list) => list.filter((value) => value !== id))}
          settled={feedback?.settled ? feedback : null}
        />
      )}

      <FeedbackLine feedback={feedback} item={item} texts={texts} labelOf={labelOf} />

      {run.failed && !held && (
        <div role="alert" className="rita-ex-alert">
          <span>
            {lt("ما وصل جوابك. جرّب كمان مرة.", "Your answer didn't get through. Try again.")}
          </span>
          <button
            type="button"
            className="rita-btn rita-btn-soft rita-btn-sm gap-1.5"
            onClick={() => void run.retry()}
          >
            <RotateCcw size={15} aria-hidden="true" />
            {lt("أعد الإرسال", "Send again")}
          </button>
        </div>
      )}

      <div className="rita-ex-actions">
        {held ? (
          <button type="button" className="rita-btn rita-btn-primary" onClick={onNext}>
            {lt("التالي", "Next")}
          </button>
        ) : (
          <>
            {usesTiles && (
              <button
                type="button"
                className="rita-btn rita-btn-primary gap-2"
                disabled={locked || placed.length !== item.tiles.length}
                onClick={() => void submit({ kind: "tiles", ids: placed })}
              >
                {pending?.kind === "tiles" && (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                )}
                {lt("تأكيد", "Check")}
              </button>
            )}
            <button
              type="button"
              className="rita-btn rita-btn-quiet rita-btn-sm gap-1.5"
              disabled={locked || feedback?.status === "hint"}
              onClick={() => void run.send({ type: "hint", item_id: item.id })}
            >
              <Lightbulb size={15} aria-hidden="true" />
              {lt("تلميح", "Hint")}
            </button>
            {step.allowed.includes("reveal") && (
              <button
                type="button"
                className="rita-btn rita-btn-quiet rita-btn-sm"
                disabled={locked}
                onClick={() => void run.send({ type: "reveal", item_id: item.id })}
              >
                {lt("أظهر الجواب", "Show answer")}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TileBuilder({
  item,
  placed,
  tileText,
  locked,
  onPlace,
  onRemove,
  settled,
}: {
  item: PublicItem;
  placed: string[];
  tileText: Map<string, string>;
  locked: boolean;
  onPlace: (id: string) => void;
  onRemove: (id: string) => void;
  settled: Feedback | null;
}) {
  const bank = item.tiles.filter((tile) => !placed.includes(tile.id));
  // Once the question is finished without a right answer, the line shows the right order.
  if (settled && settled.status !== "correct") {
    const words = item.template === "syllable_tiles" ? [settled.answer] : settled.answer.split(" ");
    return (
      <div className="rita-ex-line" dir="ltr" aria-label={lt("الترتيب الصحيح", "Right order")}>
        {words.map((word, index) => (
          <span key={`${word}-${index}`} className="rita-ex-tile is-answer">
            <ReadText text={word} />
            <SoundLine text={word} />
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4" dir="ltr">
      <div
        className="rita-ex-line"
        aria-label={
          item.template === "syllable_tiles"
            ? lt("الكلمة اللي ركّبتها", "The word you built")
            : lt("الجملة اللي رتّبتها", "The sentence you built")
        }
        aria-live="polite"
      >
        {placed.length === 0 && (
          <span className="text-[15px] text-[var(--pp-muted)]" dir={lt("rtl", "ltr")}>
            {lt("اضغط على القطع بالترتيب", "Tap the pieces in order")}
          </span>
        )}
        {placed.map((id) => (
          <button
            key={id}
            type="button"
            className="rita-ex-tile is-placed"
            disabled={locked}
            onClick={() => onRemove(id)}
            aria-label={lt(
              `${tileText.get(id)}، اضغط لترجيعها`,
              `${tileText.get(id)}, tap to put it back`,
            )}
          >
            <ReadText text={tileText.get(id) ?? ""} />
            <SoundLine text={tileText.get(id) ?? ""} />
          </button>
        ))}
      </div>
      <div className="rita-ex-bank" role="group" aria-label={lt("القطع", "Pieces")}>
        {bank.map((tile) => (
          <button
            key={tile.id}
            type="button"
            className="rita-ex-tile"
            disabled={locked}
            onClick={() => onPlace(tile.id)}
          >
            <ReadText text={tile.text} />
            <SoundLine text={tile.text} />
          </button>
        ))}
      </div>
    </div>
  );
}

function FeedbackLine({
  feedback,
  item,
  texts,
  labelOf,
}: {
  feedback: Feedback | null;
  item: PublicItem;
  texts: SeenTexts;
  /** An answer as the learner reads it. */
  labelOf: (option: string) => string;
}) {
  if (!feedback || feedback.item_id !== item.id) return <p role="status" className="sr-only" />;
  let tone: "right" | "wrong" | "info" = "info";
  let title = "";
  let answer = "";
  const { ar, en } = feedbackText(feedback);
  let body = texts.say(ar, en);
  switch (feedback.status) {
    case "correct":
      tone = "right";
      title = lt("صح", "Right");
      break;
    case "wrong":
      tone = "wrong";
      title = lt("مش هيك، جرّب مرة ثانية", "Not quite, try again");
      break;
    case "revealed":
      tone = "wrong";
      title = lt("الجواب الصحيح:", "The right answer:");
      answer = labelOf(feedback.answer);
      break;
    case "hint":
      title = lt("تلميح", "Hint");
      body ||= lt(
        "فكّر بالفاعل: مين عم نحكي عنه؟",
        "Think about the subject: who are we talking about?",
      );
      break;
    case "unclear":
      title =
        feedback.unclear_reason === "tap_to_answer"
          ? lt(
              "هاد التمرين بالضغط، رتّب القطع",
              "This one is answered by tapping: put the pieces in order",
            )
          : lt("ما سمعتها منيح، اضغط على الخيار", "I didn't catch that, tap your choice");
      break;
  }
  return (
    <div role="status" className="rita-ex-feedback" data-tone={tone}>
      <p className="flex items-center gap-2 font-bold">
        {tone === "right" && <Check size={18} aria-hidden="true" />}
        {tone === "wrong" && <X size={18} aria-hidden="true" />}
        {tone === "info" && <Lightbulb size={18} aria-hidden="true" />}
        <span>{title}</span>
        {answer && (
          <bdi {...(answer === feedback.answer ? TAUGHT : textLanguage(answer, texts.code))}>
            {answer === feedback.answer ? <ReadText text={answer} /> : answer}
          </bdi>
        )}
      </p>
      {texts.waiting(feedbackTexts(texts.code, feedback)) ? (
        <span className={`mt-2 block h-5 w-3/4 ${SKELETON}`} />
      ) : (
        body && <ChatText text={body} className="mt-1 text-[15px] leading-relaxed" />
      )}
    </div>
  );
}

function SectionResult({ step, run }: { step: LessonStep; run: LessonRunHandle }) {
  const result = step.section_result;
  if (!result) return null;
  const title =
    result.outcome === "passed"
      ? lt("ممتاز، خلصنا هالجزء", "Great, this part is done")
      : result.outcome === "passed_after_help"
        ? lt("تمام، بعد المراجعة صارت أوضح", "Good, the review made it clearer")
        : lt("بنكمل، وبنرجع لهالنقطة بالمراجعة", "Let's go on, we'll come back to this in review");
  const last = step.section && step.section.index + 1 >= step.section.count;
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <p className="text-[44px] font-bold leading-none tabular-nums text-[var(--pp-ink)]">
        {result.first_try}{" "}
        <span className="text-[24px] text-[var(--pp-muted)]">
          {lt(`من ${result.asked}`, `of ${result.asked}`)}
        </span>
      </p>
      <p className="text-[15px] font-semibold text-[var(--pp-muted)]">
        {lt("صح من أول مرة، بدون مساعدة", "Right the first time, without help")}
      </p>
      <p role="status" className="text-[20px] font-bold text-[var(--pp-ink)]">
        {title}
      </p>
      <button
        type="button"
        className="rita-btn rita-btn-primary mt-2 gap-2"
        disabled={run.busy}
        onClick={() => void run.send({ type: "ready" })}
      >
        {run.busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
        {last ? lt("للملخص", "To the summary") : lt("للجزء الجاي", "To the next part")}
      </button>
    </div>
  );
}

function PausedBar({ step, run }: { step: LessonStep; run: LessonRunHandle }) {
  return (
    <div
      className="rita-ex-paused edith-premium"
      dir={lt("rtl", "ltr")}
      role="region"
      aria-label={lt("التمرين متوقف", "Practice paused")}
    >
      <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">
        {lt("التمرين متوقف", "Practice paused")}
        {step.item_count
          ? lt(
              ` · سؤال ${step.item_number} من ${step.item_count}`,
              ` · question ${step.item_number} of ${step.item_count}`,
            )
          : ""}
      </p>
      <button
        type="button"
        className="rita-btn rita-btn-primary rita-btn-sm gap-1.5"
        disabled={run.busy}
        onClick={() => void run.send({ type: "resume" })}
      >
        <Play size={15} aria-hidden="true" />
        {lt("كمّل", "Continue")}
      </button>
    </div>
  );
}
