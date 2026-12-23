// Shadowing: what the learner has mastered, what is hard and what is due, and which cards a
// session of 15, 20 or 30 takes. Pure: no DOM, the storage part is in progress-store.ts.
// Progress belongs to the spoken text, not to the card's place, so moving or renaming a
// sub-subject keeps it.
import type { ShadowItem } from "./cards.ts";

/** [level 0 to 5, the day it is due (days since 1970), 1 when it is hard]. */
export type Mark = [level: number, due: number, hard: 0 | 1];
export type Marks = Record<string, Mark>;

/** How many days until a card said right comes back, by the level it reached. */
export const RETURNS = [1, 3, 7, 16, 35];
export const MASTERED = 4;
export const SIZES = [15, 20, 30] as const;

/** How one card ended in a session. */
export type Outcome =
  /** Right on the first try. */
  | "right"
  /** Right, but not on the first try. */
  | "later"
  /** The learner says it was right though it was not heard so. */
  | "mine"
  /** Left with a word close or missing. */
  | "wrong"
  /** Left without a try that was heard: nothing changes. */
  | "unheard";

/** The learner's own calendar day, as a number. */
export const dayOf = (date: Date) =>
  Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);

export function markAfter(before: Mark | undefined, outcome: Outcome, today: number): Mark | null {
  const level = before?.[0] ?? 0;
  if (outcome === "unheard") return before ?? null;
  if (outcome === "right") {
    const next = Math.min(RETURNS.length, level + 1);
    return [next, today + RETURNS[next - 1], 0];
  }
  // Checked again tomorrow, with the level it had.
  if (outcome === "later") return [Math.max(1, level), today + 1, 1];
  if (outcome === "mine") return [Math.max(1, level), today + 1, 0];
  return [Math.max(0, level - 1), today, 1];
}

export type Standing = "new" | "hard" | "due" | "resting";
export function standing(mark: Mark | undefined, today: number): Standing {
  if (!mark) return "new";
  if (mark[2]) return "hard";
  return mark[1] <= today ? "due" : "resting";
}

export type Tally = Record<Standing, number> & { total: number; mastered: number };
export function tally(items: ShadowItem[], marks: Marks, today: number): Tally {
  const out: Tally = { new: 0, hard: 0, due: 0, resting: 0, total: items.length, mastered: 0 };
  for (const item of items) {
    const mark = marks[item.key];
    out[standing(mark, today)] += 1;
    if (mark && mark[0] >= MASTERED && !mark[2]) out.mastered += 1;
  }
  return out;
}

export type Square = { shade: 0 | 1 | 2 | 3; hard: boolean };
export const SQUARE = 10;
/** The map of a sub-subject: one square for every ten cards, darker to whiter as they are learnt. */
export function squares(items: ShadowItem[], marks: Marks): Square[] {
  const out: Square[] = [];
  for (let i = 0; i < items.length; i += SQUARE) {
    const group = items.slice(i, i + SQUARE).map((item) => marks[item.key]);
    const share = group.reduce((n, m) => n + Math.min(MASTERED, m?.[0] ?? 0), 0);
    const part = share / (group.length * MASTERED);
    const shade = !group.some(Boolean) ? 0 : part >= 0.95 ? 3 : part >= 0.5 ? 2 : 1;
    out.push({ shade, hard: group.some((m) => m?.[2] === 1) });
  }
  return out;
}

export type Kind = "mix" | "hard" | "due" | "new";

function shuffled<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How the smart mix fills a session: about 30% hard, 35% due and the rest new, short lists topped up. */
export function mixCounts(have: Tally, size: number) {
  const hard = Math.min(have.hard, Math.round(size * 0.3));
  const due = Math.min(have.due, Math.round(size * 0.35));
  const fresh = Math.min(have.new, size - hard - due);
  const counts = { hard, due, new: fresh, resting: 0 };
  for (const kind of ["due", "hard", "resting"] as const) {
    const room = size - counts.hard - counts.due - counts.new - counts.resting;
    counts[kind] += Math.min(room, have[kind] - counts[kind]);
  }
  return counts;
}

/** The cards of one session. New ones come in the board's order, the rest shuffled. */
export function pickSession(
  items: ShadowItem[],
  marks: Marks,
  kind: Kind,
  size: number,
  today: number,
  random: () => number = Math.random,
): ShadowItem[] {
  const by: Record<Standing, ShadowItem[]> = { new: [], hard: [], due: [], resting: [] };
  for (const item of items) by[standing(marks[item.key], today)].push(item);
  if (kind !== "mix") {
    return (kind === "new" ? by.new : shuffled(by[kind], random)).slice(0, size);
  }
  const counts = mixCounts(tally(items, marks, today), size);
  // The cards that would come back soonest fill a session that has nothing else left.
  by.resting.sort((a, b) => marks[a.key][1] - marks[b.key][1]);
  const chosen = [
    ...shuffled(by.hard, random).slice(0, counts.hard),
    ...shuffled(by.due, random).slice(0, counts.due),
    ...by.new.slice(0, counts.new),
    ...by.resting.slice(0, counts.resting),
  ];
  const order = shuffled(chosen, random);
  // Starts on a card already known a little, so the first minute feels easy.
  const easy = order.findIndex((item) => standing(marks[item.key], today) === "due");
  if (easy > 0) order.unshift(...order.splice(easy, 1));
  return order;
}
