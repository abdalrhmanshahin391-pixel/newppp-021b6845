import assert from "node:assert/strict";
import test from "node:test";
import {
  EMITH_MAX_PER_PURCHASE,
  askedPack,
  clampSteps,
  isPaidPlan,
  mainPack,
  maxSteps,
  mostInOnePurchase,
  packFeeParts,
  packPrice,
  packSaving,
  packsInWords,
  packsOnSale,
  topUpHref,
  withEmithFee,
  type EmithPack,
} from "./emith-packs.ts";
import {
  EMITH_BOARD_REQUESTS,
  boughtLeft,
  groqRequestLevel,
  totalLeft,
  type GroqRequestStatus,
} from "./groq-requests.ts";

const one = (requests: number, price_cents: number): EmithPack => ({
  slug: `emith_pack_${requests}`,
  name: "Emith top-up",
  requests,
  price_cents,
  currency: "USD",
  max_quantity: 1,
});
/** The owner's prices, in no order (the page sorts them). */
const PACKS = [one(1000, 500), one(250, 200), one(2000, 800), one(500, 300)];
/** The old pack: 250 for $3 a step, up to 20 steps. */
const OLD: EmithPack = { ...one(250, 300), slug: "emith_250", max_quantity: 20 };

test("the four packs, smallest first, each at its own price", () => {
  assert.deepEqual(
    packsOnSale(PACKS).map((p) => [p.requests, packPrice(p)]),
    [
      [250, "$2"],
      [500, "$3"],
      [1000, "$5"],
      [2000, "$8"],
    ],
  );
  assert.equal(packsInWords(PACKS), "250 for $2, 500 for $3, 1,000 for $5 or 2,000 for $8");
  assert.equal(packsInWords([OLD]), "250 for $3");
  assert.equal(packsInWords([]), "");
  assert.equal(packPrice({ price_cents: 250, currency: "USD" }), "$2.50");
  assert.equal(packPrice({ price_cents: 300, currency: "JOD" }), "JD 3");
  assert.equal(topUpHref(PACKS[3]), "/checkout?pack=emith_pack_500");
});

test("the service fee is in every price, once a purchase", () => {
  const sold = PACKS.map(withEmithFee);
  assert.deepEqual(
    packsOnSale(sold).map((p) => [p.requests, p.price_cents, packPrice(p), packFeeParts(p)]),
    [
      [250, 250, "$2.50", { own: "$2", fee: "$0.50" }],
      [500, 350, "$3.50", { own: "$3", fee: "$0.50" }],
      [1000, 550, "$5.50", { own: "$5", fee: "$0.50" }],
      [2000, 850, "$8.50", { own: "$8", fee: "$0.50" }],
    ],
  );
  assert.equal(
    packsInWords(sold),
    "250 for $2.50, 500 for $3.50, 1,000 for $5.50 or 2,000 for $8.50 (a $0.50 service fee included)",
  );
  // What buying 250 again and again would really cost, each time with its fee.
  assert.deepEqual(
    packsOnSale(sold).map((p) => packSaving(p, sold)),
    [0, 150, 450, 1150],
  );
  // No price, no fee; a price without a fee says nothing about one.
  assert.equal(withEmithFee({ price_cents: 0 }).price_cents, 0);
  assert.equal(withEmithFee({ price_cents: "x" }).price_cents, 0);
  assert.equal(packFeeParts(PACKS[0]), null);
});

test("the saving shown is the real one against buying 250 at a time", () => {
  // 500 = 2 x $2 - $3, 1,000 = 4 x $2 - $5, 2,000 = 8 x $2 - $8.
  assert.deepEqual(
    packsOnSale(PACKS).map((p) => packSaving(p, PACKS)),
    [0, 100, 300, 800],
  );
  assert.equal(packSaving(OLD, [OLD]), 0);
  assert.equal(packSaving({ ...one(500, 300), currency: "JOD" }, PACKS), 0);
});

test("one purchase adds 2,000 requests at most", () => {
  assert.equal(EMITH_MAX_PER_PURCHASE, 2000);
  for (const pack of PACKS) assert.equal(mostInOnePurchase(pack), 1);
  // The old pack, before the new prices are applied: 8 x 250, not its own 20.
  assert.equal(mostInOnePurchase(OLD), 8);
  assert.equal(mostInOnePurchase({ requests: 2000, max_quantity: 5 }), 1);
  assert.equal(mostInOnePurchase({ requests: 2500, max_quantity: 1 }), 0);
  assert.equal(packsOnSale([one(2500, 900)]).length, 0);
});

test("a checkout address opens on its pack; an old link on the nearest one", () => {
  const asked = (slug: string, qty?: unknown) => askedPack(PACKS, slug, qty)?.requests;
  assert.equal(asked("emith_pack_1000"), 1000);
  // Never more than one of a pack, whatever the address says.
  assert.equal(asked("emith_pack_250", 8), 250);
  assert.equal(asked("emith_250"), 250);
  assert.equal(asked("emith_250", 4), 1000);
  assert.equal(asked("emith_250", 5), 1000);
  assert.equal(asked("emith_250", 20), 2000);
  assert.equal(asked("emith"), 250);
  assert.equal(asked("emith", "x"), 250);
  // Before the new prices are applied the old pack is the one on sale.
  assert.equal(askedPack([OLD], "emith_250")?.price_cents, 300);
  assert.equal(askedPack([], "emith_250"), null);
});

test("extra call time keeps its steps, up to the pack's most", () => {
  assert.equal(maxSteps({}), 20);
  assert.equal(maxSteps({ max_quantity: 40 }), 40);
  assert.equal(maxSteps({ max_quantity: 500 }), 100);
  assert.equal(clampSteps({}, 2), 2);
  assert.equal(clampSteps({}, 0), 1);
  assert.equal(clampSteps({}, 99), 20);
  assert.equal(clampSteps({}, "4"), 4);
  assert.equal(clampSteps({}, "x"), 1);
});

test("a top-up button starts from the smallest real pack", () => {
  assert.equal(mainPack(undefined), null);
  assert.equal(mainPack([one(250, 0)]), null);
  assert.equal(mainPack(PACKS)?.requests, 250);
});

test("only a paid plan may buy one", () => {
  assert.equal(isPaidPlan(null), false);
  assert.equal(isPaidPlan({ price_cents: 0, yearly_cents: 0, once_cents: 0 }), false);
  assert.equal(isPaidPlan({ price_cents: 2300 }), true);
  assert.equal(isPaidPlan({ price_cents: 0, once_cents: 900 }), true);
});

const month = (left: number, limit: number, bought?: number): GroqRequestStatus => ({
  unlimited: false,
  used: limit - left,
  limit,
  left,
  bought,
  period: "2026-12",
  resetsAt: null,
});

test("bought requests count towards what is left, and keep the learner going", () => {
  assert.equal(boughtLeft(month(0, 500)), 0);
  assert.equal(boughtLeft(month(0, 500, 250)), 250);
  assert.equal(totalLeft(month(120, 500, 250)), 370);
  assert.equal(totalLeft({ ...month(0, 500), unlimited: true }), null);
  // The month used up but 250 bought: not out.
  assert.equal(groqRequestLevel(month(0, 500, 250)), "ok");
  assert.equal(groqRequestLevel(month(0, 500, 0)), "out");
  assert.equal(groqRequestLevel(month(0, 500)), "out");
});

test("the warning starts at a fifth of the month left", () => {
  assert.equal(groqRequestLevel(month(101, 500)), "ok");
  assert.equal(groqRequestLevel(month(100, 500)), "low");
  assert.equal(groqRequestLevel(month(60, 500, 40)), "low");
  assert.equal(groqRequestLevel(month(1, 500)), "low");
});

test("a board in a call takes five requests", () => {
  assert.equal(EMITH_BOARD_REQUESTS, 5);
});
