// How a chat line is written in front of the learner (the free conversation): Uzywa's answer
// is written in step with her voice, the learner's own words appear quickly in their bubble as
// they speak. Pure functions, no React, so the pacing can be tested on its own
// (chat-reveal.test.ts). ChatText.tsx draws the words; ChatReveal.tsx runs the clock.
//
// The writing is a smooth edge that moves through the line letter by letter: behind it the
// letters are full, at it they are still light, ahead of it there is nothing. Words are never
// cut into pieces (that would break Arabic's joined shapes); a soft mask over each word draws
// the edge across its letters instead (revealMask).

import { parseParagraph, splitParagraphs, textDirection, type TextDirection } from "./chat-text.ts";

/** One piece that appears at once: a word (with the space after it) or a whole foreign chip. */
export type RevealToken = {
  paragraph: number;
  direction: TextDirection;
  kind: "text" | "bold" | "foreign" | "phrase";
  value: string;
  strong?: boolean;
  /** Where the piece starts, counted in shown characters from the start of the line. */
  start: number;
  /** Its words as the voice says them (see speechWords); empty for punctuation alone. */
  words: string[];
};

/** Arabic marks, the stretching line and letter variants do not make a different word. */
export function speechWords(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * The line cut into the pieces it appears in, in reading order. Plain and bold words come one at
 * a time; a foreign chip (and a bold phrase in a left-to-right line, which can be a button) comes
 * whole. Uses the same paragraphs and segments as ChatText, so the pieces match what is drawn.
 */
export function revealTokens(text: string): RevealToken[] {
  const tokens: RevealToken[] = [];
  const paragraphs = splitParagraphs(text);
  const direction = textDirection(text);
  let start = 0;
  paragraphs.forEach((paragraph, paragraphIndex) => {
    const own = paragraphs.length > 1 ? textDirection(paragraph) : direction;
    for (const segment of parseParagraph(paragraph, own)) {
      const whole = segment.kind === "foreign" || (segment.kind === "bold" && own === "ltr");
      if (whole) {
        tokens.push({
          paragraph: paragraphIndex,
          direction: own,
          kind: segment.kind === "foreign" ? "foreign" : "phrase",
          value: segment.value,
          strong: segment.kind === "foreign" ? segment.strong : undefined,
          start,
          words: speechWords(segment.value),
        });
        start += segment.value.length;
        continue;
      }
      // Each word keeps the spaces after it; spaces before the first word go with that word.
      const pieces = segment.value.match(/\s*\S+\s*|\s+/g) ?? [];
      for (const piece of pieces) {
        tokens.push({
          paragraph: paragraphIndex,
          direction: own,
          kind: segment.kind,
          value: piece,
          start,
          words: speechWords(piece),
        });
        start += piece.length;
      }
    }
  });
  return tokens;
}

/** The number of shown characters in the line (its pieces end to end). */
export function revealLength(tokens: RevealToken[]): number {
  const last = tokens[tokens.length - 1];
  return last ? last.start + last.value.length : 0;
}

/** How many pieces are on screen when the writing has reached `cursor` characters. */
export function visibleTokenCount(tokens: RevealToken[], cursor: number): number {
  let count = 0;
  while (count < tokens.length && tokens[count].start < cursor) count += 1;
  return count;
}

/** Where the writing may go once `count` pieces were heard: the end of the last heard piece. */
export function heardCursor(tokens: RevealToken[], count: number): number {
  if (count <= 0) return 0;
  if (count >= tokens.length) return revealLength(tokens);
  return tokens[count].start;
}

/**
 * How many pieces of the line the voice has said, from the words it reported. The voice says the
 * same text, so its words mostly match one for one; a word said differently (a number read out)
 * moves on by one, and a word with no match in the next few is taken as extra.
 */
export function heardTokenCount(tokens: RevealToken[], spoken: string[]): number {
  const flat: number[] = [];
  const words: string[] = [];
  tokens.forEach((token, index) => {
    for (const word of token.words) {
      flat.push(index);
      words.push(word);
    }
  });
  if (!spoken.length || !words.length) return 0;
  let at = 0;
  for (const word of spoken) {
    if (at >= words.length) break;
    let found = -1;
    for (let j = at; j < Math.min(words.length, at + 4); j += 1) {
      if (words[j] === word) {
        found = j;
        break;
      }
    }
    at = found >= 0 ? found + 1 : at + 1;
  }
  if (at >= words.length) return tokens.length;
  let count = flat[at - 1] + 1;
  // Punctuation on its own right after a heard word comes with it.
  while (count < tokens.length && tokens[count].words.length === 0) count += 1;
  return count;
}

function startsWithWords(longer: string[], shorter: string[]) {
  return shorter.length <= longer.length && shorter.every((word, i) => longer[i] === word);
}

/**
 * Everything the voice has said in one answer so far. The worker reports what it has said of the
 * sentence it is on; whether that count starts again with each sentence or runs over the whole
 * answer, the words in order come out the same.
 */
export class SpokenTrail {
  replyId = "";
  private finished: string[] = [];
  private current: string[] = [];

  reset(replyId: string) {
    this.replyId = replyId;
    this.finished = [];
    this.current = [];
  }

  /** The words said so far of the answer, after the worker's newest report. */
  report(accumulated: string): string[] {
    const words = speechWords(accumulated);
    const all = [...this.finished, ...this.current];
    if (startsWithWords(words, all)) {
      // A count over the whole answer (or the first sentence).
      this.finished = [];
      this.current = words;
    } else if (startsWithWords(words, this.current) || startsWithWords(this.current, words)) {
      // The same sentence, further on (or the same report again).
      if (words.length >= this.current.length) this.current = words;
    } else {
      // A new sentence, counted from its start.
      this.finished = all;
      this.current = words;
    }
    return [...this.finished, ...this.current];
  }
}

export type RevealPace = {
  /** Characters in the line. */
  total: number;
  /** As far as the writing may go now (the voice's last word, or all of the learner's words);
   *  null when nothing says where the voice is: then it moves at `rate` while `running`. */
  target: number | null;
  /** The writing may move on its own (the voice is playing, or it is not coming). */
  running: boolean;
  /** The line is complete: the rest is written out quickly. */
  done: boolean;
  /** Characters a second when no faster catch-up is needed (about the pace of speech). */
  rate: number;
  /** A gap to the voice is closed in about this long. */
  catchUpMs: number;
  /** Once the line is complete, what is left is written in about this long. */
  settleMs: number;
};

/** Uzywa's voice: about the pace she speaks, close to her words, and the rest written fast.
 *  fadeMs: how long a letter takes from light to full behind the writing's edge. */
export const REPLY_PACE = { rate: 15, catchUpMs: 300, settleMs: 450, fadeMs: 420 } as const;
/** The learner's words: they were already said, so they come in quickly. */
export const LEARNER_PACE = { rate: 45, catchUpMs: 180, settleMs: 220, fadeMs: 240 } as const;
/** A longer answer than this is an explanation: it is written out at once, not with the voice. */
export const LONG_REPLY_CHARS = 280;

/** The writing after `dtMs` more milliseconds. It never goes back. */
export function stepReveal(cursor: number, pace: RevealPace, dtMs: number): number {
  const { total } = pace;
  if (cursor >= total) return total;
  // A long gap (a hidden tab) is not a jump: the catch-up speed below closes it.
  const dt = Math.max(0, Math.min(dtMs, 100)) / 1000;
  if (pace.done) {
    // Even pace over the whole line, so the end comes as fast as the start.
    const speed = Math.max(pace.rate * 3, total / (pace.settleMs / 1000));
    return Math.min(total, cursor + speed * dt);
  }
  // No word to follow: at about the pace of speech, while it may move at all.
  if (pace.target === null) return pace.running ? Math.min(total, cursor + pace.rate * dt) : cursor;
  // Close to a known word: catch up with it, never past it.
  const limit = Math.min(total, pace.target);
  const gap = limit - cursor;
  if (gap <= 0) return cursor;
  const speed = pace.rate + gap / (pace.catchUpMs / 1000);
  return Math.min(limit, cursor + speed * dt);
}

/**
 * Where the letters are full after `dtMs` more: a little behind the writing's edge while it
 * moves (so the newest letters are still light, like ChatGPT), closing up on it when it waits,
 * so a pause in her voice never leaves a word half drawn. It never goes back or past the edge.
 */
export function stepSolid(solid: number, cursor: number, fadeMs: number, dtMs: number): number {
  if (solid >= cursor) return cursor;
  const dt = Math.max(0, Math.min(dtMs, 100)) / 1000;
  const follow = (cursor - solid) * (1 - Math.exp(-dt / (fadeMs / 1000)));
  // A small floor so the last light letters always arrive.
  const next = solid + Math.max(follow, 6 * dt);
  return cursor - next < 0.02 ? cursor : next;
}

/**
 * The mask that draws the writing's edge across one piece (a word or a chip): full up to
 * `solid`, fading to nothing at `cursor`, from the piece's first letter to its last. Positions are
 * shown characters from the start of the line; `direction` is the way the piece reads (an Arabic
 * word starts on the right). Null when the whole piece is full.
 */
export function revealMask(
  start: number,
  length: number,
  solid: number,
  cursor: number,
  direction: TextDirection,
): string | null {
  if (length <= 0 || start + length <= solid) return null;
  const at = (x: number) => `${(((x - start) / length) * 100).toFixed(1)}%`;
  const side = direction === "rtl" ? "left" : "right";
  return `linear-gradient(to ${side}, #000 ${at(solid)}, transparent ${at(Math.max(cursor, solid))})`;
}

/** The way a piece reads, for its mask: a foreign chip reads left to right. */
export function tokenDirection(token: RevealToken): TextDirection {
  if (token.kind === "foreign") return "ltr";
  return /\p{L}/u.test(token.value) ? textDirection(token.value) : token.direction;
}

/** Her voice reaches the browser's ear a little after the word's report (the sound's buffer). */
export const VOICE_LAG_MS = 120;
const MIN_RATE = 8;
const MAX_RATE = 30;

/**
 * Where her voice is in the line, from the times its words were reported. Each report says a
 * word has just started; between reports the voice is taken to move on at her measured pace
 * (characters a second, learned from the reports), never past the end of the last word heard.
 * This is what lets the edge glide with her voice instead of jumping a word at a time.
 */
export class VoiceClock {
  rate: number;
  private start = -1;
  private at = 0;
  private end = 0;

  constructor(rate: number = REPLY_PACE.rate) {
    this.rate = rate;
  }

  /** The voice started the piece at `start`; what was heard now reaches `end`. */
  heard(start: number, end: number, now: number) {
    if (start <= this.start && end <= this.end) return;
    const when = now + VOICE_LAG_MS;
    if (this.start >= 0 && start > this.start) {
      const seconds = (when - this.at) / 1000;
      // Two words close together (one report with several words) or across a pause say little.
      if (seconds > 0.06 && seconds < 1.5) {
        const measured = (start - this.start) / seconds;
        this.rate = Math.min(MAX_RATE, Math.max(MIN_RATE, this.rate * 0.65 + measured * 0.35));
      }
    }
    if (start > this.start) {
      this.start = start;
      this.at = when;
    }
    this.end = Math.max(this.end, end);
  }

  /** Where the voice is now, or null before its first word. */
  position(now: number): number | null {
    if (this.start < 0) return null;
    return Math.min(this.end, this.start + (this.rate * Math.max(0, now - this.at)) / 1000);
  }
}
