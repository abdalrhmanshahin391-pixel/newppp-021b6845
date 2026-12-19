// The server's check of a learner's selection, and the trusted context Uzywa gets for it. Pure.
// The browser sends which named pieces were selected (data-seg) and the text it saw. The text must
// really be in those pieces of the guide, or the request is refused: a selection can never carry
// new instructions to Uzywa. Uzywa then reads the guide's own text, never the browser's.
import {
  guideSegments,
  normalizeStudyText,
  sectionId,
  type GuideSegment,
} from "../guides/guide-blocks.ts";
import { guideSlides, type GuideContent } from "../guides/guide-content.ts";
import {
  classifySelection,
  isTableSelection,
  type SelectionKind,
  type StudyAction,
} from "./study-actions.ts";
import { MAX_SELECTION_CHARS, MAX_TABLE_CHARS, MAX_TABLE_PIECES } from "./study-limits.ts";

export const MAX_SELECTED_SEGMENTS = 12;
/** The most named pieces the page may send: a whole table (any other selection stays at 12). */
export const MAX_REQUEST_SEGMENTS = MAX_TABLE_PIECES;
export const MAX_CONTEXT_CHARS = 2400;

export type SelectionInput = {
  segIds: string[];
  exact: string;
  /** What was selected inside each piece, in the same order as segIds (lets a word be cut). */
  parts?: string[];
};

export type ResolvedSelection = {
  ok: true;
  quote: string;
  kind: SelectionKind;
  segments: GuideSegment[];
  blockIds: string[];
  section: string | null;
  context: string;
};

export type SelectionRefusal = {
  ok: false;
  code: "empty" | "unknown_piece" | "selection_mismatch" | "too_long";
};

function tokens(text: string): string[] {
  return normalizeStudyText(text)
    .toLowerCase()
    .split(/[^\p{L}\p{N}'’+-]+/u)
    .filter(Boolean);
}

/** Every word of the selection must be in the named pieces; one piece must contain it whole. */
export function selectionMatches(
  exact: string,
  segments: GuideSegment[],
  parts?: Map<string, string>,
): boolean {
  const quote = normalizeStudyText(exact);
  if (!quote || !segments.length) return false;
  if (segments.length === 1) return segments[0].text.includes(quote);
  if (parts && segments.every((segment) => parts.has(segment.seg))) {
    // Each piece's part must be inside that piece, and together they must be the quote.
    const pieces = segments.map((segment) => normalizeStudyText(parts.get(segment.seg) ?? ""));
    return (
      pieces.every((piece, index) => Boolean(piece) && segments[index].text.includes(piece)) &&
      normalizeStudyText(pieces.join(" ")) === quote
    );
  }
  const known = new Set(segments.flatMap((segment) => tokens(segment.text)));
  return tokens(quote).every((token) => known.has(token));
}

function blockText(all: GuideSegment[], block: string): string {
  return all
    .filter((segment) => segment.block === block)
    .map((segment) => segment.text)
    .join(" | ");
}

/** The pieces around the selection: its whole row or item, the one before and after, the heading. */
export function buildStudyContext(
  content: GuideContent,
  all: GuideSegment[],
  chosen: GuideSegment[],
  action: StudyAction,
  objectives: string[],
): string {
  const lines: string[] = [`Guide: ${normalizeStudyText(content.title)}`];
  const section = chosen.find((segment) => segment.section)?.section ?? null;
  if (section) {
    const heading = all.find((segment) => segment.seg === `${section}.h`)?.text;
    if (heading) lines.push(`Section: ${heading}`);
  }
  if (action === "summarize_section" && section) {
    // The whole slide (page) the section is on: a rule's section alone often has one example, and
    // its table and examples sit in the next sections of the same slide.
    const index = Number(section.slice(1)) - 1;
    const slide = guideSlides(content).find((item) => item.sections.includes(index));
    const ids = new Set((slide?.sections ?? [index]).map(sectionId));
    if (!ids.has(section)) ids.add(section);
    const blocks = [
      ...new Set(all.filter((s) => s.section && ids.has(s.section)).map((s) => s.block)),
    ];
    lines.push(...blocks.map((block) => `- ${blockText(all, block)}`));
  } else {
    for (const segment of chosen) lines.push(`Selected (${segment.role}): ${segment.text}`);
    const blocks = [...new Set(chosen.map((segment) => segment.block))];
    const order = [...new Set(all.map((segment) => segment.block))];
    for (const block of blocks) {
      const whole = blockText(all, block);
      if (!chosen.some((segment) => segment.text === whole))
        lines.push(`Whole row or item: ${whole}`);
    }
    const first = order.indexOf(blocks[0]);
    const last = order.indexOf(blocks[blocks.length - 1]);
    const before = order[first - 1];
    const after = order[last + 1];
    const sameSection = (block: string | undefined) =>
      block && all.find((segment) => segment.block === block)?.section === section;
    if (sameSection(before)) lines.push(`Before: ${blockText(all, before as string)}`);
    if (sameSection(after)) lines.push(`After: ${blockText(all, after as string)}`);
    if (action === "gist") {
      // «فهّمني» teaches the idea, so it needs the rest of the page: a rule's own section often
      // has one example, and the questions with their answers (du asks, ich answers) sit in the
      // table of the next section on the same slide (Dec 17 2026, a learner got lost on this).
      const intro = all.find((segment) => segment.seg === "i")?.text;
      if (intro) lines.push(`Lesson intro: ${intro}`);
      const index = section ? Number(section.slice(1)) - 1 : -1;
      const slide = guideSlides(content).find((item) => item.sections.includes(index));
      const ids = new Set((slide?.sections ?? []).map(sectionId));
      const listed = new Set([...blocks, before, after]);
      const page = [
        ...new Set(all.filter((s) => s.section && ids.has(s.section)).map((s) => s.block)),
      ].filter((block) => !listed.has(block));
      if (page.length) {
        lines.push("Same page of the lesson:");
        lines.push(...page.map((block) => `- ${blockText(all, block)}`));
      }
    }
  }
  const terms = [...new Set(chosen.flatMap((segment) => segment.terms))];
  if (terms.length) lines.push(`Taught terms: ${terms.join(", ")}`);
  const note = all.find((segment) => segment.seg === "a")?.text;
  if (note && action === "compare_arabic") lines.push(`Arabic note in the guide: ${note}`);
  if (objectives.length) lines.push(`Lesson goals: ${objectives.slice(0, 6).join("; ")}`);
  return lines.join("\n").slice(0, MAX_CONTEXT_CHARS);
}

/**
 * A table selection laid out for the model: its heading, then each row on its own line with its
 * cells joined ("Wie heißt du? – ما اسمك؟"), so flashcards and questions pair each German line
 * with its meaning instead of reading the whole table as one run-on sentence.
 */
export function tableRows(chosen: GuideSegment[], parts?: Map<string, string>): string {
  const lines: string[] = [];
  for (const block of new Set(chosen.map((segment) => segment.block))) {
    const pieces = chosen.filter((segment) => segment.block === block);
    const cells = pieces
      .map((segment) => normalizeStudyText(parts?.get(segment.seg) || segment.text))
      .filter(Boolean);
    if (cells.length) lines.push(cells.join(" – "));
  }
  return lines.join("\n");
}

export function resolveSelection(
  content: GuideContent,
  input: SelectionInput,
  action: StudyAction,
  objectives: string[] = [],
): ResolvedSelection | SelectionRefusal {
  const all = guideSegments(content);
  const byId = new Map(all.map((segment) => [segment.seg, segment]));
  const ids = [...new Set(input.segIds)];
  if (!ids.length) return { ok: false, code: "empty" };
  if (ids.length > MAX_REQUEST_SEGMENTS) return { ok: false, code: "too_long" };
  const chosen: GuideSegment[] = [];
  for (const id of ids) {
    const segment = byId.get(id);
    if (!segment) return { ok: false, code: "unknown_piece" };
    chosen.push(segment);
  }
  // Keep the page order whatever order the browser sent.
  chosen.sort((a, b) => all.indexOf(a) - all.indexOf(b));
  const quote = normalizeStudyText(input.exact);
  // A whole table may be bigger than any other selection; everything else keeps the old limits.
  const table = isTableSelection(chosen);
  if (!table && ids.length > MAX_SELECTED_SEGMENTS) return { ok: false, code: "too_long" };
  if (quote.length > (table ? MAX_TABLE_CHARS : MAX_SELECTION_CHARS))
    return { ok: false, code: "too_long" };
  if (action === "summarize_section") {
    // A whole section is asked for by naming its heading: no text to match.
    const section = chosen[0].section;
    if (!section) return { ok: false, code: "unknown_piece" };
    return {
      ok: true,
      quote: chosen[0].text,
      kind: "rule",
      segments: chosen,
      blockIds: [chosen[0].block],
      section,
      context: buildStudyContext(content, all, chosen, action, objectives),
    };
  }
  if (!quote) return { ok: false, code: "empty" };
  const parts =
    input.parts && input.parts.length === input.segIds.length
      ? new Map(input.segIds.map((id, index) => [id, input.parts?.[index] ?? ""]))
      : undefined;
  if (!selectionMatches(quote, chosen, parts)) return { ok: false, code: "selection_mismatch" };
  const kind = classifySelection({ exact: quote, segments: chosen }, { wholeTables: true });
  if (kind === "too_long" || kind === "non_text")
    return { ok: false, code: kind === "too_long" ? "too_long" : "empty" };
  return {
    ok: true,
    quote: kind === "table_cells" ? tableRows(chosen, parts) : quote,
    kind,
    segments: chosen,
    blockIds: [...new Set(chosen.map((segment) => segment.block))],
    section: chosen.find((segment) => segment.section)?.section ?? null,
    context: buildStudyContext(content, all, chosen, action, objectives),
  };
}

export const REFUSAL_TEXT: Record<SelectionRefusal["code"], string> = {
  empty: "حدّد كلام من الدرس.",
  unknown_piece: "ما لقيت هالجزء بالدرس. حدّده مرة ثانية.",
  selection_mismatch: "التحديد ما طابق نص الدرس. حدّده مرة ثانية.",
  too_long: "التحديد كبير. حدّد جزء أصغر.",
};

/** The same refusals for a site shown in English. */
export const REFUSAL_TEXT_EN: Record<SelectionRefusal["code"], string> = {
  empty: "Select some text from the lesson.",
  unknown_piece: "I couldn't find that part in the lesson. Select it again.",
  selection_mismatch: "The selection didn't match the lesson's text. Select it again.",
  too_long: "That selection is too long. Select a smaller part.",
};
