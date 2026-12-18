/**
 * The free-talk film on the home page (`FeatureFilm`): one clock, in seconds, that loops. Each cue
 * is the moment a step of the story starts; the page re-draws only at a cue, and CSS moves things
 * between them. It plays by itself and has no controls (the owner's choice, Dec 2026: "like the
 * explainers big sites have, not a video you skip through").
 */

/** One turn of the film, in seconds. */
export const LOOP = 35;

export const CUES = {
  // 1. Free talk: the learner speaks, Uzywa answers and writes the words on the board.
  open: 0.3,
  greet: 0.8,
  listen: 1.8,
  speak: 2.4,
  heard: 4.6,
  reply: 5.0,
  writing: 6.2,
  written: 7.4,
  // 2. Flashcards: select the table on the board, Emith's wheel, the cards.
  point: 12.0,
  select: 12.7,
  emith: 14.1,
  wheel: 14.7,
  pickCards: 15.7,
  cards: 16.3,
  flip1: 17.5,
  card2: 18.8,
  flip2: 19.8,
  card3: 21.0,
  // 3. Exercises from the same words.
  back: 22.5,
  pickPractice: 23.4,
  practice: 24.0,
  q1: 25.0,
  aim1: 26.0,
  pick1: 26.7,
  q2: 28.0,
  aim2: 28.9,
  pick2: 29.6,
  // The end card, then the film starts again.
  end: 31.2,
  out: 34.4,
} as const;

export type Cue = keyof typeof CUES;

export type ChapterId = "talk" | "cards" | "practice";

export const CHAPTERS: { id: ChapterId; from: number; to: number }[] = [
  { id: "talk", from: 0, to: CUES.point },
  { id: "cards", from: CUES.point, to: CUES.back },
  { id: "practice", from: CUES.back, to: LOOP },
];

const TIMES = Object.values(CUES).sort((a, b) => a - b);

/** The time inside one turn (a clock that has run for `elapsed` seconds). */
export function loopTime(elapsed: number): number {
  const t = elapsed % LOOP;
  return t < 0 ? t + LOOP : t;
}

/** The last cue at or before `t` (0 before the first one): what the page draws at `t`. */
export function cueFloor(t: number): number {
  let at = 0;
  for (const c of TIMES) {
    if (c <= t + 1e-9) at = c;
    else break;
  }
  return at;
}

/** Seconds from `t` to the next cue, or to the end of the turn. */
export function untilNextCue(t: number): number {
  for (const c of TIMES) if (c > t + 1e-9) return c - t;
  return LOOP - t;
}

/** Which chapter `t` falls in. */
export function chapterAt(t: number): number {
  const i = CHAPTERS.findIndex((c) => t >= c.from && t < c.to);
  return i < 0 ? CHAPTERS.length - 1 : i;
}

/** True once the film has reached `cue` in this turn. */
export function reached(t: number, cue: Cue): boolean {
  return t + 1e-9 >= CUES[cue];
}

/** Which flashcard is in front (0–2) and whether it shows its meaning. */
export function cardAt(t: number): { index: number; flipped: boolean } {
  if (reached(t, "card3")) return { index: 2, flipped: false };
  if (reached(t, "flip2")) return { index: 1, flipped: true };
  if (reached(t, "card2")) return { index: 1, flipped: false };
  if (reached(t, "flip1")) return { index: 0, flipped: true };
  return { index: 0, flipped: false };
}

/** Where the pointer rests, as a named spot of the stage, or null while it is hidden. */
export type Spot =
  "rest" | "rowsStart" | "rowsEnd" | "chipCards" | "chipPractice" | "opt1" | "opt2";

export function pointerAt(t: number): Spot | null {
  if (reached(t, "end")) return null;
  if (reached(t, "aim2")) return "opt2";
  if (reached(t, "q2")) return "rest";
  if (reached(t, "aim1")) return "opt1";
  if (reached(t, "practice")) return "rest";
  if (reached(t, "back")) return "chipPractice";
  if (reached(t, "cards")) return "rest";
  if (reached(t, "wheel")) return "chipCards";
  if (reached(t, "select")) return "rowsEnd";
  if (reached(t, "point")) return "rowsStart";
  return null;
}

/**
 * The stage is drawn at a fixed size and scaled to fit: a laptop layout (chat beside the board) or
 * a phone layout (the board as a sheet from below), like the real free-talk page.
 */
export const STAGE = {
  wide: { w: 1040, h: 620 },
  narrow: { w: 380, h: 700 },
} as const;

export type Layout = keyof typeof STAGE;

/** The laptop layout from this many CSS pixels of room; below it, the phone layout. */
export const WIDE_FROM = 680;

export function layoutFor(width: number): Layout {
  return width >= WIDE_FROM ? "wide" : "narrow";
}

/** How much the stage is scaled to fill `width` (the phone layout grows a little at most). */
export function stageScale(layout: Layout, width: number): number {
  const k = width / STAGE[layout].w;
  return Math.max(0.2, Math.min(layout === "wide" ? 1 : 1.12, k));
}

/** The pointer's spots, in stage pixels (they match the sizes in feature-film.css). */
export const SPOTS: Record<Layout, Record<Spot, [number, number]>> = {
  wide: {
    rest: [930, 596],
    rowsStart: [590, 210],
    rowsEnd: [1000, 390],
    chipCards: [962, 490],
    chipPractice: [860, 548],
    opt1: [700, 270],
    opt2: [700, 382],
  },
  narrow: {
    rest: [300, 680],
    rowsStart: [36, 256],
    rowsEnd: [350, 428],
    chipCards: [294, 590],
    chipPractice: [190, 644],
    opt1: [130, 270],
    opt2: [130, 382],
  },
};
