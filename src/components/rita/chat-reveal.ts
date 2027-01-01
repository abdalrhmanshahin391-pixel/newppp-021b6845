// How a chat line is written in front of the learner (the free conversation): Uzywa's answer
// is written word by word as her voice says each word, the learner's own words come into their
// bubble quickly as they speak. Pure functions, no React, so the pacing can be tested on its own
// (chat-reveal.test.ts). ChatText.tsx draws the words; ChatReveal.tsx runs the clock.
//
// A word appears whole, at the moment it is said, with a short fade (chat-reveal.css). Words are
// never cut into pieces (that would break Arabic's joined shapes) and never drawn half way.

import { japaneseText, japaneseWords, joinSpeech } from "../../lib/japanese.ts";
import { layoutMessage, type TextDirection } from "./chat-text.ts";

/** One piece that appears at once: a word (with the space after it) or a whole foreign phrase. */
export type RevealToken = {
  paragraph: number;
  direction: TextDirection;
  /** `example`: one word of a foreign example on its own line (ChatText draws them as one). */
  kind: "text" | "bold" | "foreign" | "phrase" | "aside" | "example";
  value: string;
  strong?: boolean;
  /** The sentence's marks that go with a foreign phrase (chat-text.ts). */
  lead?: string;
  tail?: string;
  /** Which segment of its paragraph the piece is cut from. */
  segment: number;
  /** Where the piece starts, counted in shown characters from the start of the line. */
  start: number;
  /** Its words as the voice says them (see speechWords); empty for punctuation alone. */
  words: string[];
};

/**
 * Arabic marks, the stretching line and letter variants do not make a different word. Japanese has no
 * spaces and the voice reports it in pieces of any length, so each of its letters counts by itself.
 */
export function speechWords(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff]/g, " $& ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** A piece with no spaces in it, cut into its Japanese words; the marks after a word stay with it. */
function cutJapanese(piece: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const { end } of japaneseWords(piece)) {
    const to = end + (/^[^\p{L}\p{N}\s「『（]*/u.exec(piece.slice(end))?.[0].length ?? 0);
    if (to > from) out.push(piece.slice(from, to));
    from = Math.max(from, to);
  }
  if (from < piece.length) out.push((out.pop() ?? "") + piece.slice(from));
  return out;
}

/**
 * The line cut into the pieces it appears in, in reading order. Plain and bold words come one at
 * a time, and so do the words of an example on its own line (it reads left to right from the line's
 * start, so a new word never moves the ones before it). A foreign phrase inside the sentence (and a
 * bold phrase in a left-to-right line, which can be a button) comes whole. Uses the same layout as
 * ChatText, so the pieces match what is drawn.
 */
export function revealTokens(text: string, inline = false): RevealToken[] {
  const tokens: RevealToken[] = [];
  let start = 0;
  layoutMessage(text, inline).paragraphs.forEach(({ direction, segments }, paragraph) => {
    segments.forEach((segment, index) => {
      const example = segment.kind === "foreign" && segment.line;
      const whole =
        !example &&
        (segment.kind === "foreign" ||
          segment.kind === "aside" ||
          (segment.kind === "bold" && direction === "ltr"));
      // Each word keeps the spaces after it; spaces before the first word go with that word.
      const pieces = whole
        ? [segment.value]
        : (segment.value.match(/\s*\S+\s*|\s+/g) ?? []).flatMap((piece) =>
            japaneseText(piece) ? cutJapanese(piece) : [piece],
          );
      const marks =
        segment.kind === "foreign" ? { lead: segment.lead, tail: segment.tail } : undefined;
      for (const value of pieces) {
        tokens.push({
          paragraph,
          direction,
          kind: example ? "example" : whole && segment.kind === "bold" ? "phrase" : segment.kind,
          value,
          strong: segment.kind === "foreign" ? segment.strong : undefined,
          ...marks,
          segment: index,
          start,
          words: speechWords(value),
        });
        start += value.length + (marks?.lead?.length ?? 0) + (marks?.tail?.length ?? 0);
      }
    });
  });
  return tokens;
}

/** The number of shown characters in the line (its pieces end to end). */
export function revealLength(tokens: RevealToken[]): number {
  const last = tokens[tokens.length - 1];
  if (!last) return 0;
  return last.start + last.value.length + (last.lead?.length ?? 0) + (last.tail?.length ?? 0);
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

/** A longer answer than this is an explanation: it is written out at once, not with the voice. */
export const LONG_REPLY_CHARS = 280;

/** How long one word takes to fade in (chat-reveal.css's cx-rv-in). */
export const WORD_FADE_MS = 160;

export type WordPace = {
  /** Words the voice has said so far (a count of pieces), or null when it reports nothing. */
  heard: number | null;
  /** With no word to follow, the words may move on by themselves at `msPerChar`. */
  running: boolean;
  /** The line is complete: what is left comes in quickly, one word after another. */
  done: boolean;
  /** About the pace of speech, used only when no word is reported. */
  msPerChar: number;
  /** The shortest gap between two words coming in (several heard at once, or catching up). */
  stepMs: number;
};

/** Uzywa's voice: about 14 characters a second when nothing says where she is. */
export const REPLY_PACE = { msPerChar: 70, stepMs: 45 } as const;
/** The learner's words: they were already said, so they come in quickly. */
export const LEARNER_PACE = { msPerChar: 0, stepMs: 40 } as const;

/** How many pieces the line may show now, at most (null: it may run to the end). */
export function wordCap(total: number, pace: WordPace): number | null {
  if (pace.done) return total;
  if (pace.heard !== null) return Math.min(total, pace.heard);
  return pace.running ? null : 0;
}

/**
 * How many pieces show after this moment. `shown` pieces show now and the last one came in
 * `sinceMs` ago. It never goes back: a voice that reports fewer words than are shown is waited for.
 * A word the voice reached comes in at once (a few at once are spread out by `stepMs`); with no
 * word to follow, each word waits about as long as it takes to say the one before it.
 */
export function stepWords(
  tokens: RevealToken[],
  shown: number,
  pace: WordPace,
  sinceMs: number,
): number {
  const total = tokens.length;
  if (shown >= total) return total;
  const cap = wordCap(total, pace);
  if (cap !== null && shown >= cap) return shown;
  let wait = pace.stepMs;
  if (cap === null && shown > 0) {
    const before = tokens[shown - 1];
    wait = Math.max(pace.stepMs, before.value.trim().length * pace.msPerChar);
  }
  return sinceMs >= wait ? shown + 1 : shown;
}

/**
 * Everything Uzywa's voice has said in the current answer, after one bot-output message.
 * The worker's RTVI protocol 1.x sends each word as she says it (`spoken: true`, one word, timed
 * by the sound's own clock); protocol 2 sends the whole answer so far (`spoken_progress`). Null:
 * the message says nothing about what was heard (the model's text before it is spoken).
 */
export function spokenSoFar(
  data: {
    text?: unknown;
    spoken?: unknown;
    will_be_spoken?: unknown;
    spoken_status?: unknown;
    spoken_progress?: { accumulated_text?: unknown } | null;
  },
  before: string,
): string | null {
  if (data.will_be_spoken === false || data.spoken_status === "new") return null;
  const accumulated = data.spoken_progress?.accumulated_text;
  if (typeof accumulated === "string") return accumulated.trim() || null;
  if (data.spoken !== true || typeof data.text !== "string") return null;
  const word = data.text.trim();
  if (!word) return null;
  return joinSpeech(before, word);
}
