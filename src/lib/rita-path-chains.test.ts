import assert from "node:assert/strict";
import test from "node:test";
import {
  isTrackedWords,
  lessonCounts,
  wordsChain,
  wordsReach,
  wordsStates,
} from "./rita-path-chains.ts";
import type { Level } from "./rita-path-levels.ts";
import type { PathItem } from "./rita-path-layout.ts";

const words = (id: string, done?: boolean, map_level: Level | null = null) => ({
  type: "item" as const,
  item: {
    id,
    kind: "exercises",
    exercise_mode: "words",
    word_count: 12,
    title: id,
    path_order: 1,
    map_level,
    resource_count: 0,
    quiz_count: 0,
    ...(done === undefined ? {} : { done }),
  } as PathItem,
});
const lesson = (level: Level) => ({ type: "lesson" as const, lesson: { level } });
const states = (chain: { id: string; state: string }[]) =>
  chain.map((stop) => `${stop.id}:${stop.state}`);

test("a new learner has the first words stop only; the lessons between do not matter", () => {
  const chain = wordsChain([
    words("w1", false),
    lesson("A1"),
    words("w2", false),
    lesson("A1"),
    words("w3", false),
  ]);
  assert.deepEqual(states(chain), ["w1:current", "w2:locked", "w3:locked"]);
});

test("finishing one words stop opens the next, and a finished one stays finished", () => {
  const chain = wordsChain([
    words("w1", true),
    words("w2", false),
    words("w3", true),
    words("w4", false),
  ]);
  assert.deepEqual(states(chain), ["w1:done", "w2:current", "w3:done", "w4:locked"]);
});

test("nothing is locked while the finished stops can't be read, and an empty stop is not in the chain", () => {
  assert.deepEqual(wordsChain([words("w1"), words("w2")]), []);
  const empty = words("w0", false);
  empty.item.word_count = 0;
  assert.equal(isTrackedWords(empty.item), false);
  assert.deepEqual(states(wordsChain([empty, words("w1", false)])), ["w1:current"]);
});

test("a stop without a level belongs to the lessons around it", () => {
  const chain = wordsChain([
    words("w1", true),
    lesson("A1"),
    lesson("A2"),
    words("w2", false),
    words("w3", false, "B1"),
  ]);
  assert.deepEqual(
    chain.map((stop) => stop.level),
    ["A1", "A2", "B1"],
  );
  assert.equal(wordsReach(chain, wordsStates(chain, null)), "A2");
});

test("starting from a level opens that level's first words stop", () => {
  const chain = wordsChain([
    words("a", false, "A1"),
    words("b", false, "A2"),
    words("c", false, "A2"),
  ]);
  const shown = wordsStates(chain, "A2");
  assert.equal(shown.get("b"), "current");
  assert.equal(shown.get("c"), "locked");
});

test("a study lesson counts after three minutes inside it; a spoken one once it is finished", () => {
  const time = (seconds: number) => ({ seconds, at: "2026-12-27T10:00:00Z" });
  assert.equal(lessonCounts({ status: "in_progress", study_time: time(179) }, true), false);
  assert.equal(lessonCounts({ status: "completed", study_time: time(180) }, true), true);
  // Its exercises alone do not finish it.
  assert.equal(lessonCounts({ status: "completed", study_time: null }, true), false);
  assert.equal(lessonCounts({ status: "completed" }, false), true);
  assert.equal(lessonCounts({ status: "in_progress" }, false), false);
});
