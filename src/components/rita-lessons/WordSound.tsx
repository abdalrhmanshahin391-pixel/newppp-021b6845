// How a word is said, for a learner who does not read its letters yet.
//   Armenian: a line of Latin letters under the text. On by itself in the A1 stops and lessons.
//   Japanese: the reading of each kanji above it, on by itself from A1 to B1, and in the first ten
//   units, while kana are still new, a line of Latin letters under the text too.
//   Korean: a line of Latin letters under the text, as for Armenian.
// The pill «اللفظ» turns it on or off everywhere for that language, and the device remembers it.
// Nothing of this shows in another language.
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { armenianText, soundLine } from "@/lib/armenian";
import {
  japaneseSoundLine,
  japaneseText,
  loadReadings,
  onReadings,
  readingsReady,
  readPieces,
} from "@/lib/japanese";
import { koreanSoundLine, koreanText } from "@/lib/korean";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { sharesJapaneseLetters, writesKorean } from "@/lib/translate/languages";
import "./word-sound.css";

export type SoundLanguage = "hy" | "ja" | "ko";

/** The language a text is written in, when it is one whose sound can be shown. */
export function soundLanguage(text: string | null | undefined): SoundLanguage | null {
  if (!text) return null;
  return armenianText(text) ? "hy" : japaneseText(text) ? "ja" : koreanText(text) ? "ko" : null;
}

const KEY: Record<SoundLanguage, string> = {
  hy: "rita_armenian_sound",
  ja: "rita_japanese_sound",
  ko: "rita_korean_sound",
};
/** The levels it opens with, by the title of a stop or lesson ("A1-U02-W1 · …"). */
const OPENS: Record<SoundLanguage, RegExp> = {
  hy: /^\s*A1\b/i,
  ja: /^\s*(?:A1|A2|B1)\b/i,
  ko: /^\s*A1\b/i,
};
/** The Japanese units with a line of Latin letters. */
const LATIN_UNITS = /^\s*A1-U(?:0\d|10)\b/i;

const listeners = new Set<() => void>();
/** The choice when the device cannot keep it (private window): it lasts this visit. */
const chosen: Record<SoundLanguage, string | null> = { hy: null, ja: null, ko: null };

function saved(language: SoundLanguage): string | null {
  try {
    return window.localStorage.getItem(KEY[language]) ?? chosen[language];
  } catch {
    return chosen[language];
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type Shows = { lines: boolean; readings: boolean; language?: SoundLanguage | null };

export type WordSound = {
  /** The page's language, or null when there is no sound to show. */
  language: SoundLanguage | null;
  on: boolean;
  toggle: () => void;
  shows: Shows;
  /** Whether this page may show Latin letters under its Japanese at all. */
  latin: boolean;
};

/** Whether the sound shows on a page, by its language and the title of its stop or lesson. */
export function useWordSound(
  title: string | null | undefined,
  language: string | null | undefined,
): WordSound {
  const known = language === "hy" || language === "ja" || language === "ko" ? language : null;
  const choice = useSyncExternalStore(
    subscribe,
    () => (known ? saved(known) : null),
    () => null,
  );
  const on = known ? (choice ? choice === "on" : OPENS[known].test(title ?? "")) : false;
  const latin = known === "ja" && LATIN_UNITS.test(title ?? "");
  return {
    language: known,
    on,
    latin,
    shows: {
      lines: on && (known === "hy" || known === "ko" || latin),
      readings: on && known === "ja",
    },
    toggle: () => {
      if (!known) return;
      chosen[known] = on ? "off" : "on";
      try {
        window.localStorage.setItem(KEY[known], chosen[known]);
      } catch {
        /* kept in `chosen` for this visit */
      }
      for (const listener of listeners) listener();
    },
  };
}

const NOTHING: Shows = { lines: false, readings: false };
const Shown = createContext<Shows>(NOTHING);

export function WordSounds({ sound, children }: { sound: WordSound; children: ReactNode }) {
  const { lines, readings } = sound.shows;
  const { language } = sound;
  const shows = useMemo(() => ({ lines, readings, language }), [language, lines, readings]);
  return <Shown.Provider value={shows}>{children}</Shown.Provider>;
}

/** Keeps the sound away inside it while a question is open that the sound would answer. */
export function NoSoundWhen({ when, children }: { when: boolean; children: ReactNode }) {
  const shows = useContext(Shown);
  return (
    <Shown.Provider value={when ? { ...NOTHING, language: shows.language } : shows}>
      {children}
    </Shown.Provider>
  );
}

/**
 * Asks for the table of readings when a page needs it. True when the page can go on: the readings are
 * here, none are needed, or they could not be fetched (the text then shows without them).
 */
export function useReadings(needed: boolean): boolean {
  const ready = useSyncExternalStore(onReadings, readingsReady, () => false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (needed && !ready) void loadReadings().catch(() => setFailed(true));
  }, [needed, ready]);
  return !needed || ready || failed;
}

/** The site's Japanese and Korean letters: fetched once, when the first such text shows. */
const fonts: { ja: Promise<unknown> | null; ko: Promise<unknown> | null } = { ja: null, ko: null };
function useLetters(language: "ja" | "ko" | null) {
  useEffect(() => {
    if (language === "ja")
      fonts.ja ??= import("@/assets/japanese-fonts.css").catch(() => (fonts.ja = null));
    if (language === "ko")
      fonts.ko ??= import("@/assets/korean-fonts.css").catch(() => (fonts.ko = null));
  }, [language]);
}

/**
 * A text in the language being learned. Japanese gets its readings above the kanji: their letters come
 * from the stylesheet (data-rt), so what a learner selects or a program reads is the text alone. `whole`
 * is the sentence a piece is cut from, `at` where it starts there: a kanji is read by its neighbours.
 */
export function ReadText({
  text,
  whole = text,
  at = 0,
  hidden = false,
  written = text,
}: {
  text: string;
  whole?: string;
  at?: number;
  /** «Listen and choose»: how a choice is said would be the answer. */
  hidden?: boolean;
  /** The text as the lesson has it, where `text` may be its translation for the learner. */
  written?: string;
}) {
  const { readings, language } = useContext(Shown);
  // A reader's own words are not words to learn: Japanese or Chinese ones in a Japanese lesson, or
  // Korean ones in a Korean lesson.
  const { code } = useLearnerLanguage();
  const translated = text !== written;
  const kanji = sharesJapaneseLetters(code);
  const japanese = japaneseText(text) && !(kanji && (language !== "ja" || translated));
  const show = japanese && readings && !hidden;
  useReadings(show);
  const korean =
    !japanese &&
    koreanText(text) &&
    !(kanji && translated) &&
    !(writesKorean(code) && (language !== "ko" || translated));
  useLetters(japanese ? "ja" : korean ? "ko" : null);
  if (korean)
    return (
      <span className="ko-text" lang="ko">
        {text}
      </span>
    );
  if (!japanese) return <>{text}</>;
  if (!show)
    return (
      <span className="ja-text" lang="ja">
        {text}
      </span>
    );
  let place = 0;
  return (
    <span className="ja-text" lang="ja" data-read="">
      {readPieces(whole).map((piece, i) => {
        const start = place;
        place += piece.text.length;
        const from = Math.max(start, at);
        const to = Math.min(place, at + text.length);
        if (from >= to) return null;
        const part = whole.slice(from, to);
        return piece.reading && part === piece.text ? (
          <ruby key={i}>
            {part}
            <rt data-rt={piece.reading} aria-hidden="true" />
          </ruby>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </span>
  );
}

/** The line itself; nothing when it is off or there is nothing to say. */
export function SoundLine({ text }: { text: string }) {
  const { lines } = useContext(Shown);
  const language = lines ? soundLanguage(text) : null;
  const ready = useReadings(language === "ja");
  const line =
    language === "hy"
      ? soundLine(text)
      : language === "ko"
        ? koreanSoundLine(text)
        : language === "ja" && ready
          ? japaneseSoundLine(text)
          : "";
  if (!line) return null;
  return (
    <span className="hy-sound" dir="ltr" lang={`${language}-Latn`}>
      {line}
    </span>
  );
}

/** The pill; nothing on a page whose language needs none. `t`: Arabic, then English. */
export function SoundSwitch({
  sound,
  t,
}: {
  sound: WordSound;
  t: (arabic: string, english: string) => string;
}) {
  if (!sound.language) return null;
  return (
    <button
      type="button"
      className="hy-switch"
      aria-pressed={sound.on}
      title={
        sound.language === "ja"
          ? t("لفظ الكانجي فوقه", "How the kanji are read, above them")
          : t("الكلمات بحروف لاتينية", "The words in Latin letters")
      }
      onClick={sound.toggle}
    >
      {t("اللفظ", "Sound")}
    </button>
  );
}
