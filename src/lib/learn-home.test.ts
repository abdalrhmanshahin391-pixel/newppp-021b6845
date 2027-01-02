import assert from "node:assert/strict";
import test from "node:test";
import {
  bringForward,
  dayPart,
  firstName,
  lessonsDone,
  nextExam,
  nextLesson,
  pathLevels,
  tasksWaiting,
  type LessonLite,
} from "./learn-home.ts";

const lesson = (id: string, state: LessonLite["state"], in_progress = false): LessonLite => ({
  id,
  title: `Lesson ${id}`,
  title_ar: `درس ${id}`,
  state,
  in_progress,
});

test("lessonsDone counts only finished lessons", () => {
  assert.deepEqual(
    lessonsDone([lesson("1", "done"), lesson("2", "current"), lesson("3", "locked")]),
    { done: 1, total: 3 },
  );
  assert.deepEqual(lessonsDone(null), { done: 0, total: 0 });
});

test("nextLesson goes on with the one already begun, else the first open one", () => {
  const first = lesson("2", "current");
  const begun = lesson("3", "current", true);
  assert.equal(nextLesson([lesson("1", "done"), first, begun])?.id, "3");
  assert.equal(nextLesson([lesson("1", "done", true), first])?.id, "2");
  assert.equal(nextLesson([lesson("1", "done")]), null);
  assert.equal(nextLesson(null), null);
});

test("dayPart follows the learner's clock", () => {
  assert.deepEqual([4, 5, 11, 12, 17, 18, 22, 23, 0].map(dayPart), [
    "night",
    "morning",
    "morning",
    "afternoon",
    "afternoon",
    "evening",
    "evening",
    "night",
    "night",
  ]);
});

test("firstName never greets with an email address", () => {
  assert.equal(firstName("Sara Ahmad", "sara1"), "Sara");
  assert.equal(firstName("  ", "sara1"), "sara1");
  assert.equal(firstName(null, "sara@example.com"), "");
  assert.equal(firstName("عبد الرحمن شاهين", null), "عبد الرحمن");
});

test("tasksWaiting counts today's and older open tasks, not sub-tasks or later ones", () => {
  const today = "2027-01-02";
  const saved = [
    { title: "a", due: "2027-01-02" },
    { title: "b", due: "2026-12-30" },
    { title: "c", due: "2027-01-03" },
    { title: "d", due: "2027-01-02", done: true },
    { title: "e", due: "2027-01-02", parentId: "a" },
    { title: "f" },
    { title: "g", list: "today" },
    null,
  ];
  assert.equal(tasksWaiting(saved, today), 3);
  assert.equal(tasksWaiting("broken", today), 0);
});

test("nextExam takes the nearest from today on, in calendar days", () => {
  const now = new Date(2027, 0, 2, 23, 30);
  const at = (day: number, hour = 9) => new Date(2027, 0, day, hour).toISOString();
  assert.deepEqual(
    nextExam(
      [
        { title: "Past", starts_at: at(1) },
        { title: "Anatomy ", starts_at: at(6) },
        { title: "Pathology", starts_at: at(9) },
      ],
      now,
    ),
    { title: "Anatomy", days: 4 },
  );
  assert.deepEqual(nextExam([{ title: "Now", starts_at: at(2, 0) }], now), {
    title: "Now",
    days: 0,
  });
  assert.equal(nextExam([{ title: "x", starts_at: "no" }], now), null);
  assert.equal(nextExam(null, now), null);
});

test("pathLevels names each level once, in the path's order", () => {
  const at = (level?: string) => ({
    id: "x",
    title: "",
    title_ar: "",
    state: "locked" as const,
    in_progress: false,
    level,
  });
  assert.deepEqual(pathLevels([at("A1"), at("A1"), at(), at("A2"), at("B1")]), ["A1", "A2", "B1"]);
  assert.deepEqual(pathLevels(null), []);
});

test("bringForward puts the chosen sheet in front and sends the ones before it to the back", () => {
  assert.deepEqual(bringForward(["talk", "lesson", "today"], "lesson"), [
    "lesson",
    "today",
    "talk",
  ]);
  assert.deepEqual(bringForward(["talk", "lesson", "today"], "today"), ["today", "talk", "lesson"]);
  assert.deepEqual(bringForward(["talk", "lesson"], "talk"), ["talk", "lesson"]);
  assert.deepEqual(bringForward(["talk"], "gone"), ["talk"]);
});
