import { useEffect, useMemo, useRef, useState } from "react";
import { splitSheet } from "@/lib/rita-sheet";
import { ChatText, type ChatReveal } from "./ChatText";
import {
  heardTokenCount,
  LEARNER_PACE,
  LONG_REPLY_CHARS,
  REPLY_PACE,
  revealLength,
  revealTokens,
  stepWords,
  WORD_FADE_MS,
  type RevealToken,
  type WordPace,
} from "./chat-reveal";

/** Uzywa's words wait this long for her voice; after that (no sound) they are written anyway. */
const VOICE_WAIT_MS = 3000;
/** Her voice plays on but no word was reported for this long: the words go on at her pace. */
const VOICE_QUIET_MS = 1200;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

type Pace = { msPerChar: number; stepMs: number };

/**
 * The clock that writes a line word by word (chat-reveal.ts's stepWords): how many of its pieces
 * show, or undefined once the line is simply shown (it was already there, or it is written at
 * once). A line that mounts already complete never animates; one that mounts while it is still
 * being said starts empty. React hears only when a word comes in, and the clock rests while
 * nothing can move (waiting for her voice), so a waiting line costs nothing.
 */
function useWordReveal({
  tokens,
  live,
  instant,
  heard,
  running,
  pace,
}: {
  tokens: RevealToken[];
  live: boolean;
  instant: boolean;
  /** Pieces the voice has said, or null when it reports nothing. */
  heard: number | null;
  /** With no word to follow, the words may move on by themselves. */
  running: boolean;
  pace: Pace;
}): ChatReveal | undefined {
  const count = tokens.length;
  const done = !live || instant;
  const [writing, setWriting] = useState(!done);
  // A finished line that is being said again (the learner went on after a pause): the words
  // already there stay, the new ones are written. Set during render so they never flash in whole.
  if (!done && !writing) setWriting(true);
  const [shown, setShown] = useState(() => (done ? count : 0));
  // Words already there when the line first showed are not faded in again.
  const [animateFrom] = useState(() => (done ? count : 0));
  const latest = useRef({ tokens, heard, running, done, pace });
  latest.current = { tokens, heard, running, done, pace };
  const shownRef = useRef(shown);
  shownRef.current = Math.min(shown, count);
  // When the last word came in, kept across restarts so a word the voice just said after a pause
  // shows at once.
  const lastStep = useRef(0);

  useEffect(() => {
    if (!writing) return;
    let timer = 0;
    let current = shownRef.current;
    const tick = () => {
      timer = 0;
      const input = latest.current;
      const total = input.tokens.length;
      const wordPace: WordPace = {
        ...input.pace,
        heard: input.heard,
        running: input.running,
        done: input.done,
      };
      const now = performance.now();
      const next = stepWords(input.tokens, current, wordPace, now - lastStep.current);
      if (next !== current) {
        current = next;
        lastStep.current = now;
        setShown(next);
      }
      if (input.done && current >= total) {
        // The last word finishes its fade, then the plain line takes over.
        timer = window.setTimeout(() => setWriting(false), WORD_FADE_MS + 40);
        return;
      }
      // Nothing can come in until the voice says more: rest until something changes.
      if (stepWords(input.tokens, current, wordPace, Number.POSITIVE_INFINITY) === current) return;
      timer = window.setTimeout(tick, 16);
    };
    tick();
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [writing, count, heard, running, done]);

  if (!writing) return undefined;
  return { visible: Math.min(shown, count), animateFrom };
}

/**
 * One of Uzywa's answers in the free conversation. While she says it, each word is written as
 * her voice says it: the worker reports every word at the moment it plays (onBotOutput). If her
 * voice plays but reports no words, the words come at about her pace instead. Before the first
 * word a soft dot holds the place. When she has finished, any word not yet shown follows quickly,
 * so the last word is never lost. A long explanation, a line with a sheet, a stopped answer,
 * blocked sound and reduced motion show the line whole; an answer from before shows as it is.
 */
export function ReplyReveal({
  text,
  onPhrase,
  interruptedAt,
  live,
  speaking,
  heardWords,
  soundOff,
}: {
  text: string;
  onPhrase?: (phrase: string) => void;
  interruptedAt?: number | null;
  /** The answer is still being given (her current draft in this call). */
  live: boolean;
  /** Her voice is playing now (from the sound itself, not from when its text was made). */
  speaking: boolean;
  /** The words of this answer she has said so far, if the worker reported any. */
  heardWords: string[] | null;
  /** The page cannot play sound yet: nothing to keep in step with. */
  soundOff: boolean;
}) {
  const reduced = useReducedMotion();
  const { speech, sheet } = splitSheet(text);
  const line = speech.trim();
  const stopped = interruptedAt !== null && interruptedAt !== undefined;
  const whole = Boolean(sheet) || stopped;
  const tokens = useMemo(() => revealTokens(line), [line]);
  const instant = reduced || whole || soundOff || revealLength(tokens) > LONG_REPLY_CHARS;

  const heard = heardWords?.length ? heardTokenCount(tokens, heardWords) : null;

  // No voice after a while (a muted tab, a slow start): the words are written without it.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!live || speaking) return;
    const timer = setTimeout(() => setWaited(true), VOICE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [live, speaking]);
  // The voice plays on but its word reports stopped: go on at her pace until they come back.
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    setQuiet(false);
    if (!live || !speaking) return;
    const timer = setTimeout(() => setQuiet(true), VOICE_QUIET_MS);
    return () => clearTimeout(timer);
  }, [live, speaking, heard]);

  const reveal = useWordReveal({
    tokens,
    live,
    instant,
    heard: quiet ? null : heard,
    running: speaking || waited || quiet,
    pace: REPLY_PACE,
  });

  if (!reveal || whole)
    return <ChatText text={text} onPhrase={onPhrase} interruptedAt={interruptedAt} />;
  if (reveal.visible === 0) return <span className="cx-rv-wait" aria-hidden="true" />;
  return <ChatText text={line} onPhrase={onPhrase} reveal={reveal} />;
}

/**
 * The learner's words while they speak: each new word comes into their bubble quickly and
 * softly, one after another, instead of jumping in with the next piece of the transcript.
 */
export function useLearnerReveal(text: string, live: boolean): ChatReveal | undefined {
  const reduced = useReducedMotion();
  const tokens = useMemo(() => revealTokens(text, true), [text]);
  return useWordReveal({
    tokens,
    live,
    instant: reduced,
    // The words were already said: catch up with all of them.
    heard: null,
    running: true,
    pace: LEARNER_PACE,
  });
}
