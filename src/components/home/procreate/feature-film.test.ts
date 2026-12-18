import assert from "node:assert/strict";
import test from "node:test";
import {
  CHAPTERS,
  CUES,
  LOOP,
  SPOTS,
  STAGE,
  cardAt,
  chapterAt,
  cueFloor,
  layoutFor,
  loopTime,
  pointerAt,
  stageScale,
  untilNextCue,
} from "./feature-film.ts";

test("every cue sits inside one turn, and the story keeps its order", () => {
  const order = Object.keys(CUES) as (keyof typeof CUES)[];
  for (let i = 0; i < order.length; i++) {
    const at = CUES[order[i]];
    assert.ok(at >= 0 && at < LOOP, `${order[i]} is inside the turn`);
    if (i > 0) assert.ok(at > CUES[order[i - 1]], `${order[i]} comes after ${order[i - 1]}`);
  }
});

test("the chapters cover the whole turn with no gap", () => {
  assert.equal(CHAPTERS[0].from, 0);
  assert.equal(CHAPTERS.at(-1)!.to, LOOP);
  for (let i = 1; i < CHAPTERS.length; i++) assert.equal(CHAPTERS[i].from, CHAPTERS[i - 1].to);
  assert.equal(chapterAt(0), 0);
  assert.equal(chapterAt(CUES.cards), 1);
  assert.equal(chapterAt(CUES.q1), 2);
  assert.equal(chapterAt(LOOP - 0.01), 2);
});

test("the clock loops and only stops at cues", () => {
  assert.equal(loopTime(LOOP + 2), 2);
  assert.equal(cueFloor(0.1), 0);
  assert.equal(cueFloor(CUES.flip1 + 0.3), CUES.flip1);
  assert.ok(Math.abs(untilNextCue(CUES.flip1) - (CUES.card2 - CUES.flip1)) < 1e-9);
  assert.ok(Math.abs(untilNextCue(CUES.out) - (LOOP - CUES.out)) < 1e-9);
});

test("the flashcards turn in order and flip to their meaning", () => {
  assert.deepEqual(cardAt(CUES.cards), { index: 0, flipped: false });
  assert.deepEqual(cardAt(CUES.flip1), { index: 0, flipped: true });
  assert.deepEqual(cardAt(CUES.card2), { index: 1, flipped: false });
  assert.deepEqual(cardAt(CUES.flip2), { index: 1, flipped: true });
  assert.deepEqual(cardAt(CUES.card3), { index: 2, flipped: false });
});

test("the pointer hides at the start and the end, and every spot is on the stage", () => {
  assert.equal(pointerAt(0), null);
  assert.equal(pointerAt(CUES.end), null);
  assert.equal(pointerAt(CUES.wheel), "chipCards");
  assert.equal(pointerAt(CUES.aim1), "opt1");
  for (const layout of ["wide", "narrow"] as const) {
    for (const [x, y] of Object.values(SPOTS[layout])) {
      assert.ok(x >= 0 && x <= STAGE[layout].w && y >= 0 && y <= STAGE[layout].h);
    }
  }
});

test("a laptop gets chat beside the board, a phone the board from below", () => {
  assert.equal(layoutFor(1200), "wide");
  assert.equal(layoutFor(360), "narrow");
  assert.equal(stageScale("wide", 2000), 1);
  assert.ok(Math.abs(stageScale("wide", 780) - 0.75) < 1e-9);
  assert.ok(stageScale("narrow", 340) < 1);
});
