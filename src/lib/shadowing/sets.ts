// A pick cut into sessions of 30 (a small one is one session): which cards are in which session,
// and which sessions are finished. A set keeps its own cards in their first order, so session 3 is
// always the same thirty; cards saved later join at the end. Which cards are said right is not kept here but in the marks
// (progress.ts), so a set that makes room for a newer one takes no progress with it. Pure: no DOM.
import type { Kind, Mark, Marks } from "./progress.ts";

/** Cards in one session. */
export const EACH = 30;
/** Sets kept, small and big ones apart; the one not opened for the longest time makes room. */
export const KEPT = 10;
/** Letters of a card's key that a set keeps: enough to tell every card of a board apart. */
const LETTERS = 7;

/** How a session was finished; they add up. */
export const HEARD = 1;
export const SAID = 2;
export const BY_HAND = 4;

export type CardSet = {
  id: string;
  kind: Kind;
  /** What was picked: subject names, and `subject\nsub` for single sub-subjects. Empty is all. */
  from: string[];
  /** The cards, seven letters each. */
  cards: string;
  /** One digit for each session: HEARD, SAID and BY_HAND added up. */
  done: string;
  /** When it was last opened, in ms. */
  used: number;
  /** For each session that was started: when for the first time, and when last, in ms. */
  times?: Record<string, [first: number, last: number]>;
};
export type Session<T> = {
  n: number;
  items: T[];
  how: number;
  /** Missing when it was never started, or only before the times were kept. */
  time?: [first: number, last: number];
};

export const shortKey = (key: string) => key.slice(0, LETTERS).padEnd(LETTERS, ".");
const cardsOf = (set: CardSet) => set.cards.match(new RegExp(`.{${LETTERS}}`, "g")) ?? [];
const sessionsIn = (cards: number) => Math.ceil(cards / EACH);

export const isSet = (value: unknown): value is CardSet => {
  const set = value as CardSet;
  return (
    Boolean(set) &&
    typeof set === "object" &&
    [set.id, set.cards, set.done].every((one) => typeof one === "string") &&
    set.cards.length % LETTERS === 0 &&
    /^[0-7]*$/.test(set.done) &&
    ["mix", "hard", "due", "new"].includes(set.kind) &&
    Array.isArray(set.from) &&
    set.from.every((one) => typeof one === "string") &&
    Number.isFinite(set.used)
  );
};

const isTime = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((n) => Number.isFinite(n) && n > 0);

/** When the set was made: its name says it ("s" and the ms, see setName). */
export function madeAt(set: CardSet): number | null {
  const ms = /^s[0-9a-z]{8}$/.test(set.id) ? parseInt(set.id.slice(1), 36) : NaN;
  // A year that this page existed in, or the name says something else.
  return ms > Date.UTC(2026, 0) && ms < Date.UTC(2050, 0) ? ms : null;
}
export const setName = (now: number) => `s${now.toString(36)}`;

/** The set with one of its sessions started now. */
export const started = (set: CardSet, n: number, now: number): CardSet => {
  const before = set.times?.[n];
  return {
    ...set,
    used: now,
    times: { ...set.times, [n]: [isTime(before) ? before[0] : now, now] },
  };
};

export function newSet(
  id: string,
  kind: Kind,
  from: string[],
  items: { key: string; sample?: true }[],
  used: number,
): CardSet {
  return withNew({ id, kind, from, cards: "", done: "", used }, items);
}

/**
 * The set with the picked cards it does not hold yet at its end; a session that grew is open again.
 * A set made of the learner's own cards only is not given the site's sample cards later.
 */
export function withNew(set: CardSet, items: { key: string; sample?: true }[]): CardSet {
  const cards = cardsOf(set);
  const held = new Set(cards);
  const samples = !cards.length || items.some((one) => one.sample && held.has(shortKey(one.key)));
  const wanted = items.filter((one) => samples || !one.sample).map((one) => shortKey(one.key));
  const added = [...new Set(wanted)].filter((key) => !held.has(key));
  const done = set.done.slice(0, added.length ? Math.floor(cards.length / EACH) : undefined);
  const all = [...cards, ...added];
  return { ...set, cards: all.join(""), done: done.padEnd(sessionsIn(all.length), "0") };
}

/** Its sessions with the cards still on the board (deleted ones leave a gap, nothing moves up). */
export function sessionsOf<T>(set: CardSet, board: Map<string, T>): Session<T>[] {
  const cards = cardsOf(set);
  return Array.from({ length: sessionsIn(cards.length) }, (_, n) => ({
    n,
    items: cards.slice(n * EACH, (n + 1) * EACH).flatMap((key) => board.get(key) ?? []),
    how: Number(set.done[n] ?? 0),
    time: isTime(set.times?.[n]) ? set.times[n] : undefined,
  })).filter((one) => one.items.length);
}

export function finish(set: CardSet, n: number, how: number, on = true): CardSet {
  const next = on ? Number(set.done[n] ?? 0) | how : Number(set.done[n] ?? 0) & ~how;
  return { ...set, done: set.done.slice(0, n) + next + set.done.slice(n + 1) };
}

/** A card with a green tick: said right, or ticked by the learner, and not gone wrong since. */
export const isTicked = (mark: Mark | undefined) => Boolean(mark && !mark[2]);
export const tickedIn = (items: { key: string }[], marks: Marks) =>
  items.filter((item) => isTicked(marks[item.key])).length;

/** Gone through to the end, called finished by the learner, or every card of it ticked. */
export const isFinished = (one: Session<{ key: string }>, marks: Marks) =>
  one.how > 0 || tickedIn(one.items, marks) === one.items.length;

/** The first session still to do. */
export const nextOf = <T extends { key: string }>(sessions: Session<T>[], marks: Marks) =>
  sessions.find((one) => !isFinished(one, marks));

const isSmall = (set: CardSet) => cardsOf(set).length <= EACH;
/**
 * The kept sets with this one in front: the last used first. Ten of one session and ten of more, so
 * a few small picks never push out a big set that the learner is in the middle of.
 */
export function keep(sets: CardSet[], set: CardSet): CardSet[] {
  const all = [set, ...sets.filter((one) => one.id !== set.id)].sort((a, b) => b.used - a.used);
  const small = all.filter(isSmall).slice(0, KEPT);
  const big = all.filter((one) => !isSmall(one)).slice(0, KEPT);
  return all.filter((one) => small.includes(one) || big.includes(one));
}
