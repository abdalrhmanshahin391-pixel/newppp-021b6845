// «فهّمني» on the free conversation's page (Dec 27 2026): what the learner selected on the board or
// in the chat, taught in writing word by word, as in the books (book-word-lesson.ts). Until then a
// table of words had no slice that explains it, and a phrase was only explained aloud in the call.
// Pure: tested with node (free-talk-explain.test.ts).
import { explainIn, WORD_LESSON_TASK } from "./book-helper-prompt.ts";
import {
  wordLesson,
  wordLessonRules,
  wordLessonSkeleton,
  wordLessonTokens,
} from "./book-word-lesson.ts";
import { ASSISTANT_IDENTITY_PROMPT } from "./brand.ts";
import { boardSource, isBoardTable, type ChatLine } from "./free-talk-emith.ts";
import { guideSegments, normalizeStudyText, type GuideSegment } from "./guides/guide-blocks.ts";
import type { GuideContent } from "./guides/guide-content.ts";

/** What is taught, and the lines around it (only to settle which meaning is right). */
export type TalkLesson = {
  quote: string;
  /** Separate words (a table of them): nothing to say about them all together. */
  list: boolean;
  context: string;
};

/** How much of the page around the selection is sent. */
export const MAX_TALK_CONTEXT = 600;

/** A cell with more words than this is a sentence or a phrase, with a meaning of its own. */
const MAX_LIST_WORDS = 3;

/** Letters that are not Arabic: an Arabic cell explains a word, it is not one to learn. */
const LEARNED_LETTER = /(?!\p{Script=Arabic})\p{L}/u;
/** The learner's own column on an English speaker's board. */
const OWN_COLUMN = /^(english|meaning|translation)\b/i;

/** Where one row's words end and the next one's start, so a long table stops at the end of a row. */
const joinRows = (rows: string[]): string =>
  rows.reduce(
    (text, row) => (text ? `${text}${/[.!?…։。？！]$/.test(text) ? " " : ", "}${row}` : row),
    "",
  );

/**
 * A board selection to teach: a table's cells in the language being learned, without its head, its
 * heading and the learner's own column (a list of words is | Arabic | the word |, or
 * | English | the word |); anything else as it was selected. Null when it is not on the board.
 */
export function boardLesson(
  content: GuideContent,
  selection: { segIds: string[]; parts?: string[]; exact: string },
  learner: "ar" | "en",
): TalkLesson | null {
  const source = boardSource(content, selection, "explain");
  if (!source) return null;
  const all = guideSegments(content);
  const chosen = all.filter((segment) => selection.segIds.includes(segment.seg));
  const around = (pieces: GuideSegment[]) => {
    const section = pieces.find((piece) => piece.section)?.section;
    const heading = all.find((segment) => segment.seg === `${section}.h`)?.text;
    const rows = [...new Set(pieces.map((piece) => piece.block))].map((block) =>
      all
        .filter((segment) => segment.block === block)
        .map((segment) => segment.text)
        .join(" | "),
    );
    return [`From the board «${normalizeStudyText(content.title)}»:`, heading ?? "", ...rows]
      .filter(Boolean)
      .join("\n")
      .slice(0, MAX_TALK_CONTEXT);
  };
  if (!isBoardTable(chosen)) return { quote: source.quote, list: false, context: around(chosen) };

  const parts = new Map(
    selection.segIds.map((id, index) => [
      id,
      normalizeStudyText(
        selection.parts?.length === selection.segIds.length ? (selection.parts[index] ?? "") : "",
      ),
    ]),
  );
  const columnHead = (segment: GuideSegment) => {
    const column = /^(s\d+)\.r\d+\.(c\d+)$/.exec(segment.seg);
    return column
      ? (all.find((item) => item.seg === `${column[1]}.hd.${column[2]}`)?.text ?? "")
      : "";
  };
  const body = chosen.filter(
    (segment) => segment.role !== "heading" && !segment.block.endsWith(".hd"),
  );
  const learned = body.filter(
    (segment) =>
      LEARNED_LETTER.test(segment.text) &&
      !(learner === "en" && OWN_COLUMN.test(columnHead(segment))),
  );
  // Only the head, or only the learner's own column: then that is what they asked about.
  const cells = learned.length ? learned : body.length ? body : chosen;
  const rows = [...new Set(cells.map((segment) => segment.block))].map((block) =>
    cells
      .filter((segment) => segment.block === block)
      .map((segment) => parts.get(segment.seg) || segment.text)
      .join(" / "),
  );
  return {
    quote: joinRows(rows),
    list:
      learned.length > 1 &&
      cells.every(
        (segment) =>
          wordLesson(parts.get(segment.seg) || segment.text).words.length <= MAX_LIST_WORDS,
      ),
    context: around(cells),
  };
}

/** A chat selection to teach: the selected words, with their line and the one before it. */
export function chatLesson(exact: string, line: ChatLine): TalkLesson {
  const quote = normalizeStudyText(exact);
  const text = normalizeStudyText(line.text);
  // A long line: the part around the selection.
  const from = Math.max(0, text.indexOf(quote) - 150);
  const near = text.slice(from, from + quote.length + 300);
  const before = normalizeStudyText(line.before).slice(-150);
  return {
    quote,
    list: false,
    context: [before && `Just before: ${before}`, `The line: ${near}`]
      .filter(Boolean)
      .join("\n")
      .slice(0, MAX_TALK_CONTEXT),
  };
}

/** Whether the answer is in English: chosen on the wheel, or the learner learns through English. */
export const explainsInEnglish = (language: string, learner?: string): boolean =>
  learner === "en" || language === "en";

/** The model request, with the books' rules and shape. */
export function talkExplainRequest(
  input: TalkLesson & { language: "automatic" | "ar" | "en"; learner?: "ar" | "en" },
) {
  const en = explainsInEnglish(input.language, input.learner);
  const lesson = wordLesson(input.quote, input.list);
  // An English speaker's chat mixes English into the lines; an Arabic speaker's Arabic is left out
  // by its letters, and their English may be the language they are learning.
  const own = input.learner === "en" ? "English" : "";
  return {
    model: "openai/gpt-oss-120b",
    temperature: 0.3,
    reasoning_effort: "low" as const,
    max_completion_tokens: wordLessonTokens(lesson),
    messages: [
      {
        role: "system" as const,
        content: `${ASSISTANT_IDENTITY_PROMPT}
You are answering in writing beside a voice conversation and its board, where the learner selected some words.
${wordLessonRules(en, lesson.words.length === 1, "talk", own)}
- ${explainIn(en ? "en" : "ar")}
- Task: ${WORD_LESSON_TASK}`,
      },
      {
        role: "user" as const,
        content: `NEARBY TEXT (only to show which meaning is right):\n${input.context}\n\nSelected text (teach only this): «${lesson.text}»\nANSWER SKELETON:\n${wordLessonSkeleton(lesson)}`,
      },
    ],
  };
}
