// The free conversation's call window (Dec 2026, owner: "no hold button; a window that connects,
// black, attractive"). It opens by itself as a conversation opens (new or old) and connects at
// once. A new conversation (or one with no flashcards place yet) first asks where its sentences
// are saved; choosing the sub-subject is the tap that starts the call. While connecting, the home
// field's marks in white ring out from Uzywa's cube like a phone ringing; the steps under her name
// follow the real connection. Answered: one last ring, «يوزيوا معك», and the window leaves. If the
// browser held the sound back (iPad Safari), it waits for one tap that lets Uzywa be heard.
import { useEffect, useRef, useState } from "react";
import { SplashField } from "@/components/language/SplashField";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { CardPlacePicker } from "@/components/rita/CardPlacePicker";
import type { CardPlace } from "@/lib/free-talk-cards";
import "./call-window.css";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";

export type CallWindowState = "pick" | "connecting" | "waiting" | "ready" | "failed";

/** How long «يوزيوا معك» shows before the window leaves, and how long it takes to leave. */
const ANSWERED_MS = 900;
const LEAVE_MS = 420;

const STEPS = ["بنجهّز المحادثة", "بنفتح الخط", "يوزيوا عم تصحى"] as const;
const STEPS_EN = ["Getting the chat ready", "Opening the line", "Uzywa is waking up"] as const;

export function CallWindow({
  state,
  place,
  onPlace,
  soundBlocked = false,
  error,
  onSound,
  onRetry,
  onClose,
  onDone,
}: {
  state: CallWindowState;
  place: CardPlace | null;
  /** The place is chosen in the window: the call starts in the same tap. */
  onPlace: (place: CardPlace) => void;
  /** Answered, but the browser held the sound back: one tap lets her be heard. */
  soundBlocked?: boolean;
  error?: string;
  onSound: () => void;
  onRetry: () => void;
  /** «سكّر»: no call, the conversation stays to read. */
  onClose: () => void;
  /** Answered and heard: the window has left. */
  onDone: () => void;
}) {
  const cube = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLDivElement>(null);
  // The cube's sound levels: the window has no sound of its own, so they stay still.
  const levels = useRef({ input: 0, output: 0 });

  // The steps follow the connection: the first while the conversation and the line are made,
  // the second once that has run a moment, the third while Uzywa joins (waiting).
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (state === "connecting") {
      setStep(0);
      const timer = window.setTimeout(() => setStep(1), 1300);
      return () => window.clearTimeout(timer);
    }
    if (state === "waiting") setStep(2);
    if (state === "ready") setStep(3);
  }, [state]);

  // Answered and heard: «يوزيوا معك» for a moment, then the window leaves.
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (state !== "ready" || soundBlocked) return;
    const leave = window.setTimeout(() => setLeaving(true), ANSWERED_MS);
    const done = window.setTimeout(() => doneRef.current(), ANSWERED_MS + LEAVE_MS);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(done);
    };
  }, [state, soundBlocked]);

  const calling = state === "connecting" || state === "waiting";
  const { t, value: learner } = useLearnerLanguage();
  const steps = learner === "en" ? STEPS_EN : STEPS;
  const title =
    state === "ready"
      ? soundBlocked
        ? t("يوزيوا ردّت", "Uzywa answered")
        : t("يوزيوا معك", "Uzywa is with you")
      : state === "failed"
        ? t("ما زبط الاتصال", "The call didn't connect")
        : t("عم نتصل بيوزيوا", "Calling Uzywa");

  return (
    <div className="cw" data-leaving={leaving ? "" : undefined}>
      <section
        className="cw-card"
        role="dialog"
        aria-modal="true"
        aria-label={t("الاتصال بيوزيوا", "Calling Uzywa")}
        dir={learner === "en" ? "ltr" : "rtl"}
        data-state={state}
      >
        {state === "pick" ? (
          <div className="cw-pick" key="pick">
            <SplashField origin={cube} quiet={words} tone="white" />
            <span ref={cube} className="cw-pick-cube" aria-hidden="true">
              <RitaCube levelsRef={levels} mode="idle" label="" />
            </span>
            <div ref={words} className="cw-pick-body">
              <p className="cw-kicker">{t("قبل ما نتصل", "Before we call")}</p>
              <h2 className="cw-title">
                {t("وين نحفظ جمل هالمحادثة؟", "Where should this chat's sentences be saved?")}
              </h2>
              <p className="cw-lead">
                {t(
                  "اختار موضوع وموضوع فرعي من الفلاش كاردز. أول ما تختار، بنتصل بيوزيوا.",
                  "Pick a topic and a subtopic from your flashcards. As soon as you pick, we call Uzywa.",
                )}
              </p>
              <CardPlacePicker value={null} onChange={onPlace} title="" hint="" dark />
            </div>
            <button type="button" className="cw-close-link" onClick={onClose}>
              {t("سكّر واقرأ المحادثة بس", "Close and just read the chat")}
            </button>
          </div>
        ) : (
          <div className="cw-call" key="call">
            <SplashField
              origin={cube}
              quiet={words}
              tone="white"
              ringEvery={state === "failed" ? undefined : 1.2}
              answered={state === "ready"}
            />
            <span ref={cube} className="cw-cube" aria-hidden="true">
              <RitaCube
                levelsRef={levels}
                mode={state === "ready" ? "listening" : calling ? "thinking" : "idle"}
                label=""
              />
            </span>
            <div ref={words} className="cw-words" aria-live="polite">
              <h2 className="cw-title" key={title}>
                {title}
                {calling && <span className="cw-dots" aria-hidden="true" />}
              </h2>
              {state === "failed" ? (
                <p className="cw-step" role="alert">
                  {error || t("تأكد من النت وجرّب كمان مرة.", "Check your internet and try again.")}
                </p>
              ) : state === "ready" && soundBlocked ? (
                <p className="cw-step">
                  {t(
                    "المتصفح وقّف الصوت. كبسة وحدة وبتسمعها.",
                    "The browser blocked the sound. One tap and you'll hear her.",
                  )}
                </p>
              ) : (
                <p className="cw-step" key={step}>
                  {state === "ready"
                    ? t("احكي أول جملة", "Say your first sentence")
                    : steps[Math.min(step, 2)]}
                </p>
              )}
              {state !== "failed" && (
                <ol className="cw-steps" aria-hidden="true">
                  {STEPS.map((_, index) => (
                    <li
                      key={index}
                      data-done={step > index ? "" : undefined}
                      data-now={step === index ? "" : undefined}
                    />
                  ))}
                </ol>
              )}
            </div>
            {place && state !== "failed" && (
              <p className="cw-place">
                {t("الجمل بتنحفظ في", "Sentences are saved in")}{" "}
                <b dir="auto">
                  {place.subject} / {place.sub}
                </b>
              </p>
            )}
            <div className="cw-actions">
              {state === "failed" ? (
                <>
                  <button type="button" className="cw-btn" onClick={onRetry}>
                    {t("جرّب كمان مرة", "Try again")}
                  </button>
                  <button type="button" className="cw-btn is-quiet" onClick={onClose}>
                    {t("سكّر", "Close")}
                  </button>
                </>
              ) : state === "ready" && soundBlocked ? (
                <button type="button" className="cw-btn is-sound" onClick={onSound}>
                  {t("اكبس عشان تسمع يوزيوا", "Tap to hear Uzywa")}
                </button>
              ) : calling ? (
                <button type="button" className="cw-close-link" onClick={onClose}>
                  {t("سكّر واقرأ المحادثة بس", "Close and just read the chat")}
                </button>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
