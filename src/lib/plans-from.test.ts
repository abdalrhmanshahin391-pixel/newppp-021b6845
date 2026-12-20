import assert from "node:assert/strict";
import test from "node:test";
import { formatPlanMoney, lowestMonthlyPrice } from "./plans-from.ts";

test("the cheapest paid monthly plan sets the price", () => {
  const plans = [
    { price_cents: 0, billing_months: 1 },
    { price_cents: 2300, billing_months: 1 },
    { price_cents: 1700, billing_months: 1, currency: "USD" },
    { price_cents: 900, billing_months: 3 }, // renews every 3 months: not "a month"
    { price_cents: 500, billing_kind: "lifetime", billing_months: 1 },
    { price_cents: 400, billing_months: 1, published: false },
  ];
  assert.equal(lowestMonthlyPrice(plans), "$17");
});

test("no paid monthly plan, or no plans yet: no price", () => {
  assert.equal(lowestMonthlyPrice([]), null);
  assert.equal(lowestMonthlyPrice(undefined), null);
  assert.equal(lowestMonthlyPrice([{ price_cents: 0, billing_months: 1 }]), null);
});

test("money reads like the pricing page", () => {
  assert.equal(formatPlanMoney(1700), "$17");
  assert.equal(formatPlanMoney(1650), "$16.50");
  assert.equal(formatPlanMoney(1200, "EUR"), "€12");
});
