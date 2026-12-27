import assert from "node:assert/strict";
import test from "node:test";
import {
  STUDY_SECONDS,
  addStudyTime,
  readStudyTime,
  studiedEnough,
  studyTimeLeft,
} from "./study-time.ts";

const T = Date.parse("2026-12-27T10:00:00Z");

test("three minutes on the page finish the lesson, saved piece by piece", () => {
  let time = addStudyTime(readStudyTime({}), 0, T);
  for (let i = 1; i <= 11; i += 1) time = addStudyTime(time, 15, T + i * 15_000);
  assert.equal(time.seconds, 165);
  assert.equal(studiedEnough(time.seconds), false);
  time = addStudyTime(time, 15, T + 12 * 15_000);
  assert.equal(studiedEnough(time.seconds), true);
});

test("no save adds more than the time that passed", () => {
  const opened = addStudyTime(readStudyTime(null), 0, T);
  assert.equal(addStudyTime(opened, 180, T + 5_000).seconds, 7);
  // Two tabs on the same lesson: the second one adds only what is new.
  const one = addStudyTime(opened, 15, T + 15_000);
  assert.equal(addStudyTime(one, 15, T + 15_500).seconds, 17);
  assert.equal(addStudyTime(readStudyTime({}), 180, T).seconds, 30);
  assert.equal(addStudyTime(one, -40, T + 60_000).seconds, 15);
  // A clock that went backwards adds nothing and breaks nothing.
  assert.equal(addStudyTime(one, 15, T - 60_000).seconds, 15);
});

test("the time is read from the progress row and survives a break", () => {
  const kept = { goal: { met: true }, study_time: { seconds: 100, at: "2026-12-26T10:00:00Z" } };
  assert.deepEqual(readStudyTime(kept), { seconds: 100, at: Date.parse("2026-12-26T10:00:00Z") });
  assert.equal(addStudyTime(readStudyTime(kept), 15, T).seconds, 115);
  for (const odd of [
    null,
    undefined,
    "x",
    {},
    { study_time: null },
    { study_time: { seconds: "a" } },
  ])
    assert.deepEqual(readStudyTime(odd), { seconds: 0, at: null });
  assert.equal(readStudyTime({ study_time: { seconds: 9_999 } }).seconds, STUDY_SECONDS);
});

test("the timer counts down", () => {
  assert.equal(studyTimeLeft(0), "3:00");
  assert.equal(studyTimeLeft(60.4), "2:00");
  assert.equal(studyTimeLeft(173), "0:07");
  assert.equal(studyTimeLeft(400), "0:00");
});
