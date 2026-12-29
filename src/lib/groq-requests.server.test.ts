import assert from "node:assert/strict";
import test from "node:test";
import {
  GROQ_REQUESTS_UNAVAILABLE_TEXT,
  GROQ_REQUESTS_USED_TEXT,
  finishedTestStatus,
  groqSlowDownText,
  takeGroqRequestFor,
} from "./groq-requests.server.ts";
import { FREE_REQUESTS_USED_TEXT } from "./groq-requests.ts";

const client = (errors: unknown[], admin = false) => {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    rpc: async () => ({ error: errors[calls++] ?? null }),
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: admin ? {} : null }) }) }),
      }),
    }),
  };
};

test("a request within the limits goes ahead", async () => {
  assert.deepEqual(await takeGroqRequestFor({ supabase: client([null]) }), { ok: true });
});

test("too many in a short time: wait, with the seconds from the database, and no retry", async () => {
  const supabase = client([{ message: "groq_requests_slow_down", details: "42" }]);
  const out = await takeGroqRequestFor({ supabase, userId: "u" });
  assert.equal(out.ok, false);
  assert.equal(!out.ok && out.reason, "slow");
  assert.match(!out.ok ? out.message : "", /42 ثانية/);
  assert.equal(supabase.calls, 1, "not asked twice");
});

test("the wait reads in seconds under a minute, in minutes above", () => {
  assert.match(groqSlowDownText(5), /5 ثانية/);
  assert.match(groqSlowDownText(60), /استنى دقيقة/);
  assert.match(groqSlowDownText(1500), /25 دقيقة/);
  assert.match(groqSlowDownText(Number.NaN), /استنى دقيقة/);
});

test("the month used up, and a counter that cannot be reached", async () => {
  const used = await takeGroqRequestFor({ supabase: client([{ message: "groq_requests_used" }]) });
  assert.deepEqual(used, { ok: false, reason: "used", message: GROQ_REQUESTS_USED_TEXT });
  // Requests given once (the free plan) say so: they do not come back on the 1st.
  const free = await takeGroqRequestFor({
    supabase: client([{ message: "groq_requests_used", details: "lifetime" }]),
  });
  assert.deepEqual(free, { ok: false, reason: "used", message: FREE_REQUESTS_USED_TEXT });
  const down = await takeGroqRequestFor({
    supabase: client([{ message: "x" }, { message: "x" }]),
    userId: "u",
  });
  assert.deepEqual(down, {
    ok: false,
    reason: "unavailable",
    message: GROQ_REQUESTS_UNAVAILABLE_TEXT,
  });
  // An admin is never held back, even then.
  const admin = await takeGroqRequestFor({
    supabase: client([{ message: "x" }, { message: "x" }], true),
    userId: "u",
  });
  assert.deepEqual(admin, { ok: true });
});

// An admin's test of 500: the panel's numbers come from its finished answers only.
type Row = Record<string, unknown>;
const callRow = (n: number, status: string, milli: number | null, usd: number | null): Row => ({
  id: `call-${n}`,
  tool: status === "held" ? "whiteboard" : "coach",
  status,
  charged_milli: milli,
  cost_usd: usd,
  settled_at: status === "held" ? null : new Date(Date.UTC(2026, 11, 27, 1, 0, n)).toISOString(),
});
/** emith_calls as the site's client reads it: filters noted, pages of at most `max` rows. */
const callsTable = (rows: Row[], max = 1000, error: unknown = null) => {
  const seen = { reads: 0, filters: [] as string[] };
  const query = {
    select: () => query,
    eq: (column: string, value: string) => (seen.filters.push(`${column}=${value}`), query),
    order: () => query,
    range: async (from: number, to: number) => {
      seen.reads += 1;
      const data = rows.slice(from, Math.min(to + 1, from + max));
      return error ? { data: null, error } : { data, error: null, count: rows.length };
    },
  };
  return { seen, from: () => query };
};
/** What the database says while one more answer is being written: 1 request set aside. */
const midAnswer = {
  unlimited: false,
  plan: "admin",
  used: 3.8,
  usedMilli: 3724,
  limit: 500,
  left: 496.2,
  leftMilli: 496276,
  bought: 0,
  period: "test-12",
  resetsAt: null,
  test: { answers: 4, costUsd: 0.002722, last: null },
};
const four = [
  callRow(1, "settled", 794, 0.00079345),
  callRow(2, "settled", 810, 0.00080982),
  callRow(3, "settled", 727, 0.00072636),
  callRow(4, "settled", 393, 0.00039218),
];

test("a test read while an answer is being written counts the finished answers only", async () => {
  const table = callsTable([...four, callRow(5, "held", null, null)]);
  const out = await finishedTestStatus(table, "admin-1", midAnswer);
  assert.deepEqual([out.usedMilli, out.used, out.leftMilli, out.left], [2724, 2.8, 497276, 497.2]);
  assert.deepEqual([out.test?.answers, out.test?.costUsd], [4, 0.00272181]);
  assert.deepEqual([out.test?.last?.tool, out.test?.last?.takenMilli], ["coach", 393]);
  assert.deepEqual(table.seen.filters, ["user_id=admin-1", "period=test-12"], "this run only");
  // The answer arrives: everything moves together.
  const done = [...four, callRow(5, "settled", 445, 0.00044446)];
  const after = await finishedTestStatus(callsTable(done), "admin-1", midAnswer);
  assert.deepEqual([after.usedMilli, after.left, after.test?.answers], [3169, 496.8, 5]);
});

test("a failed answer takes nothing, still cost, and is the last request", async () => {
  const table = callsTable([...four, callRow(5, "refunded", 0, 0.0002)]);
  const out = await finishedTestStatus(table, "admin-1", midAnswer);
  assert.deepEqual([out.usedMilli, out.test?.answers, out.test?.costUsd], [2724, 4, 0.00292181]);
  assert.deepEqual([out.test?.last?.delivered, out.test?.last?.takenMilli], [false, 0]);
});

test("a fresh test is a full 500, a used-up one is 0, a long one is read to its end", async () => {
  const fresh = await finishedTestStatus(callsTable([]), "admin-1", midAnswer);
  assert.deepEqual([fresh.usedMilli, fresh.left, fresh.test?.last], [0, 500, null]);
  const spent = await finishedTestStatus(
    callsTable([callRow(1, "settled", 500000, 0.6)]),
    "admin-1",
    midAnswer,
  );
  assert.deepEqual([spent.used, spent.left], [500, 0]);
  const many = Array.from({ length: 1201 }, (_, n) => callRow(n, "settled", 300, 0.0003));
  const table = callsTable(many, 500);
  const long = await finishedTestStatus(table, "admin-1", midAnswer);
  assert.deepEqual([long.usedMilli, long.test?.answers, table.seen.reads], [360300, 1201, 3]);
  assert.equal(long.test?.costUsd, 0.3603);
});

test("a learner's status is untouched, and unreadable answers leave the test as it was", async () => {
  const table = callsTable(four);
  const learner = { ...midAnswer, plan: "uzywa", period: "2026-12", test: undefined };
  assert.equal(await finishedTestStatus(table, "u", learner), learner);
  assert.equal(table.seen.reads, 0, "nothing is read for a learner");
  const logged = console.error;
  console.error = () => {};
  try {
    const down = callsTable([], 1000, { message: "down" });
    assert.equal(await finishedTestStatus(down, "admin-1", midAnswer), midAnswer);
  } finally {
    console.error = logged;
  }
});
