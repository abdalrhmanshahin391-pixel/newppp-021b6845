// How a chat line is written in front of the learner (the free conversation): Uzywa's answer
// appears word by word in step with her voice, the learner's own words appear quickly in their
// bubble as they speak. Pure functions, no React, so the pacing can be tested on its own
// (chat-reveal.test.ts). ChatText.tsx draws the words; ChatReveal.tsx runs the clock.
//
// Words, not letters: splitting an Arabic word into pieces would break its joined shapes.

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

/** Uzywa's voice: about the pace she speaks, close to her words, and the rest written fast. */
export const REPLY_PACE = { rate: 15, catchUpMs: 350, settleMs: 450 } as const;
/** The learner's words: they were already said, so they come in quickly. */
export const LEARNER_PACE = { rate: 45, catchUpMs: 180, settleMs: 220 } as const;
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
