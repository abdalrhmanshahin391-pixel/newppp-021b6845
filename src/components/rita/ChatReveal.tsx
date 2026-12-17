import { useEffect, useMemo, useRef, useState } from "react";
import { splitSheet } from "@/lib/rita-sheet";
import { ChatText, type ChatReveal, type RevealFrame } from "./ChatText";
import {
  heardCursor,
  heardTokenCount,
  LEARNER_PACE,
  LONG_REPLY_CHARS,
  REPLY_PACE,
  revealLength,
  revealTokens,
  stepReveal,
  stepSolid,
  visibleTokenCount,
  VoiceClock,
  type RevealToken,
} from "./chat-reveal";

/** Uzywa's words wait this long for her voice; after that (no sound) they are written anyway. */
const VOICE_WAIT_MS = 3000;
/** The voice stopped saying where it is while it still plays: the writing goes on by itself. */
const VOICE_QUIET_MS = 1000;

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

type Pace = { rate: number; catchUpMs: number; settleMs: number; fadeMs: number };

/**
 * The clock that writes a line (chat-reveal.ts): where its edge is and where its letters are
 * full, moved every frame, or undefined once the line is simply shown (it was already there, it
 * is finished, or it is written at once). A line that mounts already complete never animates;
 * one that mounts while it is still being said starts empty. The edge and the full letters live
 * in `frame` and are painted straight onto the words (ChatText's RevealedText), so the page does
 * not redraw the whole line sixty times a second; React only hears when a new word starts.
 * It runs while the writing can move (and while her voice plays), so a waiting line costs nothing.
 */
function useTextReveal({
  tokens,
  live,
  instant,
  targetAt,
  running,
  awake,
  pace,
  wake,
}: {
  tokens: RevealToken[];
  live: boolean;
  instant: boolean;
  /** Where the writing may go at this moment; null when nothing says (then it moves at `rate`). */
  targetAt: (now: number) => number | null;
  running: boolean;
  /** Keep the clock going even when nothing moved this frame (her voice is playing). */
  awake: boolean;
  pace: Pace;
  /** Changes when a new word is heard, so a resting clock starts again. */
  wake: unknown;
}): ChatReveal | undefined {
  const total = revealLength(tokens);
  const done = !live || instant;
  const frame = useRef<RevealFrame | null>(null);
  if (frame.current === null) {
    const start = done ? total : 0;
    frame.current = { cursor: start, solid: start, painters: new Set() };
  }
  const [writing, setWriting] = useState(!done);
  // A finished line that is being said again (the learner went on after a pause): the words
  // already there stay, the new ones are written. Set during render so they never flash in whole.
  if (!done && !writing) setWriting(true);
  const [visible, setVisible] = useState(() =>
    visibleTokenCount(tokens, frame.current?.cursor ?? 0),
  );
  // Pieces already there when the line first showed are not drawn in again.
  const [animateFrom] = useState(() => visibleTokenCount(tokens, frame.current?.cursor ?? 0));
  const latest = useRef({ tokens, total, targetAt, running, awake, done, pace });
  latest.current = { tokens, total, targetAt, running, awake, done, pace };

  useEffect(() => {
    if (!writing) return;
    const state = frame.current!;
    let raf = 0;
    let last = -1;
    const tick = (now: number) => {
      const input = latest.current;
      const dt = last < 0 ? 0 : now - last;
      last = now;
      const before = state.cursor;
      const solidBefore = state.solid;
      const cursor = stepReveal(
        before,
        {
          ...input.pace,
          total: input.total,
          target: input.targetAt(now),
          running: input.running,
          done: input.done,
        },
        dt,
      );
      state.cursor = cursor;
      state.solid = stepSolid(Math.min(state.solid, cursor), cursor, input.pace.fadeMs, dt);
      setVisible(visibleTokenCount(input.tokens, cursor));
      for (const paint of state.painters) paint();
      if (input.done && state.solid >= input.total) {
        raf = 0;
        setWriting(false);
        return;
      }
      // Resting (waiting for the voice, or for more words): the next change starts it again.
      if (dt > 0 && cursor === before && state.solid === solidBefore && !input.awake) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [writing, total, running, awake, done, wake]);

  if (!writing) return undefined;
  return { visible: Math.min(visible, tokens.length), animateFrom, frame: frame.current };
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
  // When each word was heard, so the edge can glide with her voice between reports.
  const clock = useRef<VoiceClock | null>(null);
  clock.current ??= new VoiceClock(REPLY_PACE.rate);
  const lastHeard = useRef(0);
  if (heardCount > lastHeard.current && heardAt !== null) {
    lastHeard.current = heardCount;
    // The newest heard piece that has a word in it: that is the word she just started.
    let newest = heardCount - 1;
    while (newest > 0 && tokens[newest].words.length === 0) newest -= 1;
    clock.current.heard(tokens[newest].start, heardAt, performance.now());
  }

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

  const voice = clock.current;
  const reveal = useTextReveal({
    tokens,
    live,
    instant,
    targetAt: (now) => (quiet ? null : voice.position(now)),
    running: speaking || waited || quiet,
    awake: speaking,
    pace: { ...REPLY_PACE, rate: voice.rate },
    wake: heardAt,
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
  const total = revealLength(tokens);
  return useTextReveal({
    tokens,
    live,
    instant: reduced,
    // The words were already said: catch up with all of them.
    targetAt: () => total,
    running: true,
    awake: false,
    pace: LEARNER_PACE,
    wake: total,
  });
}
