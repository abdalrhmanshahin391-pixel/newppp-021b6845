// Display helpers for the chat: which way a message reads, and how its text is
// split into plain words, bold words and foreign-language words. Pure functions,
// no React, so the rules can be tested on their own.

import { joinSpeech } from "../../lib/japanese.ts";
import { spokenLanguage } from "../../lib/translate/languages.ts";

export type TextDirection = "rtl" | "ltr";
export type ChatSegment =
  | { kind: "text"; value: string }
  | { kind: "bold"; value: string }
  // A word or phrase in another script inside an Arabic sentence (e.g. German). `line`: a whole
  // example (or a long sentence), set on a line of its own under the Arabic words.
  // `lead` and `tail` are the sentence's own marks touching the phrase («(», «؟،»): they never
  // part from it at the end of a line.
  | {
      kind: "foreign";
      value: string;
      strong?: boolean;
      line?: boolean;
      lead?: string;
      tail?: string;
    }
  // Arabic words inside a left-to-right sentence: kept together in their own order.
  | { kind: "aside"; value: string };

/** One paragraph as it is set out: the way it reads and its pieces. */
export type ChatParagraph = { direction: TextDirection; segments: ChatSegment[] };

// Letters written from the right: Arabic's (Urdu, Persian and Kurdish use them too) and Hebrew's.
const ARABIC_LETTER = /[\u05D0-\u05F2ؠ-يٮ-ۓەۺ-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]/g;
// Everything written in those scripts, their marks, digits and punctuation (، ؛ ؟) too.
const RTL_BLOCK = "\\u0590-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB1D-\\uFDFF\\uFE70-\\uFEFC";
// Latin letters (sound signs and accents too), Armenian ones (with the marks written inside its
// words), Japanese and Korean: all read left to right.
const LETTERS =
  "A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u1E00-\\u1EFF\\u0531-\\u0587\\u3005-\\u3007\\u3041-\\u30ff\\u4e00-\\u9fff\\uac00-\\ud7a3\\u3131-\\u318e";
const LATIN_LETTER = new RegExp(`[${LETTERS}]`, "g");
const WORD = `[${LETTERS}][${LETTERS}\\u0300-\\u036F0-9'\\u2019-]*`;
const LATIN_WORDS = new RegExp(WORD, "g");

function count(text: string, pattern: RegExp) {
  return text.match(pattern)?.length ?? 0;
}

const ARABIC_WORD = new RegExp(`[^\\s]*${ARABIC_LETTER.source}[^\\s]*`, "g");

/**
 * The same words, written with ordinary signs. The model writes some hyphens and spaces as special
 * ones ("A\u2011H\u2011M", a thin space before a phrase): they split a word in pieces or close the
 * gap before it. Marks that force a direction go too, since the page sets every phrase's own.
 * French keeps its fixed space before ? ! : ; and inside « ».
 */
export function plainSigns(text: string): string {
  return text
    .replace(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/(\u00AB?)[\u00A0\u2007\u2009\u202F](?![?!:;\u00BB])/g, (space, open) =>
      open ? space : " ",
    );
}

/**
 * The way a line reads. It is right to left when it opens with an Arabic word, however many foreign
 * examples follow: they are what the sentence is about, not its own language. A line that opens
 * with a foreign word is still Arabic when the foreign words are not clearly the majority. Words in
 * **bold** are the phrases being taught, so they do not count.
 */
export function textDirection(text: string): TextDirection {
  if (count(text, ARABIC_LETTER) === 0) return "ltr";
  const withoutBold = text.replace(/\*\*[^*]*\*\*/g, " ");
  const frame =
    count(withoutBold, ARABIC_LETTER) + count(withoutBold, LATIN_LETTER) ? withoutBold : text;
  const firstArabic = frame.search(new RegExp(ARABIC_LETTER.source));
  if (firstArabic < 0) return "ltr";
  const firstLatin = frame.search(new RegExp(LATIN_LETTER.source));
  if (firstLatin < 0 || firstArabic < firstLatin) return "rtl";
  return count(frame, ARABIC_WORD) * 2 >= count(frame, LATIN_WORDS) ? "rtl" : "ltr";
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

// ── A foreign phrase with everything that belongs to it ─────────────────────────────────────────

/** A stretch with nothing Arabic in it. */
const STRETCH = new RegExp(`[^${RTL_BLOCK}]+`, "g");
/** Between two quoted phrases ("Hello", "Hi"): each stays a phrase of its own. */
const BETWEEN_QUOTES = /(["\u201D\u00BB]\s*[,/\u2013-]?\s*)(?=["\u201C\u00AB])/;
const PAIRS = [
  "()",
  "[]",
  "\u00AB\u00BB",
  "\u201C\u201D",
  "\u300C\u300D",
  "\u300E\u300F",
  "\uFF08\uFF09",
];
/** Dots, ? and ! written right after the phrase are its own. A single full stop is the sentence's. */
const OWN_MARKS =
  /^(?:[ \u00A0\u202F]?(?:\.{2,}|\u2026)|[ \u00A0\u202F]?[?!]+|[\u3002\uFF01\uFF1F\u0589]+)+/;
const OWN_NUMBER = /^ ?\d+(?:[.:,]\d+)*[%\u20AC$]?/;

/** Where the foreign phrase inside `stretch` starts and ends, or null when it has no letter. */
function phraseIn(stretch: string, next: string): [number, number] | null {
  const words = [...stretch.matchAll(LATIN_WORDS)];
  if (words.length === 0) return null;
  let start = words[0].index ?? 0;
  const last = words[words.length - 1];
  let end = (last.index ?? 0) + last[0].length;

  // "5 PM", "... and you?", "¿Qué?": what stands right before the first letter and is read with it.
  const before = stretch.slice(0, start);
  const opening =
    /(^|[\s(\u00AB\u201C"])(\d+(?:[.:,]\d+)* ?|(?:\.{2,}|\u2026) ?|[\u00BF\u00A1#@$\u20AC\u00A3]+)$/.exec(
      before,
    );
  // Dots stuck to the Arabic word before them are that word's.
  if (opening && (opening[1] || !/^[.\u2026]/.test(before))) start -= opening[2].length;

  // "Kapitel 3", but not the 3 of "Hello 3 مرات", which counts the Arabic word after it.
  const number = OWN_NUMBER.exec(stretch.slice(end));
  if (number) {
    const rest = stretch.slice(end + number[0].length);
    if (/\S/.test(rest) || !new RegExp(ARABIC_LETTER.source).test(next)) end += number[0].length;
  }
  end += OWN_MARKS.exec(stretch.slice(end))?.[0].length ?? 0;

  // The full stop of a quoted sentence ("She is here.") and of a short form ("z. B.") is its own.
  if (
    stretch[end] === "." &&
    ((/["\u201C\u00AB]$/.test(stretch.slice(0, start)) &&
      /^["\u201D\u00BB]/.test(stretch.slice(end + 1))) ||
      /(?:^|[\s(])\p{L}\. ?\p{L}$/u.test(stretch.slice(start, end)))
  )
    end += 1;

  // A bracket or quote opened on one side only is taken whole: "Hallo (hi)".
  for (const [open, close] of PAIRS) {
    const inside = stretch.slice(start, end);
    const extra = inside.split(open).length - inside.split(close).length;
    if (extra > 0 && stretch[end] === close) end += 1;
    if (extra < 0 && stretch[start - 1] === open) start -= 1;
  }
  if (stretch.slice(start, end).split('"').length % 2 === 0) {
    if (stretch[start - 1] === '"') start -= 1;
    else if (stretch[end] === '"') end += 1;
  }
  return [start, end];
}

function splitForeign(value: string): ChatSegment[] {
  const out: ChatSegment[] = [];
  let last = 0;
  for (const match of value.matchAll(STRETCH)) {
    const next = value[(match.index ?? 0) + match[0].length] ?? "";
    let at = match.index ?? 0;
    for (const part of match[0].split(BETWEEN_QUOTES)) {
      at = value.indexOf(part, at);
      const phrase = phraseIn(part, next);
      if (phrase) {
        const from = at + phrase[0];
        if (from > last) out.push({ kind: "text", value: value.slice(last, from) });
        last = at + phrase[1];
        out.push({ kind: "foreign", value: value.slice(from, last) });
      }
      at += part.length;
    }
  }
  if (last < value.length) out.push({ kind: "text", value: value.slice(last) });
  return out;
}

const RTL_PHRASE = new RegExp(
  `[${RTL_BLOCK}]*${ARABIC_LETTER.source}[${RTL_BLOCK}]*(?:[ ,.-]+[${RTL_BLOCK}]+)*`,
  "g",
);

function splitAside(value: string): ChatSegment[] {
  const out: ChatSegment[] = [];
  let last = 0;
  for (const match of value.matchAll(RTL_PHRASE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ kind: "text", value: value.slice(last, index) });
    out.push({ kind: "aside", value: match[0] });
    last = index + match[0].length;
  }
  if (last < value.length) out.push({ kind: "text", value: value.slice(last) });
  return out;
}

/**
 * Turns one paragraph into segments. `**bold**` becomes bold (the asterisks never show, even when
 * unbalanced). Inside a right-to-left paragraph every foreign phrase becomes one "foreign" segment,
 * from its first letter to its last with the commas, dots and question marks inside it, so the page
 * can keep it whole and in its own order.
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
      out.push(...(direction === "rtl" ? splitForeign(part) : splitAside(part)));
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

const OPEN_QUOTE = /[\u201C"\u00AB\u300C\u300E]\s?$/;
const CLOSE_QUOTE = /^\s?[\u201D"\u00BB\u300D\u300F]/;

/** Quote marks hugging a foreign chip are dropped: the chip already frames the word. */
function dropQuotesAroundChips(segments: ChatSegment[]): ChatSegment[] {
  const out = segments.map((segment) => ({ ...segment }));
  out.forEach((segment, index) => {
    if (segment.kind !== "foreign") return;
    const before = out[index - 1];
    const after = out[index + 1];
    if (before?.kind !== "text" || after?.kind !== "text") return;
    if (!OPEN_QUOTE.test(before.value) || !CLOSE_QUOTE.test(after.value)) return;
    // A quote written against the word beside it leaves a space there.
    before.value = before.value.replace(OPEN_QUOTE, "").replace(/([\p{L}\p{M}\p{N}])$/u, "$1 ");
    after.value = after.value.replace(CLOSE_QUOTE, "").replace(/^(?=[\p{L}\p{N}])/u, " ");
  });
  return out.filter((segment) => segment.value !== "");
}

// ── Which foreign phrases get a line of their own ───────────────────────────────────────────────

const SHORT_FORMS = /(?:^|[\s(])(?:\p{L}{1,2}|Mrs|Prof|Str|Nr|bzw|usw|etc|vgl|ca)\.$/iu;

/** The sentences of a foreign example, each with the space after it. */
export function exampleSentences(value: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const match of value.matchAll(
    /(?:[.?!\u2026]+["\u201D\u00BB)]*\s+|[\u3002\uFF01\uFF1F\u0589]+[\u300D\u300F]*\s*)(?=\S)/g,
  )) {
    const end = (match.index ?? 0) + match[0].length;
    if (/^\p{Ll}/u.test(value.slice(end))) continue;
    if (SHORT_FORMS.test(value.slice(from, end).trimEnd())) continue;
    out.push(value.slice(from, end));
    from = end;
  }
  out.push(value.slice(from));
  return out;
}

/** Words; Japanese writes none apart, so about two of its letters count as one. */
function phraseWords(value: string): number {
  const japanese = count(value, /[\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff]/g);
  return japanese ? Math.ceil(japanese / 2) : count(value, LATIN_WORDS);
}

/** A longer phrase than this breaks over two lines of Arabic and is hard to follow there. */
const INLINE_WORDS = 7;
const INLINE_CHARS = 42;

/**
 * Short phrases stay inside the Arabic sentence. A whole example (two sentences, a long one, or the
 * one a colon opens: «مثال: …») goes on a line of its own, left to right, where nothing can cross it.
 */
function setExamplesApart(segments: ChatSegment[]): ChatSegment[] {
  const out = segments.map((segment) => ({ ...segment }));
  out.forEach((segment, index) => {
    if (segment.kind !== "foreign") return;
    const before = out[index - 1];
    const after = out[index + 1];
    const rest = after?.kind === "text" ? after.value : "";
    const opened = before?.kind === "text" && /[:\uFF1A]\s*$/.test(before.value);
    const words = phraseWords(segment.value);
    const sentences = exampleSentences(segment.value).length;
    const closes =
      !after || /^\s*(?:[.\u060C\u061B]|$)/.test(rest) || /[.?!\u2026]$/.test(segment.value);
    const long =
      (sentences > 1 && words >= 4) ||
      words > INLINE_WORDS ||
      segment.value.length > INLINE_CHARS ||
      (opened && words >= 3 && closes);
    // «شو معنى How are you؟»: the question is the Arabic sentence's, so the phrase stays in it.
    const asked = /^\s*\u061F/.test(rest) && !opened;
    if (!long || asked) {
      if (sentences > 1 && after?.kind === "text" && /^\.(?!\.)/.test(rest)) {
        segment.value += ".";
        after.value = rest.slice(1);
      }
      return;
    }
    segment.line = true;
    // The mark after the example ends its line; a comma has nothing left to part there.
    const mark = /^\s*([.\u060C\u061B\u061F])\s*/.exec(rest);
    if (mark && after?.kind === "text") {
      if (/[.\u061F]/.test(mark[1]) && /[\p{L}\p{M}\p{N}"\u201D)]$/u.test(segment.value))
        segment.value += mark[1];
      after.value = rest.slice(mark[0].length);
    }
  });
  return out.filter((segment) => segment.value !== "");
}

/** A longer phrase may break over two lines, and its marks follow it freely. */
const KEEP_CHARS = 30;

/** The marks that touch a short phrase go with it, so a line never starts with a lone «؟،». */
function keepMarks(segments: ChatSegment[]): ChatSegment[] {
  const out = segments.map((segment) => ({ ...segment }));
  out.forEach((segment, index) => {
    if (segment.kind !== "foreign" || segment.line || segment.value.length > KEEP_CHARS) return;
    const before = out[index - 1];
    const after = out[index + 1];
    const lead = before?.kind === "text" ? /[([\u00AB\u201C"]+$/.exec(before.value)?.[0] : "";
    const tail = after?.kind === "text" ? /^[^\s\p{L}\p{M}\p{N}]+/u.exec(after.value)?.[0] : "";
    if (lead && before?.kind === "text") {
      segment.lead = lead;
      before.value = before.value.slice(0, -lead.length);
    }
    if (tail && after?.kind === "text") {
      segment.tail = tail;
      after.value = after.value.slice(tail.length);
    }
  });
  return out.filter((segment) => segment.value !== "");
}

/**
 * A whole message as the chat sets it out: every paragraph with its direction and its pieces. The
 * finished line and the one being written (chat-reveal.ts) both come from here, so they match.
 * `inline` keeps every phrase inside its sentence (the learner's own bubble, which grows as they speak).
 */
export function layoutMessage(
  raw: string,
  inline = false,
): { direction: TextDirection; paragraphs: ChatParagraph[] } {
  const lines = splitParagraphs(plainSigns(raw));
  const direction = textDirection(lines.join("\n"));
  const paragraphs: ChatParagraph[] = [];
  lines.forEach((line, index) => {
    // An example on the line under «مثال:» looks like one written right after it.
    const example =
      !inline &&
      index > 0 &&
      paragraphs[index - 1].direction === "rtl" &&
      /[:\uFF1A]$/.test(lines[index - 1]) &&
      count(line, ARABIC_LETTER) === 0 &&
      count(line, LATIN_LETTER) > 0;
    if (example) {
      const value = line
        .replace(/\*\*/g, "")
        .replace(/^["\u201C\u00AB]([^"\u201C\u201D\u00AB\u00BB]*)["\u201D\u00BB]$/, "$1");
      paragraphs.push({ direction: "rtl", segments: [{ kind: "foreign", value, line: true }] });
      return;
    }
    const own = textDirection(line);
    const segments = parseParagraph(line, own);
    paragraphs.push({
      direction: own,
      segments: keepMarks(inline || own === "ltr" ? segments : setExamplesApart(segments)),
    });
  });
  return { direction, paragraphs };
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
