import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Pause, Play, RotateCcw, SkipForward, X } from "lucide-react";
import { hearingMode, listen, repeatSounds, type Hearing } from "@/components/repeat/repeat-voice";
import { wakeAudio } from "@/lib/voice/audio";
import { prepareVoice, sayText, type SaidBy } from "@/lib/voice/free-voice";
import { watchDownload } from "@/lib/voice/maker";
import type { ShadowItem, ShadowLang } from "@/lib/shadowing/cards";
import { judge, type Judged, type JudgedWord } from "@/lib/shadowing/judge";
import type { Outcome } from "@/lib/shadowing/progress";
import { soundName, soundTip } from "@/lib/shadowing/tips";

type Lang = "en" | "ar";
type Phase = "loading" | "speaking" | "listening" | "judged" | "paused" | "right";
type Problem = null | "denied" | "off" | "failed";

/** How one card of the session went: its result, and the sound that gave trouble. */
export type ShadowResult = { item: ShadowItem; outcome: Outcome; sound: string | null };

/** Silence this long before the first word, or after the last new word, ends a try. */
const FIRST_WORD_MS = 8000;
const AFTER_WORD_MS = 2400;
/** The recogniser's last words can come a moment after it is told to stop. */
const LAST_WORDS_MS = 900;
const NEXT_AFTER_MS = 1200;
/** How many cards ahead get their voice ready. */
const AHEAD = 3;

type Turn = { item: ShadowItem; again: boolean };
type Run = { abort: AbortController; hearing: Hearing | null; timers: number[] };

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The word a hint can talk about: the first one that came out close. */
const closeWord = (judged: Judged | null): JudgedWord | null =>
  judged?.words.find((w) => w.state === "near") ?? null;
const isRight = (outcome: Outcome) =>
  outcome === "right" || outcome === "later" || outcome === "mine";
const bareWord = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/**
 * A session: the voice says a card, the learner says it back, and the page says which word or sound
 * to work on. Works like the Repeat game (and uses its ears); cards left with a mistake come once
 * more at the end.
 */
export function ShadowSession({
  lang,
  speech,
  scope,
  items,
  onOutcome,
  onFinished,
  onQuit,
}: {
  lang: Lang;
  speech: ShadowLang;
  scope: string;
  items: ShadowItem[];
  /** Told as each card ends, so leaving in the middle keeps what was done. */
  onOutcome: (item: ShadowItem, outcome: Outcome) => void;
  onFinished: (results: ShadowResult[], seconds: number) => void;
  onQuit: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const [turns, setTurns] = useState<Turn[]>(() => items.map((item) => ({ item, again: false })));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [lit, setLit] = useState(0);
  const [judged, setJudged] = useState<Judged | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [slow, setSlow] = useState(false);
  const [saidBy, setSaidBy] = useState<SaidBy>("voice");
  const [download, setDownload] = useState<number | null>(null);
  const [showMeaning, setShowMeaning] = useState(false);
  const [past, setPast] = useState<{ item: ShadowItem; right: boolean } | null>(null);
  const [seconds, setSeconds] = useState(0);

  const run = useRef<Run | null>(null);
  const slowRef = useRef(false);
  /** Tries on this card that were heard, and the first sound that went wrong in them. */
  const tries = useRef(0);
  const trouble = useRef<string | null>(null);
  const results = useRef<ShadowResult[]>([]);
  const secondsRef = useRef(0);
  const standing = useRef(false);
  standing.current = phase === "paused" || phase === "loading";
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const calls = useRef({ onOutcome, onFinished });
  calls.current = { onOutcome, onFinished };

  const stopRun = useCallback(() => {
    const current = run.current;
    run.current = null;
    if (!current) return;
    current.abort.abort();
    current.timers.forEach((id) => window.clearTimeout(id));
    current.hearing?.stop();
  }, []);
  const newRun = useCallback((): Run => {
    stopRun();
    run.current = { abort: new AbortController(), hearing: null, timers: [] };
    return run.current;
  }, [stopRun]);

  /** Writes a card's result down at once, so leaving the page a moment later does not lose it. */
  const record = useCallback(
    (at: number, outcome: Outcome) => {
      const { item, again } = turns[at];
      if (!again) results.current.push({ item, outcome, sound: trouble.current });
      // The second time round only a right answer counts: the slip was already written down.
      if (!again) calls.current.onOutcome(item, outcome);
      else if (isRight(outcome))
        calls.current.onOutcome(item, outcome === "mine" ? "mine" : "later");
    },
    [turns],
  );
  const move = useCallback(
    (at: number, outcome: Outcome) => {
      stopRun();
      const { item, again } = turns[at];
      let list = turns;
      if (!again && outcome === "wrong") {
        list = [...turns, { item, again: true }];
        setTurns(list);
      }
      setPast({ item, right: isRight(outcome) });
      if (at + 1 >= list.length) {
        repeatSounds.finished();
        calls.current.onFinished(results.current, secondsRef.current);
        return;
      }
      setIndex(at + 1);
    },
    [stopRun, turns],
  );
  const advance = useCallback(
    (at: number, outcome: Outcome) => {
      record(at, outcome);
      move(at, outcome);
    },
    [move, record],
  );

  const hear = useCallback(
    (at: number) => {
      const current = newRun();
      const { text } = turns[at].item;
      const live = () => run.current === current && !current.abort.signal.aborted;
      let heard = "";
      let settled = false;
      setPhase("listening");
      setJudged(null);
      setProblem(null);
      repeatSounds.listen();

      const settle = () => {
        if (settled || !live()) return;
        settled = true;
        current.timers.forEach((id) => window.clearTimeout(id));
        const result = judge(text, heard, speech);
        setJudged(result);
        if (result.verdict !== "silent") {
          tries.current += 1;
          trouble.current ??= closeWord(result)?.sound ?? null;
        }
        if (result.verdict !== "right") {
          setPhase("judged");
          return;
        }
        current.abort.abort();
        current.hearing?.stop();
        setPhase("right");
        repeatSounds.right();
        const outcome: Outcome = tries.current > 1 ? "later" : "right";
        record(at, outcome);
        const id = window.setTimeout(() => move(at, outcome), NEXT_AFTER_MS);
        run.current = { abort: new AbortController(), hearing: null, timers: [id] };
      };
      const silence = (ms: number) => {
        current.timers.forEach((id) => window.clearTimeout(id));
        current.timers = [
          window.setTimeout(() => {
            current.hearing?.stop();
            current.timers = [window.setTimeout(settle, LAST_WORDS_MS)];
          }, ms),
        ];
      };
      current.hearing = listen({
        lang: speech,
        maxMs: 3000 + text.split(" ").length * 800,
        onHeard: (words) => {
          if (settled || !live()) return;
          if (words !== heard && hearingMode() === "live") silence(AFTER_WORD_MS);
          heard = words;
          const soFar = judge(text, heard, speech);
          setJudged(soFar);
          if (soFar.verdict === "right") settle();
        },
        onEnd: (why) => {
          if (!live()) return;
          if (why !== "ended") setProblem(why);
          settle();
        },
      });
      if (hearingMode() === "live") silence(FIRST_WORD_MS);
    },
    [move, newRun, record, speech, turns],
  );

  const say = useCallback(
    (at: number) => {
      const current = newRun();
      const { text } = turns[at].item;
      setJudged(null);
      setProblem(null);
      setLit(0);
      setPhase("loading");
      void sayText(text, speech, {
        signal: current.abort.signal,
        slow: slowRef.current,
        onStart: (by) => {
          setSaidBy(by);
          setPhase("speaking");
          // Only now, so the card on the screen is never kept waiting by the ones after it.
          turns
            .slice(at + 1, at + 1 + AHEAD)
            .forEach((next) => void prepareVoice(next.item.text, speech));
        },
        onWord: setLit,
      }).then(() => {
        if (run.current === current && !current.abort.signal.aborted) hear(at);
      });
    },
    [hear, newRun, speech, turns],
  );

  // Each new card is said, then listened for. (`say` changes when a card is queued again; that must
  // not start the card on the screen over.)
  const sayRef = useRef(say);
  sayRef.current = say;
  useEffect(() => {
    tries.current = 0;
    trouble.current = null;
    setShowMeaning(false);
    sayRef.current(index);
    window.scrollTo({ top: 0 });
  }, [index]);
  useEffect(() => stopRun, [stopRun]);
  useEffect(() => watchDownload(setDownload), []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (standing.current) return;
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Leaving the tab stops the microphone; coming back waits for a tap. A card already said right
  // has only its move to the next one left, which must not be lost.
  useEffect(() => {
    const away = () => {
      if (!document.hidden || !run.current || phaseRef.current === "right") return;
      stopRun();
      setPhase((p) => (p === "judged" ? p : "paused"));
    };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, [stopRun]);

  const { item, again } = turns[index];
  const shown = useMemo(() => item.text.split(/\s+/).filter(Boolean), [item.text]);
  const total = items.length;
  const verdict = phase === "judged" ? judged?.verdict : null;
  const close = verdict === "close" || verdict === "missing" ? closeWord(judged) : null;
  const tip = close?.sound ? soundTip(close.sound, speech) : null;

  // The judge skips a lone punctuation mark, so its words are matched to the shown ones in order.
  let at = 0;
  const states = shown.map((word) => {
    if (!/[\p{L}\p{N}]/u.test(word)) return "ok";
    const state = judged?.words[at]?.state;
    at += 1;
    return state;
  });
  const lookOf = (n: number) => {
    if (phase === "speaking") return n < lit ? "on" : "";
    if (phase === "right") return "on";
    if (verdict === "silent" || phase === "loading") return "";
    if (phase === "paused") return "";
    if (states[n] === "ok") return "on";
    if (states[n] === "near") return phase === "judged" ? "near" : "";
    return phase === "judged" ? "miss" : "";
  };

  const label =
    phase === "loading"
      ? download !== null
        ? t(
            `Getting the voice onto your device, first time only (115 MB): ${Math.round(download * 100)}%`,
            `عم ننزّل الصوت على جهازك، أول مرة بس (115 ميجا): ${Math.round(download * 100)}%`,
          )
        : t("Getting the voice ready…", "عم نجهّز الصوت…")
      : phase === "speaking"
        ? t("Listen…", "اسمع…")
        : phase === "listening"
          ? t("Say it back…", "كرر العبارة…")
          : phase === "right"
            ? t("Well done! That's right", "أحسنت! طلعت صح")
            : phase === "paused"
              ? t("Paused", "متوقف")
              : problem === "denied" || problem === "off"
                ? t("The microphone is off", "المايك مسكّر")
                : verdict === "close"
                  ? t("Very close", "قريب كثير")
                  : verdict === "silent" || problem === "failed"
                    ? t("I didn't hear you well", "ما سمعتك منيح")
                    : t("Some words didn't come through", "في كلام ما انسمع");
  const tone =
    phase === "right"
      ? "good"
      : phase === "listening"
        ? "listen"
        : phase === "judged" && verdict !== "silent" && !problem
          ? "warn"
          : "";

  const retry = phase === "judged" || phase === "paused";
  const leave = () => advance(index, tries.current ? "wrong" : "unheard");

  return (
    <div className="sh sh-play" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <header className="sh-top">
        <button
          type="button"
          onClick={onQuit}
          aria-label={t("Leave the session", "اطلع من الجلسة")}
        >
          <X aria-hidden="true" />
        </button>
        <span>{scope}</span>
        <span className="sh-top-end" aria-hidden="true" />
      </header>

      <div className="sh-feed" data-help={phase === "judged" || undefined}>
        {past && (
          <div className="sh-card is-past">
            {past.right && (
              <span className="sh-tick">
                <Check strokeWidth={3} aria-hidden="true" />
              </span>
            )}
            <p className="sh-line" dir="ltr" lang={speech}>
              {past.item.text}
            </p>
            <p className="sh-meaning">{past.item.meaning}</p>
          </div>
        )}
        <div className="sh-card is-now" key={index} data-phase={phase}>
          {phase === "right" && (
            <span className="sh-tick is-new">
              <Check strokeWidth={3} aria-hidden="true" />
            </span>
          )}
          <p className="sh-label" data-tone={tone} role="status">
            {phase === "listening" && <span className="sh-mic" aria-hidden="true" />}
            {label}
          </p>
          {(item.word || again) && (
            <p className="sh-tags">
              {again && <span>{t("Once more", "مرة ثانية")}</span>}
              {item.word && (
                <span>
                  {t("Your word", "كلمتك")}{" "}
                  <bdi dir="ltr" lang={speech}>
                    {item.word}
                  </bdi>
                </span>
              )}
            </p>
          )}
          <p className="sh-line" dir="ltr" lang={speech} aria-label={item.text}>
            {shown.map((word, n) => (
              <span key={n} data-look={lookOf(n) || undefined}>
                {word}
                {n < shown.length - 1 ? " " : ""}
              </span>
            ))}
          </p>
          {item.meaning &&
            (showMeaning || phase === "right" ? (
              <p className="sh-meaning">{item.meaning}</p>
            ) : (
              <button type="button" className="sh-show" onClick={() => setShowMeaning(true)}>
                {t("Show translation", "إظهار الترجمة")}
              </button>
            ))}
          {saidBy === "browser" && phase !== "loading" && (
            <p className="sh-aside">
              {t(
                "This card is in your browser's own voice: ours isn't available on this device yet.",
                "هالكرت بصوت المتصفح، لأن صوتنا مش متوفر على هالجهاز لسا.",
              )}
            </p>
          )}

          {phase === "judged" && (
            <div className="sh-help">
              {problem === "denied" ? (
                <p>
                  {t(
                    "Allow the microphone for this site in the browser settings, then tap ▶.",
                    "اسمح للموقع يستخدم المايك من إعدادات المتصفح، وبعدين اضغط ▶.",
                  )}
                </p>
              ) : problem === "off" ? (
                <p>
                  {t(
                    "Turn on Dictation in the device settings (General, Keyboard), then tap ▶.",
                    "فعّل الإملاء (Dictation) من إعدادات الجهاز: عام، وبعدها لوحة المفاتيح، وبعدين اضغط ▶.",
                  )}
                </p>
              ) : verdict === "silent" || problem ? (
                <>
                  <p>{t("This doesn't count against you.", "ما بتنحسب عليك.")}</p>
                  <p>
                    {t(
                      "Bring the microphone closer or find a quieter spot, and try again.",
                      "قرّب المايك أو روح لمكان أهدى، وجرّب كمان مرة.",
                    )}
                  </p>
                </>
              ) : close ? (
                <>
                  <p>
                    {t("Heard:", "انسمعت:")}{" "}
                    <bdi dir="ltr" lang={speech}>
                      {close.heard}
                    </bdi>
                  </p>
                  {tip && close.sound && (
                    <p>
                      <b>
                        {close.sound === "length" || close.sound === "article" ? (
                          t(soundName(close.sound).en, soundName(close.sound).ar)
                        ) : (
                          <>
                            {t("Mind the", "انتبه لصوت")} <bdi dir="ltr">{close.sound}</bdi>
                          </>
                        )}
                        .
                      </b>{" "}
                      {t(tip.en, tip.ar)}
                    </p>
                  )}
                  {close.heard && (
                    <p className="sh-pair" dir="ltr">
                      {[bareWord(close.text), close.heard].map((word, n) => (
                        <button
                          key={word + n}
                          type="button"
                          className="sh-pill"
                          onClick={() => {
                            wakeAudio();
                            const current = newRun();
                            void sayText(word, speech, { signal: current.abort.signal });
                          }}
                        >
                          <Play size={14} aria-hidden="true" /> {word}
                        </button>
                      ))}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {t(
                      "The words with dots under them didn't come through.",
                      "الكلمات اللي تحتها نقط ما انسمعت.",
                    )}
                  </p>
                  <p>
                    {t(
                      "Hear it slowly, then say it again.",
                      "اسمعها على البطيء، وقولها مرة ثانية.",
                    )}
                  </p>
                </>
              )}
            </div>
          )}

          <div
            className="sh-controls"
            dir="ltr"
            role="group"
            aria-label={t("Card controls", "تحكم البطاقة")}
          >
            <button
              type="button"
              onClick={() => {
                wakeAudio();
                say(index);
              }}
              disabled={phase === "right"}
              aria-label={t("Hear it again", "اسمعها كمان مرة")}
            >
              <RotateCcw aria-hidden="true" />
            </button>
            {retry ? (
              <button
                type="button"
                className="is-main"
                onClick={() => {
                  wakeAudio();
                  if (phase === "paused" && !tries.current) say(index);
                  else hear(index);
                }}
                aria-label={t("Try again", "جرّب كمان مرة")}
              >
                <Play aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopRun();
                  setPhase("paused");
                }}
                disabled={phase === "right"}
                aria-label={t("Pause", "إيقاف")}
              >
                <Pause aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={leave}
              disabled={phase === "right"}
              aria-label={t("Next card", "الكرت اللي بعده")}
            >
              <SkipForward aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sh-slow"
              aria-pressed={slow}
              disabled={phase === "right"}
              onClick={() => {
                slowRef.current = !slow;
                setSlow(!slow);
                wakeAudio();
                say(index);
              }}
            >
              {t("Slow", "بطيء")}
            </button>
          </div>
          {phase === "judged" && verdict !== "silent" && !problem && (
            <button type="button" className="sh-mine" onClick={() => advance(index, "mine")}>
              {t("I'm sure I said it right", "أنا متأكد إني قلتها صح")}
            </button>
          )}
        </div>
      </div>

      <footer className="sh-bar">
        <span
          className="sh-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.min(index, total)}
          aria-label={t("Cards done", "الكروت اللي خلصت")}
        >
          <span style={{ transform: `scaleX(${index / turns.length})` }} />
        </span>
        <span dir="ltr">
          {Math.min(index + 1, total)}/{total} · {clock(seconds)}
        </span>
      </footer>
    </div>
  );
}
