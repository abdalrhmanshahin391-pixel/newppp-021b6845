import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { learnerText } from "@/lib/learner-language";
import { restAudio } from "@/lib/voice/audio";
import { fetchEarly, voiceTrouble, watchDownload } from "@/lib/voice/maker";
import { getReady, hearCard } from "./card-voice";
import "./card-listen.css";

/** A live call: the page keeps its microphone from hearing a card. */
export type CardCall = { onPlaying: (playing: boolean) => void };

const NONE: string[] = [];
/** A sound that has not started by now is being fetched or made: the card says so. */
const SLOW_MS = 400;

function noVoice(language: string, say: (ar: string, en: string) => string): string {
  if (language !== "hy")
    return say(
      "جهازك ما فيه صوت لهاي اللغة. بتقدر تضيفه من إعدادات الجهاز.",
      "This device has no voice for this language. You can add one in its settings.",
    );
  if (voiceTrouble() === "line")
    return say(
      "الصوت الأرميني ملف كبير (115 ميجا)، فما نزّلناه على بيانات التلفون. افتح البطاقات مرة على واي فاي وبيضل على جهازك.",
      "The Armenian voice is a big file (115 MB), so we did not fetch it over mobile data. Open the cards once on Wi-Fi and it stays on your device.",
    );
  return say(
    "ما قدرنا نجهّز صوت هاي الكلمة على جهازك. جرّب كمان شوي.",
    "We could not get this word's sound ready on your device. Try again in a little while.",
  );
}

/**
 * «اسمع» on a card's corner: says the card's word (or sentence), only when pressed. Pressing again
 * starts it over; the next card, or closing the window, stops it. Under the card: why nothing was
 * heard, if so, or that the sound is being made. It stands beside the flipping card (in a box with `position: relative`), not in it.
 */
export function CardListen({
  text,
  language,
  call,
  next = NONE,
  className = "",
  say = learnerText,
}: {
  text: string;
  language: string;
  call?: CardCall;
  /** The texts after this one, to have their sound ready in time. */
  next?: string[];
  className?: string;
  /** Picks the button's words; the learner's own language unless the page speaks only one. */
  say?: (ar: string, en: string) => string;
}) {
  const [state, setState] = useState<"quiet" | "making" | "playing" | "blocked" | "no-voice">(
    "quiet",
  );
  // How much of the voice's one download is here, while it runs.
  const [share, setShare] = useState<number | null>(null);
  useEffect(() => watchDownload(setShare), []);
  const coming = next.join("\n");
  useEffect(() => fetchEarly(language), [language]);
  useEffect(() => getReady([text, ...coming.split("\n")], language), [text, coming, language]);
  // What is being said now, and how to give the sound back after it.
  const now = useRef<{ stop: AbortController; done: () => void } | null>(null);
  const end = useCallback(() => {
    const last = now.current;
    now.current = null;
    last?.stop.abort();
    last?.done();
  }, []);
  useEffect(() => end, [end]);
  const hear = async () => {
    end();
    const mine = {
      stop: new AbortController(),
      done: call ? () => call.onPlaying(false) : restAudio,
    };
    now.current = mine;
    setState("playing");
    const slow = window.setTimeout(() => setState("making"), SLOW_MS);
    const heard = await hearCard(text, language, {
      signal: mine.stop.signal,
      inCall: Boolean(call),
      onStart: () => {
        window.clearTimeout(slow);
        if (now.current !== mine) return;
        setState("playing");
        call?.onPlaying(true);
      },
    }).catch(() => "blocked" as const);
    window.clearTimeout(slow);
    if (now.current !== mine) return;
    end();
    setState(heard === "blocked" || heard === "no-voice" ? heard : "quiet");
  };
  return (
    <>
      <button
        type="button"
        className={`st-listen ${className}`}
        data-playing={state === "playing" || state === "making" || undefined}
        aria-busy={state === "making" || undefined}
        aria-label={say(`اسمع: ${text}`, `Listen: ${text}`)}
        onClick={() => void hear()}
      >
        <Volume2 size={18} aria-hidden="true" />
        {say("اسمع", "Listen")}
      </button>
      <p className="st-listen-note" role="status">
        {state === "making" &&
          (share === null || share === 1
            ? say("عم نجهّز الصوت…", "Getting the sound ready…")
            : say(
                `أول مرة بس: عم ننزّل الصوت على جهازك، ${Math.round(share * 100)}%`,
                `Only the first time: bringing the voice to your device, ${Math.round(share * 100)}%`,
              ))}
        {state === "blocked" &&
          say(
            "ما طلع الصوت. تأكد إن صوت الجهاز شغّال وجرّب مرة ثانية.",
            "No sound came out. Check that your device's sound is on and try again.",
          )}
        {state === "no-voice" && noVoice(language, say)}
      </p>
    </>
  );
}
