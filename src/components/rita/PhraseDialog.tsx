import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Gauge, Loader2, Snail, Square, Target, Volume2, X, Zap } from "lucide-react";
import { explainPhrase } from "@/lib/rita-phrase.functions";
import { ttsHeaders } from "@/lib/tts-auth";
import {
  getPhraseAudio,
  cachedExplanation,
  playPhraseUrl,
  preparePhrase,
  speakPhrase,
  rememberExplanation,
  stopPhraseAudio,
} from "@/lib/phrase-cache";
import {
  cleanPhrase,
  explainFailureText,
  guessPhraseLang,
  type PhraseExplanation,
  type PronounceStyle,
} from "@/lib/rita-phrase";
import { COURSE_LANGUAGES, type CourseLanguage } from "@/lib/course-language";
import type { LearningItem } from "@/lib/rita-learning";
import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { DEVICE_VOICE, useStudioVoice } from "@/hooks/useStudioVoice";
import { currentSpokenLanguage } from "@/hooks/useLearnerLanguage";
import { learnerText as lt } from "@/lib/learner-language";
import { languageAttributes } from "@/lib/translate/answer-language";

/** The failure in the learner's language (the Arabic wording comes from rita-phrase). */
function failureText(reason: string): string {
  if (currentSpokenLanguage() === "ar") return explainFailureText(reason);
  if (reason === "used") return "Your Emith requests are used up.";
  if (reason === "rate_limited" || reason === "gateway_429")
    return "Too many requests right now. Wait a minute and try again.";
  return "The meaning didn't load.";
}

const STYLE_LABEL: Record<PronounceStyle, { label: string; hint: string }> = {
  fast: { label: "Fast", hint: "Natural speed" },
  slow: { label: "Slow", hint: "Clear and slow" },
  precise: { label: "Precise", hint: "Word by word" },
};

function StyleIcon({ style }: { style: PronounceStyle }) {
  if (style === "fast") return <Zap size={16} />;
  if (style === "slow") return <Snail size={16} />;
  return <Target size={16} />;
}

/**
 * The "tap a word" window: the phrase, its meaning, how it sounds, and
 * three ways to hear it. Everything is fetched once per device (see phrase-cache).
 * `onPlayingChange` lets the page mute the microphone while a clip plays.
 */
export function PhraseDialog({
  phrase,
  context = "",
  compact = false,
  learning,
  onClose,
  onPlayingChange,
  onWord,
  onReady,
}: {
  phrase: string;
  context?: string;
  /** A non-modal study card with one pronunciation action. */
  compact?: boolean;
  /** Set in a French, Spanish, Armenian, Japanese or Korean lesson: the meaning is asked for that language, and the browser says it (Armenian: the site's voice). */
  learning?: CourseLanguage;
  onClose: () => void;
  onPlayingChange?: (playing: boolean) => void;
  /** Called once per phrase with the word and its meaning, so it lands in the learner's Words list. */
  onWord?: (item: LearningItem) => void;
  /** Called once, the moment the meaning shows (Uzywa's recorded line plays then). */
  onReady?: () => void;
}) {
  // Without a plan the meaning takes Emith requests: the counter is read again after each one.
  const explainFn = useEmithServerFn(explainPhrase);
  const studioVoice = useStudioVoice();
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const text = cleanPhrase(phrase);
  // Meanings are in the learner's own language; those of each one are kept apart from the Arabic ones.
  const learner = currentSpokenLanguage();
  const written = languageAttributes(learner);
  const scope = `${learner === "ar" ? "" : `${learner}|`}${learning ? `${learning}|` : ""}`;
  const cacheContext = scope ? `${scope}${context ?? ""}` : context;
  const [explanation, setExplanation] = useState<PhraseExplanation | null>(() =>
    cachedExplanation(text, cacheContext),
  );
  const [loading, setLoading] = useState(!cachedExplanation(text, cacheContext));
  const [failed, setFailed] = useState(false);
  const [failReason, setFailReason] = useState("");
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<PronounceStyle | null>(null);
  const [playing, setPlaying] = useState<PronounceStyle | null>(null);
  const [audioError, setAudioError] = useState(false);
  const token = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // The sound is made while the learner reads the meaning.
  useEffect(() => {
    if (learning) preparePhrase(text, COURSE_LANGUAGES[learning].speech);
  }, [learning, text]);

  // Closing the window stops the voice and gives the microphone back.
  useEffect(
    () => () => {
      token.current += 1;
      stopPhraseAudio();
      onPlayingChange?.(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const known = cachedExplanation(text, cacheContext);
    setFailed(false);
    setFailReason("");
    setExplanation(known);
    if (known) {
      setExplanation(known);
      setLoading(false);
      readyRef.current?.();
      return;
    }
    let cancelled = false;
    setLoading(true);
    explainFn({
      data: {
        text,
        context: context || undefined,
        learner: learner === "ar" ? undefined : learner,
        learning,
      },
    })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          rememberExplanation(text, result.explanation, cacheContext);
          readyRef.current?.();
          setExplanation(result.explanation);
        } else {
          setFailReason(result.reason);
          setFailed(true);
        }
      })
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [explainFn, text, context, cacheContext, learner, learning, attempt]);

  // In a French, Spanish, Armenian, Japanese or Korean lesson the browser's voice can say a phrase before (or without) its meaning.
  const course = explanation?.lang === "en" ? undefined : learning;
  // Without a voice of the language on the device, trying again would not help.
  const noVoice =
    course === "hy"
      ? lt(
          "ما قدرنا نجهّز صوت هاي الكلمة على جهازك. جرّب كمان شوي.",
          "We could not get this word's sound ready on your device. Try again in a little while.",
        )
      : course === "ja"
        ? lt("هالجهاز ما فيه صوت ياباني.", "This device has no Japanese voice.")
        : course === "ko"
          ? lt("هالجهاز ما فيه صوت كوري.", "This device has no Korean voice.")
          : null;
  const lang =
    course || explanation?.lang === "en"
      ? "en"
      : explanation?.lang === "de"
        ? "de"
        : !compact && !explanation && failed
          ? (guessPhraseLang(text) as "de" | "en" | null)
          : null;

  // Every phrase the learner taps goes into their Words list, ready to become a flashcard.
  const savedFor = useRef("");
  useEffect(() => {
    if (!explanation || !lang || !onWord || savedFor.current === text) return;
    savedFor.current = text;
    onWord({
      term: text,
      meaning: explanation.translation_ar,
      language: course ?? lang,
      kind: text.split(/\s+/).length > 2 ? "sentence" : "word",
      article: null,
      plural: null,
    });
    setSaved(true);
  }, [explanation, course, lang, onWord, text]);

  const play = useCallback(
    async (style: PronounceStyle) => {
      if (!lang) return;
      const mine = ++token.current;
      setAudioError(false);
      setBusy(style);
      setPlaying(null);
      stopPhraseAudio();
      const sayOnDevice = async (tag: string) => {
        const spoken = await speakPhrase(text, tag, style === "fast" ? 0.95 : 0.7, () => {
          setBusy(null);
          setPlaying(style);
          onPlayingChange?.(true);
        });
        if (mine !== token.current) return;
        setBusy(null);
        setPlaying(null);
        if (!spoken) setAudioError(true);
        onPlayingChange?.(false);
      };
      if (course) return sayOnDevice(COURSE_LANGUAGES[course].speech);
      // The studio voice comes with a plan; without one the device says it.
      let device = !studioVoice();
      if (device) return sayOnDevice(DEVICE_VOICE[lang]);
      const url = await getPhraseAudio(text, lang, style, async () => {
        const headers = await ttsHeaders();
        if (!headers) return null;
        const response = await fetch("/api/german/tts", {
          method: "POST",
          signal: AbortSignal.timeout(15_000),
          headers,
          body: JSON.stringify({ text, lang, style }),
        });
        device = response.status === 402;
        return response.ok ? response.blob() : null;
      });
      if (mine !== token.current) return; // a newer tap or closing won
      if (device) return sayOnDevice(DEVICE_VOICE[lang]);
      setBusy(null);
      if (!url) {
        setAudioError(true);
        return;
      }
      setPlaying(style);
      onPlayingChange?.(true);
      const played = await playPhraseUrl(url);
      if (mine !== token.current) return;
      setPlaying(null);
      if (!played) setAudioError(true);
      onPlayingChange?.(false);
    },
    [course, lang, onPlayingChange, studioVoice, text],
  );

  if (compact)
    return (
      <section
        className="st-meaning"
        role="dialog"
        aria-label={lt("معنى ونطق", "Meaning and sound")}
        dir={lt("rtl", "ltr")}
        aria-busy={loading}
      >
        <header className="st-meaning-head">
          <h2>
            <Volume2 size={16} aria-hidden="true" /> {lt("معنى ونطق", "Meaning and sound")}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={lt("إغلاق معنى ونطق", "Close")}
          >
            <X size={18} />
          </button>
        </header>
        <p className="st-meaning-term" dir="auto">
          {text}
        </p>
        <div className="st-meaning-result" role="status" aria-live="polite">
          {loading ? (
            <p className="st-meaning-muted">
              <Loader2 size={16} className="animate-spin" />{" "}
              {lt("عم نجيب المعنى حسب الجملة…", "Getting the meaning in this sentence…")}
            </p>
          ) : failed ? (
            <p className="st-meaning-muted">
              {failReason === "used"
                ? failureText(failReason)
                : lt("تعذّر تحميل المعنى.", "The meaning didn't load.")}{" "}
              {failReason === "used" ? (
                <Link to="/pricing" className="st-meaning-retry">
                  {lt("شوف الخطط", "See the plans")}
                </Link>
              ) : (
                <button
                  type="button"
                  className="st-meaning-retry"
                  onClick={() => setAttempt((count) => count + 1)}
                >
                  {lt("جرّب مرة ثانية", "Try again")}
                </button>
              )}
            </p>
          ) : explanation ? (
            <>
              <p className="st-meaning-translation" {...written}>
                {explanation.translation_ar}
              </p>
              <p className="st-meaning-muted">
                {lt("المعنى بهالجملة", "The meaning in this sentence")}
              </p>
            </>
          ) : null}
        </div>
        <button
          className="st-meaning-play"
          type="button"
          disabled={loading || !lang || Boolean(busy)}
          onClick={() => {
            if (playing) {
              token.current += 1;
              stopPhraseAudio();
              setPlaying(null);
              onPlayingChange?.(false);
            } else void play("fast");
          }}
        >
          {busy ? (
            <Loader2 size={17} className="animate-spin" />
          ) : playing ? (
            <Square size={16} />
          ) : (
            <Volume2 size={18} />
          )}
          {busy
            ? lt("عم نجهّز النطق…", "Getting the sound ready…")
            : playing
              ? lt("إيقاف النطق", "Stop")
              : lt("اسمع النطق", "Listen")}
        </button>
        {audioError && (
          <p className="st-meaning-muted" role="alert">
            {noVoice ??
              lt(
                "تعذّر تشغيل الصوت. اضغط «اسمع النطق» للمحاولة مجددًا.",
                "The sound didn't play. Tap Listen to try again.",
              )}
          </p>
        )}
      </section>
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-[#121117]/40 sm:items-center sm:justify-center"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={text}
        className="edith-premium w-full rounded-t-3xl bg-white p-6 text-[var(--pp-ink)] shadow-2xl sm:max-w-md sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {lang && (
              <p className="text-sm font-bold text-[var(--pp-accent-text)]">
                {course ? COURSE_LANGUAGES[course].native : lang === "de" ? "Deutsch" : "English"}
              </p>
            )}
            <h2 dir="ltr" className="break-words text-[30px] font-bold leading-9">
              {text}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[var(--pp-muted)] hover:bg-[var(--pp-grey)]"
          >
            <X size={20} />
          </button>
        </div>

        <div dir={lt("rtl", "ltr")} lang={lt("ar", "en")} className="mt-4 min-h-[88px]">
          {loading && (
            <p className="flex items-center gap-2 text-[16px] text-[var(--pp-muted)]">
              <Loader2 className="animate-spin" size={16} /> {lt("جاري التحميل…", "Loading…")}
            </p>
          )}
          {!loading && failed && (
            <p className="text-[16px] text-[var(--pp-accent-text)]">
              {failureText(failReason)}{" "}
              {failReason === "used" ? (
                <Link to="/pricing" className="font-bold underline">
                  {lt("شوف الخطط", "See the plans")}
                </Link>
              ) : (
                <button
                  type="button"
                  className="font-bold underline"
                  onClick={() => setAttempt((count) => count + 1)}
                >
                  {lt("حاول مجددًا", "Try again")}
                </button>
              )}
            </p>
          )}
          {!loading && explanation && (
            <div className="space-y-2">
              <p {...written} className="text-[22px] font-bold leading-8">
                {explanation.translation_ar}
              </p>
              {explanation.pronunciation_ar && (
                <p className="text-[16px] text-[var(--pp-muted)]">
                  {lt("النطق:", "Sounds like:")}{" "}
                  <span {...written} className="font-semibold text-[var(--pp-ink)]">
                    {explanation.pronunciation_ar}
                  </span>
                </p>
              )}
              {saved && (
                <p className="text-[14px] font-semibold text-[var(--pp-ink)]">
                  {lt(
                    "أُضيفت إلى كلماتك، وتقدر تحوّلها لبطاقة.",
                    "Added to your words. You can turn it into a card.",
                  )}
                </p>
              )}
              {explanation.tip_ar && (
                <p {...written} className="text-[14px] leading-6 text-[var(--pp-muted)]">
                  {explanation.tip_ar}
                </p>
              )}
            </div>
          )}
        </div>

        {lang && (
          <div className="mt-5">
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(STYLE_LABEL) as PronounceStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => void play(style)}
                  aria-label={`${STYLE_LABEL[style].label}: ${STYLE_LABEL[style].hint}`}
                  className={`flex flex-col items-center gap-1 rounded-xl border-2 border-[var(--pp-ink)] px-2 py-2.5 text-sm font-bold ${
                    playing === style
                      ? "bg-[var(--pp-accent)] text-[var(--pp-on-accent)]"
                      : "bg-white hover:bg-[var(--pp-accent-soft)]"
                  }`}
                >
                  {busy === style ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : playing === style ? (
                    <Gauge size={16} />
                  ) : (
                    <StyleIcon style={style} />
                  )}
                  {STYLE_LABEL[style].label}
                  <span className="text-[11px] font-semibold text-[var(--pp-muted)]">
                    {STYLE_LABEL[style].hint}
                  </span>
                </button>
              ))}
            </div>
            {audioError && (
              <p
                dir={lt("rtl", "ltr")}
                className="mt-2 text-sm font-semibold text-[var(--pp-accent-text)]"
              >
                {noVoice ??
                  lt(
                    "تعذّر تشغيل الصوت الآن. حاول مرة ثانية.",
                    "The sound didn't play. Try again.",
                  )}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
