import { test } from "node:test";
import assert from "node:assert/strict";
import {
  billingCycle,
  isTermPlanWithoutVoice,
  periodName,
  periodSuffix,
  periodWords,
  planBillingMonths,
} from "./plan-billing.ts";

test("a plan renews every month only when it says 1; anything else is the older 3 months", () => {
  assert.equal(planBillingMonths({ billing_months: 1 }), 1);
  assert.equal(planBillingMonths({ billing_months: 3 }), 3);
  assert.equal(planBillingMonths({}), 3);
  assert.equal(planBillingMonths(null), 3);
  assert.equal(periodSuffix({ billing_months: 1 }), "/month");
  assert.equal(periodSuffix({}), "/3 months");
  assert.deepEqual(periodWords({ billing_months: 1 }), {
    charge: "per month",
    renews: "every month",
  });
});

test("the plans without voice renew every 3, 7 or 12 months and read that way", () => {
  assert.equal(planBillingMonths({ billing_months: 7 }), 7);
  assert.equal(planBillingMonths({ billing_months: 12 }), 12);
  assert.equal(planBillingMonths({ billing_months: 13 }), 3);
  assert.equal(planBillingMonths({ billing_months: 0 }), 3);
  assert.equal(periodSuffix({ billing_months: 3 }), "/3 months");
  assert.equal(periodSuffix({ billing_months: 7 }), "/7 months");
  assert.equal(periodSuffix({ billing_months: 12 }), "/year");
  assert.deepEqual(periodWords({ billing_months: 7 }), {
    charge: "for 7 months",
    renews: "every 7 months",
  });
  assert.deepEqual(periodWords({ billing_months: 12 }), {
    charge: "for a year",
    renews: "every year",
  });
  assert.equal(periodName({ billing_months: 1 }), "monthly");
  assert.equal(periodName({ billing_months: 7 }), "7-month");
  assert.equal(periodName({ billing_months: 12 }), "yearly");
  assert.deepEqual(billingCycle({ billing_months: 7 }), { interval: "month", frequency: 7 });
  assert.deepEqual(billingCycle({ billing_months: 12 }), { interval: "year", frequency: 1 });
});

test("only paid plans with no call time and a long period are the plans without voice", () => {
  const plan = { free_talk_seconds: 0, price_cents: 2500, billing_months: 3 };
  assert.equal(isTermPlanWithoutVoice(plan), true);
  assert.equal(isTermPlanWithoutVoice({ ...plan, billing_months: 1 }), false); // Books Reader
  assert.equal(isTermPlanWithoutVoice({ ...plan, free_talk_seconds: 1800 }), false);
  assert.equal(isTermPlanWithoutVoice({ ...plan, price_cents: 0 }), false);
});
