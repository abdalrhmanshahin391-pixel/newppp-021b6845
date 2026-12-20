import assert from "node:assert/strict";
import test from "node:test";
import {
  hoursFigure,
  hoursWords,
  mainCallTimePack,
  planHasCallTime,
  timeStepsTotal,
  timeTopUpHref,
  type CallTimePack,
} from "./call-time-packs.ts";

const hour: CallTimePack = {
  slug: "call_hour",
  name: "Call time top-up",
  seconds: 3600,
  price_cents: 300,
  currency: "USD",
  max_quantity: 20,
};

test("the pack on sale has time and a price", () => {
  assert.equal(mainCallTimePack(undefined), null);
  assert.equal(mainCallTimePack([{ ...hour, price_cents: 0 }]), null);
  assert.equal(mainCallTimePack([{ ...hour, seconds: 0 }, hour])?.slug, "call_hour");
});

test("steps add hours and dollars: $3 an hour", () => {
  assert.deepEqual(timeStepsTotal(hour, 1), { seconds: 3600, price_cents: 300, currency: "USD" });
  assert.deepEqual(timeStepsTotal(hour, 5), { seconds: 18000, price_cents: 1500, currency: "USD" });
});

test("hours in words and as the big figure", () => {
  assert.equal(hoursWords(3600), "1 hour");
  assert.equal(hoursWords(7200), "2 hours");
  assert.equal(hoursWords(5400), "1 hour 30 min");
  assert.equal(hoursWords(1800), "30 minutes");
  assert.equal(hoursWords(60), "1 minute");
  assert.equal(hoursFigure(10800), "3");
  assert.equal(hoursFigure(5400), "1.5");
});

test("the checkout address carries the steps past one", () => {
  assert.equal(timeTopUpHref(hour), "/checkout?time=call_hour");
  assert.equal(timeTopUpHref(hour, 4), "/checkout?time=call_hour&qty=4");
});

test("only paid plans with calls may buy call time", () => {
  assert.equal(
    planHasCallTime({ slug: "uzyra", free_talk_seconds: 1800, price_cents: 2300 }),
    true,
  );
  assert.equal(
    planHasCallTime({ slug: "uzyra", free_talk_seconds: 1800, yearly_cents: 20000 }),
    true,
  );
  assert.equal(
    planHasCallTime({ slug: "books_reader", free_talk_seconds: 0, price_cents: 1700 }),
    false,
  );
  // Books Reader stays out even if it ever got call time.
  assert.equal(
    planHasCallTime({ slug: "books_reader", free_talk_seconds: 600, price_cents: 1700 }),
    false,
  );
  assert.equal(
    planHasCallTime({ slug: "study_3m", free_talk_seconds: 0, price_cents: 2500 }),
    false,
  );
  assert.equal(planHasCallTime({ slug: "starter", free_talk_seconds: 600, price_cents: 0 }), false);
  assert.equal(planHasCallTime(null), false);
});
