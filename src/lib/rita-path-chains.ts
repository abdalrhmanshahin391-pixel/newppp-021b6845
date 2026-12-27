// The lesson path holds two chains that do not wait for each other: the green study lessons and the
// yellow words stops. In each chain the learner finishes one stop to open the next one of the same
// colour, whatever they did in the other. The lessons' chain comes from the server
// (lessonPathStates); this file makes the words' one. Pure: no React, no database.
import { levelRank, statesFrom, type Level, type ViewState } from "./rita-path-levels.ts";
import type { PathItem } from "./rita-path-layout.ts";

/** Parts a study lesson's practice must reach to count as finished: every part passed. */
export const LESSON_PASS_STARS = 2;

/**
 * Whether a finished lesson counts on the path. A study lesson counts when every part of its
 * practice was passed, alone or after the review questions (two stars or more in the lesson engine);
 * going through it on wrong answers only gives one star and the lesson stays open to do again. The
 * spoken lessons are judged goal by goal, so finishing one is enough.
 */
export function lessonCounts(row: { status: string; stars: number }, study: boolean): boolean {
  return row.status === "completed" && (!study || row.stars >= LESSON_PASS_STARS);
}

type LessonNode = { type: "lesson"; lesson: { level: Level } };
type ItemNode = { type: "item"; item: PathItem };

/**
 * A words stop whose finishing is known. `done` is missing when the account's finished stops could
 * not be read; nothing is locked then, so nobody is held at a stop that cannot be finished.
 */
export function isTrackedWords(item: PathItem): boolean {
  return (
    item.kind === "exercises" &&
    item.exercise_mode === "words" &&
    (item.word_count ?? 0) > 0 &&
    typeof item.done === "boolean"
  );
}

export type WordsStop = { id: string; level: Level; state: "done" | "current" | "locked" };

/** The words stops in road order, each with its level and its place in the chain. */
export function wordsChain(nodes: (LessonNode | ItemNode)[]): WordsStop[] {
  const firstLesson = nodes.find((node): node is LessonNode => node.type === "lesson");
  // A stop without a level of its own belongs to the lessons around it.
  let level: Level = firstLesson?.lesson.level ?? "A1";
  let open = true;
  const chain: WordsStop[] = [];
  for (const node of nodes) {
    if (node.type === "lesson") {
      level = node.lesson.level;
      continue;
    }
    if (!isTrackedWords(node.item)) continue;
    const state = node.item.done ? "done" : open ? "current" : "locked";
    if (state === "current") open = false;
    chain.push({ id: node.item.id, level: node.item.map_level ?? level, state });
  }
  return chain;
}

/** The furthest level the words stops have taken the learner to; null before the first is done. */
export function wordsReach(chain: WordsStop[], states: Map<string, ViewState>): Level | null {
  let reach: Level | null = null;
  for (const stop of chain) {
    const state = states.get(stop.id);
    if (state !== "done" && state !== "current") continue;
    if (!reach || levelRank(stop.level) > levelRank(reach)) reach = stop.level;
  }
  return reach;
}

/** The chain as the learner sees it, with the level they chose to start from («ابدأ من هون»). */
export function wordsStates(chain: WordsStop[], start: Level | null): Map<string, ViewState> {
  return statesFrom(chain, (stop) => stop.level, start);
}
