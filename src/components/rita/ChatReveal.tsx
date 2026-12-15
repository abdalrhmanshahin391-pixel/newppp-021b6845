import { useEffect, useMemo, useRef, useState } from "react";
import { splitSheet } from "@/lib/rita-sheet";
import { ChatText, type ChatReveal } from "./ChatText";
import {
  heardCursor,
  heardTokenCount,
  LEARNER_PACE,
  LONG_REPLY_CHARS,
  REPLY_PACE,
  revealLength,
  revealTokens,
  stepReveal,
  visibleTokenCount,
  type RevealToken,
} from "./chat-reveal";

/** Uzywa's words wait this long for her voice; after that (no sound) they are written anyway. */
const VOICE_WAIT_MS = 3000;
/** The voice stopped saying where it is while it still plays: the writing goes on by itself. */
const VOICE_QUIET_MS = 1000;
/** Long enough for the last word's fade (chat-reveal.css) before the plain line takes over. */
const FADE_TAIL_MS = 600;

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

/**
 * The clock that writes a line (chat-reveal.ts): how many of its pieces show now, or undefined
 * once the line is simply shown (it was already there, it is finished, or it is written at once).
 * A line that mounts already complete never animates; one that mounts while it is still being
 * said starts empty. It only runs while the writing can move, so a waiting line costs nothing.
 */
function useTextReveal({
  tokens,
  live,
  instant,
  target,
  running,
  pace,
}: {
  tokens: RevealToken[];
  live: boolean;
  instant: boolean;
  target: number | null;
  running: boolean;
  pace: { rate: number; catchUpMs: number; settleMs: number };
}): ChatReveal | undefined {
  const total = revealLength(tokens);
  const done = !live || instant;
  const cursor = useRef<number | null>(null);
  if (cursor.current === null) cursor.current = done ? total : 0;
  const [writing, setWriting] = useState(!done);
  // A finished line that is being said again (the learner went on after a pause): the words
  // already there stay, the new ones are written. Set during render so they never flash in whole.
  if (!done && !writing) setWriting(true);
  const [visible, setVisible] = useState(() => visibleTokenCount(tokens, cursor.current ?? 0));
  // Pieces already there when the line first showed do not fade in.
  const [animateFrom] = useState(() => visibleTokenCount(tokens, cursor.current ?? 0));
  const latest = useRef({ tokens, total, target, running, done, pace });
  latest.current = { tokens, total, target, running, done, pace };

  useEffect(() => {
    if (!writing) return;
    let frame = 0;
    let finish: ReturnType<typeof setTimeout> | undefined;
    let last = -1;
    const tick = (now: number) => {
      const input = latest.current;
      const before = cursor.current ?? 0;
      const first = last < 0;
      const next = stepReveal(before, { ...input, ...input.pace }, first ? 0 : now - last);
      last = now;
      cursor.current = next;
      setVisible(visibleTokenCount(input.tokens, next));
      if (input.done && next >= input.total) {
        frame = 0;
        finish = setTimeout(() => setWriting(false), FADE_TAIL_MS);
        return;
      }
      // Waiting (for the voice, or for more words): the next change of input starts it again.
      if (!first && next === before) {
        frame = 0;
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (finish) clearTimeout(finish);
    };
  }, [writing, total, target, running, done]);

  if (!writing) return undefined;
  return { visible: Math.min(visible, tokens.length), animateFrom };
}

/**
 * One of Uzywa's answers in the free conversation. While she says it, its words are written in
 * step with her voice: the worker reports each word as it is played (onBotOutput's spoken
 * progress), and between reports the writing moves at about her pace. Before the first word is
 * heard a soft dot holds the place. A long explanation, a line with a sheet, a stopped answer,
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
  /** Her voice is playing now. */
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
  const total = revealLength(tokens);
  const instant = reduced || whole || soundOff || total > LONG_REPLY_CHARS;

  const heardCount = heardWords ? heardTokenCount(tokens, heardWords) : 0;
  const heardAt = heardCount > 0 ? heardCursor(tokens, heardCount) : null;

  // No voice after a while (a muted tab, a slow start): the words are written without it.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!live || speaking) return;
    const timer = setTimeout(() => setWaited(true), VOICE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [live, speaking]);
  // The voice plays on but its reports stopped (a sentence-long report): go on at her pace.
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    setQuiet(false);
    if (!live || !speaking) return;
    const timer = setTimeout(() => setQuiet(true), VOICE_QUIET_MS);
    return () => clearTimeout(timer);
  }, [live, speaking, heardAt]);

  const reveal = useTextReveal({
    tokens,
    live,
    instant,
    target: heardAt !== null && !quiet ? heardAt : null,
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
 * softly instead of jumping in with the next piece of the transcript.
 */
export function useLearnerReveal(text: string, live: boolean): ChatReveal | undefined {
  const reduced = useReducedMotion();
  const tokens = useMemo(() => revealTokens(text), [text]);
  return useTextReveal({
    tokens,
    live,
    instant: reduced,
    // The words were already said: catch up with all of them.
    target: revealLength(tokens),
    running: true,
    pace: LEARNER_PACE,
  });
}
