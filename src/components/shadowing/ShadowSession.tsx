import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Languages,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Turtle,
  X,
} from "lucide-react";
import {
  hearingMode,
  LAST_WORDS_MS,
  listen,
  repeatSounds,
  type Hearing,
} from "@/components/repeat/repeat-voice";
import { restAudio, wakeAudio } from "@/lib/voice/audio";
import { prepareVoice, sayText, SLOW, type SaidBy } from "@/lib/voice/free-voice";
import { voiceTrouble, watchDownload } from "@/lib/voice/maker";
import type { ShadowItem } from "@/lib/shadowing/cards";
import { judge, type Judged, type JudgedWord } from "@/lib/shadowing/judge";
import type { Outcome } from "@/lib/shadowing/progress";
import { hasName, soundName, soundTip } from "@/lib/shadowing/tips";
import { shownWords, spokenLength } from "@/lib/shadowing/words";
import { CardWords, plainText } from "./CardText";
import type { Light } from "./Pages";

type Lang = "en" | "ar";
type Phase = "loading" | "speaking" | "listening" | "judged" | "paused" | "right";
/**
 * "mute": the voice would not sound, and the browser wants a tap before it does. "no-voice": nothing
 * on this device can say the card. "language": the device cannot hear the language.
 */
type Problem = null | "denied" | "off" | "failed" | "mute" | "no-voice" | "language";

/** How one card of the session went: its result, and the sound that gave trouble. */
export type ShadowResult = { item: ShadowItem; outcome: Outcome; sound: string | null };

/** Silence this long ends a try: before the first word, in the middle, and once all was said. */
const FIRST_WORD_MS = 6500;
const AFTER_WORD_MS = 2200;
const ALL_SAID_MS = 900;
const NEXT_AFTER_MS = 750;
/** How many cards ahead get their voice ready. */
const AHEAD = 3;

type Turn = { item: ShadowItem; again: boolean };
type Run = { abort: AbortController; hearing: Hearing | null; timers: number[] };

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A player fills the screen: the page behind it neither scrolls nor bounces while it is open. */
export function useStage() {
  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.documentElement.classList.add("sh-open");
    return () => {
      document.documentElement.classList.remove("sh-open");
      restAudio();
    };
  }, []);
}

type Say = (en: string, ar: string) => string;
/** The voice's one download, while a card waits for it. */
export const bringing = (share: number, t: Say) =>
  t(
    `Only the first time: bringing the voice to your device, ${Math.round(share * 100)}%`,
    `أول مرة بس: عم ننزّل الصوت على جهازك، ${Math.round(share * 100)}%`,
  );
/** Why a card cannot be heard here, and what the learner can do about it. */
export function noVoice(lang: ShadowItem["lang"], t: Say): string {
  if (lang === "ja" || lang === "ko")
    return t(
      "Nobody recorded this text, and your device has no voice for this language. You can add one in its settings.",
      "هالنص مش مسجّل، وجهازك ما فيه صوت لهاللغة. بتقدر تضيفه من إعدادات الجهاز.",
    );
  return voiceTrouble() === "line"
    ? t(
        "Nobody recorded this text. Our voice can say it, but it is a big file: open this page once on Wi-Fi.",
        "هالنص مش مسجّل. صوتنا بيقدر يحكيه، بس ملفه كبير: افتح الصفحة مرة على واي فاي.",
      )
    : t(
        "Nobody recorded this text, and we could not get our voice ready on your device.",
        "هالنص مش مسجّل، وما قدرنا نجهّز صوتنا على جهازك.",
      );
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
  scope,
  items,
  onOutcome,
  onFinished,
  onQuit,
}: {
  lang: Lang;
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
  /** How each card that is behind went: the lights at the top. */
  const [lights, setLights] = useState<Light[]>([]);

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
      setLights((before) => [
        ...before,
        isRight(outcome) ? "lit" : outcome === "wrong" ? "amber" : "dim",
      ]);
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
      const { text, lang: speech } = turns[at].item;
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
        maxMs: 3000 + spokenLength(text) * 800,
        onHeard: (words) => {
          if (settled || !live()) return;
          if (words !== heard && hearingMode() === "live") {
            const all = spokenLength(words) >= spokenLength(text);
            silence(all ? ALL_SAID_MS : AFTER_WORD_MS);
          }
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
    [move, newRun, record, turns],
  );

  const say = useCallback(
    (at: number) => {
      const current = newRun();
      const { text, lang: speech } = turns[at].item;
      setJudged(null);
      setProblem(null);
      setLit(0);
      setPhase("loading");
      void sayText(text, speech, {
        signal: current.abort.signal,
        pace: slowRef.current ? SLOW : 1,
        onStart: (by) => {
          setSaidBy(by);
          setPhase("speaking");
          // Only now, so the card on the screen is never kept waiting by the ones after it.
          turns
            .slice(at + 1, at + 1 + AHEAD)
            .forEach((next) => void prepareVoice(next.item.text, next.item.lang));
        },
        onWord: setLit,
      }).then((how) => {
        if (run.current !== current || current.abort.signal.aborted) return;
        // Nothing was heard, so there is nothing to say back yet.
        if (how === "blocked" || how === "no-voice") {
          setProblem(how === "blocked" ? "mute" : "no-voice");
          setPhase("paused");
        } else hear(at);
      });
    },
    [hear, newRun, turns],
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
  }, [index]);
  useEffect(() => stopRun, [stopRun]);
  useStage();
  useEffect(() => watchDownload(setDownload), []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (standing.current) return;
      secondsRef.current += 1;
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
  const speech = item.lang;
  const shown = useMemo(() => shownWords(item.text), [item.text]);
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
      ? t("Getting ready…", "عم نجهّز…")
      : phase === "speaking"
        ? t("Listen…", "اسمع…")
        : phase === "listening"
          ? t("Say it back…", "كرر العبارة…")
          : phase === "right"
            ? t("Well done! That's right", "أحسنت! طلعت صح")
            : phase === "paused"
              ? problem === "mute"
                ? t("Tap ▶ to hear it", "اضغط ▶ عشان تسمعها")
                : problem === "no-voice"
                  ? t("No voice for this card here", "ما في صوت لهالكرت هون")
                  : t("Paused", "متوقف")
              : problem === "denied" || problem === "off"
                ? t("The microphone is off", "المايك مسكّر")
                : problem === "language"
                  ? t("This device can't hear this language", "هالجهاز ما بيسمع هاللغة")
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
  const sayAgain = () => {
    wakeAudio();
    say(index);
  };
  const leave = () => advance(index, tries.current ? "wrong" : "unheard");

  return (
    <div
      className="sh sh-play"
      role="region"
      aria-label={scope}
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
    >
      <header className="sh-top">
        <button
          type="button"
          onClick={onQuit}
          aria-label={t("Leave the session", "اطلع من الجلسة")}
        >
          <X aria-hidden="true" />
        </button>
        <Lights
          lights={lights}
          of={turns.length}
          done={Math.min(index, total)}
          total={total}
          label={t("Cards done", "الكروت اللي خلصت")}
        />
        <span className="sh-count" dir="ltr">
          {Math.min(index + 1, total)}/{total}
        </span>
      </header>

      <div className="sh-stage">
        <div className="sh-card" data-phase={phase}>
          <p className="sh-past" dir="ltr" data-right={past?.right || undefined}>
            {past && (
              <>
                {past.right && <Check strokeWidth={3} aria-hidden="true" />}
                <span lang={past.item.lang}>{plainText(past.item.text)}</span>
              </>
            )}
          </p>
          <div className="sh-body" key={index}>
            <p className="sh-tags">
              {again && <span>{t("Once more", "مرة ثانية")}</span>}
              {item.word && (
                <span>
                  {t("Your word", "كلمتك")}{" "}
                  <bdi dir="ltr" lang={speech}>
                    {plainText(item.word)}
                  </bdi>
                </span>
              )}
            </p>
            <p
              className="sh-line"
              dir="ltr"
              lang={speech}
              aria-label={plainText(item.text)}
              data-long={item.text.length > 48 || undefined}
            >
              <CardWords text={item.text} look={lookOf} />
            </p>
            {phase === "paused" && problem === "no-voice" && (
              <p className="sh-aside">{noVoice(speech, t)}</p>
            )}
            {item.meaning && (showMeaning || phase === "right") && (
              <p className="sh-meaning" dir="auto">
                {item.meaning}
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
                ) : problem === "language" ? (
                  <p>
                    {t(
                      "You can still listen to your cards: go back and choose Listen.",
                      "بتقدر تسمع كروتك: ارجع واختار «اسمع».",
                    )}
                  </p>
                ) : verdict === "silent" || problem ? (
                  <p>
                    {t(
                      "This doesn't count against you. Bring the microphone closer and try again.",
                      "ما بتنحسب عليك. قرّب المايك وجرّب كمان مرة.",
                    )}
                  </p>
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
                          {hasName(close.sound) ? (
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
                  <p>
                    {t(
                      "The words with dots under them didn't come through. Hear it slowly, then say it again.",
                      "الكلمات اللي تحتها نقط ما انسمعت. اسمعها على البطيء، وقولها مرة ثانية.",
                    )}
                  </p>
                )}
                {verdict !== "silent" && !problem && (
                  <button type="button" className="sh-mine" onClick={() => advance(index, "mine")}>
                    {t("I'm sure I said it right", "أنا متأكد إني قلتها صح")}
                  </button>
                )}
              </div>
            )}
          </div>
          {phase === "loading" && download !== null && download < 1 && (
            <p className="sh-aside">{bringing(download, t)}</p>
          )}
          {saidBy === "browser" && phase !== "loading" && (
            <p className="sh-aside">
              {download !== null
                ? t(
                    `Your device's voice for now. Ours is on its way: ${Math.round(download * 100)}%`,
                    `هاد صوت جهازك مؤقتًا. صوتنا بالطريق: ${Math.round(download * 100)}%`,
                  )
                : t("Your device's voice", "صوت جهازك")}
            </p>
          )}
        </div>
      </div>

      <footer className="sh-dock">
        <p className="sh-label" data-tone={tone} role="status">
          {label}
        </p>
        <div
          className="sh-controls"
          dir="ltr"
          role="group"
          aria-label={t("Card controls", "تحكم البطاقة")}
        >
          <button
            type="button"
            className="sh-slow"
            aria-pressed={slow}
            disabled={phase === "right"}
            onClick={() => {
              slowRef.current = !slow;
              setSlow(!slow);
              sayAgain();
            }}
          >
            <Turtle aria-hidden="true" />
            <span>{t("Slow", "بطيء")}</span>
          </button>
          <button
            type="button"
            onClick={sayAgain}
            disabled={phase === "right"}
            aria-label={t("Hear it again", "اسمعها كمان مرة")}
          >
            <RotateCcw aria-hidden="true" />
            <span>{t("Again", "كمان مرة")}</span>
          </button>
          <button
            type="button"
            className="is-main"
            data-tone={tone || undefined}
            disabled={phase === "right"}
            onClick={() => {
              if (!retry) {
                stopRun();
                setPhase("paused");
                return;
              }
              if (phase === "paused" && !tries.current) sayAgain();
              else {
                wakeAudio();
                hear(index);
              }
            }}
            aria-label={retry ? t("Try again", "جرّب كمان مرة") : t("Pause", "إيقاف")}
          >
            {phase === "right" ? (
              <Check aria-hidden="true" />
            ) : phase === "listening" ? (
              <Mic aria-hidden="true" />
            ) : phase === "judged" ? (
              <Mic aria-hidden="true" />
            ) : retry ? (
              <Play aria-hidden="true" />
            ) : (
              <Pause aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              wakeAudio();
              leave();
            }}
            disabled={phase === "right"}
            aria-label={t("Next card", "الكرت اللي بعده")}
          >
            <SkipForward aria-hidden="true" />
            <span>{t("Next", "اللي بعده")}</span>
          </button>
          <button
            type="button"
            className="sh-show"
            aria-pressed={showMeaning}
            disabled={!item.meaning || phase === "right"}
            onClick={() => setShowMeaning(!showMeaning)}
          >
            <Languages aria-hidden="true" />
            <span>{t("Meaning", "المعنى")}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

/** The session's page from above: a light for each card, lit as they are said right. */
export function Lights({
  lights,
  of,
  done,
  total,
  label,
}: {
  lights: Light[];
  of: number;
  done: number;
  total: number;
  label: string;
}) {
  return (
    <span
      className="sh-lights"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-label={label}
    >
      {Array.from({ length: of }, (_, n) => (
        <i
          key={n}
          data-light={lights[n]}
          data-now={n === lights.length || undefined}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
