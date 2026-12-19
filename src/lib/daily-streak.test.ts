import assert from "node:assert/strict";
import test from "node:test";
import {
  celebrationFor,
  dayCount,
  localDayKey,
  longestRun,
  monthGrid,
  safeTimeZone,
  shiftDay,
  stampDayKey,
  streakNumbers,
} from "./daily-streak.ts";

test("days are the learner's own calendar days", () => {
  // 22:30 UTC on the 18th is already 01:30 on the 19th in Amman.
  const late = Date.parse("2026-12-18T22:30:00Z");
  assert.equal(localDayKey(late, "Asia/Amman"), "2026-12-19");
  assert.equal(localDayKey(late, "UTC"), "2026-12-18");
  assert.equal(stampDayKey("2026-12-18T22:30:00Z", "Asia/Amman"), "2026-12-19");
  assert.equal(stampDayKey("2026-12-18", "Asia/Amman"), "2026-12-18");
  assert.equal(stampDayKey("nope", "UTC"), null);
  assert.equal(stampDayKey(null, "UTC"), null);
});

test("an unknown time zone falls back to UTC", () => {
  assert.equal(safeTimeZone("Asia/Amman"), "Asia/Amman");
  assert.equal(safeTimeZone("Mars/Base"), "UTC");
  assert.equal(safeTimeZone(""), "UTC");
  assert.equal(safeTimeZone(42), "UTC");
});

test("shifting days crosses months and years", () => {
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("2026-03-01", -1), "2026-02-28");
});

test("the streak counts back from today, or from yesterday while today is open", () => {
  const days = new Set(["2026-12-17", "2026-12-18", "2026-12-19"]);
  assert.deepEqual(streakNumbers(days, "2026-12-19"), { current: 3, best: 3, activeToday: true });
  assert.deepEqual(streakNumbers(days, "2026-12-20"), { current: 3, best: 3, activeToday: false });
  assert.deepEqual(streakNumbers(days, "2026-12-21"), { current: 0, best: 3, activeToday: false });
  assert.deepEqual(streakNumbers(new Set(), "2026-12-21"), {
    current: 0,
    best: 0,
    activeToday: false,
  });
});

test("the best run is found anywhere", () => {
  const days = new Set(["2026-11-11", "2026-11-13", "2026-11-14", "2026-12-01"]);
  assert.equal(longestRun(days), 2);
});

test("the pop-up: first day, a day more, a new start, a new record", () => {
  assert.deepEqual(celebrationFor(new Set(), "2026-12-19"), {
    kind: "first",
    previous: 0,
    current: 1,
    record: false,
    lost: 0,
  });
  // Today's own key in the set does not change the answer.
  assert.deepEqual(celebrationFor(new Set(["2026-12-18", "2026-12-19"]), "2026-12-19"), {
    kind: "up",
    previous: 1,
    current: 2,
    record: true,
    lost: 0,
  });
  const before = new Set(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-17", "2026-12-18"]);
  assert.deepEqual(celebrationFor(before, "2026-12-19"), {
    kind: "up",
    previous: 2,
    current: 3,
    record: false,
    lost: 0,
  });
  assert.deepEqual(celebrationFor(new Set(["2026-12-10", "2026-12-11"]), "2026-12-19"), {
    kind: "restart",
    previous: 0,
    current: 1,
    record: false,
    lost: 2,
  });
});

test("the month grid: Sunday first, pills join inside a week only", () => {
  const days = new Set(["2026-11-11", "2026-11-13", "2026-11-14", "2026-11-15"]);
  const grid = monthGrid(2026, 11, days, "2026-11-20");
  // 1 November 2026 is a Sunday.
  assert.equal(grid[0][0]?.day, 1);
  assert.equal(grid.length, 5);
  const cell = (d: number) => grid.flat().find((c) => c?.day === d)!;
  assert.equal(cell(11).active, true);
  assert.equal(cell(11).joinBefore || cell(11).joinAfter, false);
  assert.equal(cell(13).joinAfter, true);
  // 14 is a Saturday: the 15th is on the next row, so the pill ends there.
  assert.equal(cell(14).joinBefore, true);
  assert.equal(cell(14).joinAfter, false);
  assert.equal(cell(15).joinBefore, false);
  assert.equal(cell(20).today, true);
  assert.equal(cell(21).future, true);
  const december = monthGrid(2026, 12, days, "2026-12-19");
  assert.equal(
    december[0].slice(0, 2).every((c) => c === null),
    true,
  ); // starts on Tuesday
  assert.equal(december.at(-1)!.length, 7);
});

test("day counts read naturally", () => {
  assert.equal(dayCount(1, true), "يوم واحد");
  assert.equal(dayCount(2, true), "يومين");
  assert.equal(dayCount(7, true), "7 أيام");
  assert.equal(dayCount(14, true), "14 يوم");
  assert.equal(dayCount(1, false), "1 day");
  assert.equal(dayCount(5, false), "5 days");
});
