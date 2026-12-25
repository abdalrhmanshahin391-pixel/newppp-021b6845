import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allowanceWords,
  chipView,
  costWords,
  meter,
  money,
  perWords,
  requestsWords,
  startingPrice,
  timeWords,
} from "./usage-card.ts";

test("time reads as a person says it", () => {
  assert.equal(timeWords(0), "0 min");
  assert.equal(timeWords(59), "0 min");
  assert.equal(timeWords(28 * 60 + 40), "28 min");
  assert.equal(timeWords(3600), "1 h");
  assert.equal(timeWords(3600 + 5 * 60), "1 h 05 min");
  assert.equal(timeWords(3600 + 5 * 60, "ar"), "١ س ٥ د");
  assert.equal(allowanceWords(1800, "daily"), "30 min a day");
  assert.equal(allowanceWords(7200, "monthly"), "2 h a month");
  assert.equal(`${timeWords(1800)} of calls${perWords("daily")}`, "30 min of calls a day");
  assert.equal(perWords("lifetime"), "");
});

test("meters fill and warn at a fifth", () => {
  assert.deepEqual(meter(50, 100), { share: 0.5, level: "ok" });
  assert.deepEqual(meter(20, 100), { share: 0.2, level: "low" });
  assert.deepEqual(meter(0, 100), { share: 0, level: "out" });
  assert.deepEqual(meter(150, 100), { share: 1, level: "ok" });
  assert.equal(meter(5, 0).level, "out");
});

const base = {
  loading: false,
  admin: false,
  callSeconds: undefined,
  hasCalls: false,
  emithLeft: undefined,
  emithLevel: "ok",
  callLevel: "ok",
} as const;

test("the chip never shows a bare dash", () => {
  assert.equal(chipView({ ...base, admin: true }).text, "∞");
  assert.deepEqual(chipView({ ...base, hasCalls: true, callSeconds: 1260, callLevel: "ok" }), {
    icon: "clock",
    text: "21 min",
    level: "ok",
  });
  // Books Reader: no calls, Emith requests instead.
  assert.deepEqual(chipView({ ...base, emithLeft: 1320 }), {
    icon: "emith",
    text: "1,320",
    level: "ok",
  });
  assert.equal(chipView({ ...base, loading: true }).text, "…");
  assert.equal(chipView(base).text, "Plan");
  for (const facts of [base, { ...base, loading: true }, { ...base, emithLeft: 0 }])
    assert.notEqual(chipView(facts).text, "—");
});

test("plans start at the cheapest monthly plan", () => {
  assert.equal(money(1700), "$17");
  assert.equal(money(1650), "$16.50");
  assert.equal(
    startingPrice([
      { price_cents: 0, billing_months: 1 },
      { price_cents: 2900, billing_months: 1 },
      { price_cents: 1700, billing_months: 1 },
      { price_cents: 900, billing_months: 3 },
      { price_cents: 500, billing_months: 1, published: false },
    ]),
    "$17",
  );
  assert.equal(startingPrice([]), null);
});

test("an admin's test of 500 requests shows on the chip; without it, no limit", () => {
  const admin = { ...base, admin: true, hasCalls: true, callSeconds: null };
  assert.equal(chipView({ ...admin, emithLeft: null }).text, "∞");
  assert.deepEqual(chipView({ ...admin, emithLeft: 499.5 }), {
    icon: "emith",
    text: "499.5",
    level: "ok",
  });
  assert.deepEqual(chipView({ ...admin, emithLeft: 0, emithLevel: "out" }), {
    icon: "emith",
    text: "0",
    level: "out",
  });
});

test("what a request took and cost, as they are", () => {
  assert.equal(requestsWords(477), "0.477");
  assert.equal(requestsWords(3675), "3.675");
  assert.equal(requestsWords(12000), "12");
  assert.equal(requestsWords(0), "0");
  assert.equal(costWords(0.00047693), "$0.00048");
  assert.equal(costWords(0.0123), "$0.012");
  assert.equal(costWords(1.2), "$1.20");
  assert.equal(costWords(0), "$0");
});
