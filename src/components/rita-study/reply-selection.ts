// A selection in Uzywa's own answers (the left column). Only the text of one answer counts (each is
// marked data-reply-text); the learner's words, buttons and the report link do not. The selected
// text and the answer are read the same way (every text piece joined with a space), so the server
// can check that the one is inside the other. The free conversation reads its chat the same way,
// with its own mark on every line, the learner's too (data-chat-line, FreeTalkEmith.tsx).

import { uiText } from "../../lib/ui-language.ts";

export type ReplySelection = {
  /** What the learner selected, spaces folded. */
  exact: string;
  /** The whole answer it comes from, read the same way. */
  reply: string;
  range: Range;
  takenAt: number;
};

export type ReplySelectionRead = ReplySelection | { problem: string } | null;

const ANSWER = "[data-reply-text]";

function answerOf(node: Node | null, scope: string): Element | null {
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  return element?.closest(scope) ?? null;
}

/** The text of the part of `scope` inside `range` (all of it without a range). */
function textIn(scope: Element, range: Range | null): string {
  const doc = scope.ownerDocument;
  const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const pieces: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (text.parentElement?.closest("[aria-hidden='true']")) continue;
    if (!range) {
      pieces.push(text.data);
      continue;
    }
    if (!range.intersectsNode(text)) continue;
    let from = 0;
    let to = text.data.length;
    if (text === range.startContainer) from = range.startOffset;
    if (text === range.endContainer) to = range.endOffset;
    pieces.push(text.data.slice(from, to));
  }
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * The selection when it is in Uzywa's answers inside `root`; a problem when it is there but not
 * usable (two answers, or the learner's own words with it); null when it is not in `root`.
 * `scope` names the lines that count (Uzywa's answers by default), `problem` what to say when a
 * selection runs over two of them.
 */
export function readReplySelection(
  root: Element,
  options: { scope?: string; problem?: string } = {},
): ReplySelectionRead {
  const scope = options.scope ?? ANSWER;
  const selection = root.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const start = answerOf(range.startContainer, scope);
  const end = answerOf(range.endContainer, scope);
  if (!start || start !== end)
    return {
      problem:
        options.problem ??
        uiText("Select from just one of Uzywa's answers.", "حدّد من رد واحد ليوزيوا."),
    };
  const exact = textIn(start, range);
  if (!exact) return null;
  return {
    exact,
    reply: textIn(start, null),
    range: range.cloneRange(),
    takenAt: Date.now(),
  };
}

/** One selected piece of an answer: its text, and the table row and cell it sits in (if any). */
export type ReplyPiece = { text: string; row: number | null; cell: number | null; head: boolean };

/**
 * The selected pieces laid out for flashcards and questions: a sheet table's rows one per line with
 * their cells joined ("heiße – اسمي"), its head row left out, other lines as they are. Pure.
 */
export function replyPracticeLines(pieces: ReplyPiece[]): string {
  const lines: string[] = [];
  let row: number | null = null;
  let cells: string[] = [];
  let cell: number | null = null;
  const flush = () => {
    const line = cells
      .map((text) => text.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" – ");
    if (line) lines.push(line);
    cells = [];
  };
  for (const piece of pieces) {
    if (piece.head) continue;
    if (piece.row !== row || piece.row === null) {
      flush();
      row = piece.row;
      cell = piece.cell;
      cells = [piece.text];
      continue;
    }
    if (piece.cell !== cell) {
      cell = piece.cell;
      cells.push(piece.text);
    } else cells[cells.length - 1] += ` ${piece.text}`;
  }
  flush();
  return lines.join("\n");
}

/** The selection in an answer as practice text: a table's rows one per line (see above). */
export function replyPracticeText(selection: ReplySelection): string {
  const range = selection.range;
  const start = range.startContainer;
  const answer = (start instanceof Element ? start : start.parentElement)?.closest(ANSWER);
  if (!answer) return selection.exact;
  const rows = new Map<Element, number>();
  const cellsSeen = new Map<Element, number>();
  const pieces: ReplyPiece[] = [];
  const walker = answer.ownerDocument.createTreeWalker(answer, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (text.parentElement?.closest("[aria-hidden='true']")) continue;
    if (!range.intersectsNode(text)) continue;
    let from = 0;
    let to = text.data.length;
    if (text === range.startContainer) from = range.startOffset;
    if (text === range.endContainer) to = range.endOffset;
    const part = text.data.slice(from, to);
    if (!part.trim()) continue;
    const cellElement = text.parentElement?.closest("td,th") ?? null;
    const rowElement = cellElement?.closest("tr") ?? null;
    if (rowElement && !rows.has(rowElement)) rows.set(rowElement, rows.size);
    if (cellElement && !cellsSeen.has(cellElement)) cellsSeen.set(cellElement, cellsSeen.size);
    pieces.push({
      text: part,
      row: rowElement ? (rows.get(rowElement) ?? null) : null,
      cell: cellElement ? (cellsSeen.get(cellElement) ?? null) : null,
      head: Boolean(rowElement && rowElement.querySelector("td") === null),
    });
  }
  // Text outside a table runs on: a paragraph's pieces stay one line.
  const merged: ReplyPiece[] = [];
  for (const piece of pieces) {
    const last = merged[merged.length - 1];
    if (last && last.row === null && piece.row === null) last.text += ` ${piece.text}`;
    else merged.push({ ...piece });
  }
  return replyPracticeLines(merged) || selection.exact;
}

type HighlightWindow = Window & {
  CSS?: { highlights?: Map<string, unknown> };
  Highlight?: new (...ranges: Range[]) => unknown;
};

/** Keeps the selected part of Uzywa's answer marked in dark red after the browser's selection goes. */
export function markReplySelection(range: Range | null): void {
  const target = (typeof window === "undefined" ? null : window) as HighlightWindow | null;
  const highlights = target?.CSS?.highlights;
  if (!highlights) return;
  if (!range || !target?.Highlight) highlights.delete("st-sel-reply");
  else highlights.set("st-sel-reply", new target.Highlight(range));
}
