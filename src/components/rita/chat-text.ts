// Display helpers for the chat: which way a message reads, and how its text is
// split into plain words, bold words and foreign-language words. Pure functions,
// no React, so the rules can be tested on their own.

import { joinSpeech } from "../../lib/japanese.ts";
import { spokenLanguage } from "../../lib/translate/languages.ts";

export type TextDirection = "rtl" | "ltr";
export type ChatSegment =
  | { kind: "text"; value: string }
  | { kind: "bold"; value: string }
  // A word or phrase in another script inside an Arabic sentence (e.g. German).
  | { kind: "foreign"; value: string; strong?: boolean };

// Letters written from the right: Arabic's (Urdu, Persian and Kurdish use them too) and Hebrew's.
const ARABIC_LETTER = /[\u05D0-\u05F2ؠ-يٮ-ۓەۺ-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]/g;
// Latin letters, Armenian ones (with the marks written inside its words) Japanese and Korean: all read left to right.
const LATIN_LETTER =
  /[A-Za-zÀ-ɏԱ-և\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e]/g;

const LATIN_WORD =
  "[A-Za-z\\u00C0-\\u024F\\u0531-\\u0587\\u3005-\\u3007\\u3041-\\u30ff\\u4e00-\\u9fff\\uac00-\\ud7a3\\u3131-\\u318e][A-Za-z\\u00C0-\\u024F\\u0531-\\u0587\\u3005-\\u3007\\u3041-\\u30ff\\u4e00-\\u9fff\\uac00-\\ud7a3\\u3131-\\u318e0-9'\\u2019-]*";
// Words separated by single spaces form one phrase: "Good morning, again" is
// two phrases split at the comma, "Guten Morgen" is one. The full stops of
// Armenian and Japanese stay with their words.
const LATIN_PHRASE = new RegExp(`${LATIN_WORD}(?: ${LATIN_WORD})*[։。？！]?`, "g");

function count(text: string, pattern: RegExp) {
  return text.match(pattern)?.length ?? 0;
}

const ARABIC_WORD = new RegExp(`[^\\s]*${ARABIC_LETTER.source}[^\\s]*`, "g");
const LATIN_WORDS =
  /[A-Za-z\u00C0-\u024F\u0531-\u0587\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e][A-Za-z\u00C0-\u024F\u0531-\u0587\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e0-9'\u2019-]*/g;

/**
 * Reads right-to-left when there are Arabic words and the foreign ones are not
 * clearly the majority. Words in **bold** are the phrases being taught, so they
 * do not count: an Arabic explanation around three English phrases is still Arabic.
 */
export function textDirection(text: string): TextDirection {
  const arabicWords = count(text, ARABIC_WORD);
  if (arabicWords === 0) return "ltr";
  const withoutBold = text.replace(/\*\*[^*]*\*\*/g, " ");
  const latinWords = count(withoutBold, LATIN_WORDS);
  return arabicWords * 2 >= latinWords ? "rtl" : "ltr";
}

/** The language a right-to-left message is in: the learner's own when it is written so, else Arabic. */
export function rtlLanguage(learner: string): string {
  return spokenLanguage(learner)?.rtl ? learner : "ar";
}

/** Splits on blank or single line breaks; empty lines are dropped. */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitForeign(value: string, direction: TextDirection): ChatSegment[] {
  if (direction !== "rtl") return value ? [{ kind: "text", value }] : [];
  const out: ChatSegment[] = [];
  let last = 0;
  for (const match of value.matchAll(LATIN_PHRASE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ kind: "text", value: value.slice(last, index) });
    out.push({ kind: "foreign", value: match[0] });
    last = index + match[0].length;
  }
  if (last < value.length) out.push({ kind: "text", value: value.slice(last) });
  return out;
}

/**
 * Turns one paragraph into segments. `**bold**` becomes bold (the asterisks
 * never show, even when unbalanced), and inside a right-to-left paragraph every
 * Latin-script phrase becomes a "foreign" segment so it can be set apart.
 */
export function parseParagraph(paragraph: string, direction: TextDirection): ChatSegment[] {
  const out: ChatSegment[] = [];
  const parts = paragraph.split("**");
  // An odd number of "**" leaves the last bold unclosed: treat it as plain text.
  const balanced = parts.length % 2 === 1;
  parts.forEach((part, index) => {
    if (!part) return;
    const bold = index % 2 === 1 && (balanced || index < parts.length - 1);
    if (!bold) {
      out.push(...splitForeign(part, direction));
    } else if (
      direction === "rtl" &&
      count(part, LATIN_LETTER) > 0 &&
      count(part, ARABIC_LETTER) === 0
    ) {
      out.push({ kind: "foreign", value: part.trim(), strong: true });
    } else {
      out.push({ kind: "bold", value: part });
    }
  });
  return dropQuotesAroundChips(out);
}

const OPEN_QUOTE = /[\u201C"\u00AB]$/;
const CLOSE_QUOTE = /^[\u201D"\u00BB]/;

/** Quote marks hugging a foreign chip are dropped: the chip already frames the word. */
function dropQuotesAroundChips(segments: ChatSegment[]): ChatSegment[] {
  const out = segments.map((segment) => ({ ...segment }));
  out.forEach((segment, index) => {
    if (segment.kind !== "foreign") return;
    const before = out[index - 1];
    const after = out[index + 1];
    if (before?.kind !== "text" || after?.kind !== "text") return;
    if (!OPEN_QUOTE.test(before.value) || !CLOSE_QUOTE.test(after.value)) return;
    before.value = before.value.replace(OPEN_QUOTE, "");
    after.value = after.value.replace(CLOSE_QUOTE, "");
  });
  return out.filter((segment) => segment.value !== "");
}

/** The live transcript is only shown while it is not already a chat message. */
export function showCaption(caption: string, lastYouText: string | undefined) {
  const clean = caption.trim();
  if (!clean) return false;
  return clean !== (lastYouText ?? "").trim();
}

export type ChatTurn = { id: string; role: "you" | "rita"; text: string };

const spokenWords = (text: string) =>
  text
    .toLowerCase()
    // Japanese has no spaces between its words: each letter counts by itself.
    .replace(/[\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff]/g, " $& ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Where the live words go while the learner speaks. When they only paused for breath, the words
 * belong to the turn that is still open (its bubble is the last one), so they are added to that
 * bubble and it grows in place; otherwise they show on their own live line as before. Display
 * only: what is sent and when the reply comes do not change.
 */
export function liveCaption(
  caption: string,
  lastTurn: { id: string; role: "you" | "rita"; text: string } | undefined,
  openTurnId: string,
  lastYouText: string | undefined,
): { joined: string | null; line: string | null } {
  const clean = caption.trim();
  if (!clean) return { joined: null, line: null };
  if (openTurnId && lastTurn?.role === "you" && lastTurn.id === openTurnId) {
    const turn = spokenWords(lastTurn.text);
    const live = spokenWords(clean);
    const already =
      live.length > 0 &&
      live.length <= turn.length &&
      live.every((word, i) => word === turn[turn.length - live.length + i]);
    return { joined: already ? null : joinSpeech(lastTurn.text, clean), line: null };
  }
  return { joined: null, line: showCaption(clean, lastYouText) ? clean : null };
}

/**
 * Consecutive messages from the learner become one turn (speech recognition
 * often delivers a thought in several short pieces). Display only.
 */
export function groupTurns<T extends ChatTurn>(messages: T[]): T[] {
  const out: T[] = [];
  for (const message of messages) {
    const last = out[out.length - 1];
    if (last && last.role === "you" && message.role === "you") {
      out[out.length - 1] = { ...last, text: joinSpeech(last.text, message.text) };
    } else {
      out.push(message);
    }
  }
  return out;
}
