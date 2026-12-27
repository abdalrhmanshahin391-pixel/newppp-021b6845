import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { learnerText } from "@/lib/learner-language";
import { restAudio } from "@/lib/voice/audio";
import { hearCard } from "./card-voice";
import "./card-listen.css";

/** A live call: the page keeps its microphone from hearing a card. */
export type CardCall = { onPlaying: (playing: boolean) => void };

/**
 * «اسمع» on a card's corner: says the card's word (or sentence), only when pressed. Pressing again
 * starts it over; the next card, or closing the window, stops it. Under the card: why nothing was
 * heard, if so. It stands beside the flipping card (in a box with `position: relative`), not in it.
 */
export function CardListen({
  text,
  language,
  call,
  className = "",
  say = learnerText,
}: {
  text: string;
  language: string;
  call?: CardCall;
  className?: string;
  /** Picks the button's words; the learner's own language unless the page speaks only one. */
  say?: (ar: string, en: string) => string;
}) {
  const [state, setState] = useState<"quiet" | "playing" | "blocked" | "no-voice">("quiet");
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
    call?.onPlaying(true);
    const heard = await hearCard(text, language, {
      signal: mine.stop.signal,
      inCall: Boolean(call),
    }).catch(() => "blocked" as const);
    if (now.current !== mine) return;
    end();
    setState(heard === "blocked" || heard === "no-voice" ? heard : "quiet");
  };
  return (
    <>
      <button
        type="button"
        className={`st-listen ${className}`}
        data-playing={state === "playing" || undefined}
        aria-label={say(`اسمع: ${text}`, `Listen: ${text}`)}
        onClick={() => void hear()}
      >
        <Volume2 size={18} aria-hidden="true" />
        {say("اسمع", "Listen")}
      </button>
      <p className="st-listen-note" role="status">
        {state === "blocked" &&
          say(
            "ما طلع الصوت. تأكد إن صوت الجهاز شغّال وجرّب مرة ثانية.",
            "No sound came out. Check that your device's sound is on and try again.",
          )}
        {state === "no-voice" &&
          say(
            "جهازك ما فيه صوت لهاي اللغة. بتقدر تضيفه من إعدادات الجهاز.",
            "This device has no voice for this language. You can add one in its settings.",
          )}
      </p>
    </>
  );
}
