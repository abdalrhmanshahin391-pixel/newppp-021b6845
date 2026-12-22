import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  CHECKOUT_LOOK,
  billingHistory,
  dodoCheckoutUrl,
  money,
  oneTimePrice,
  payEnvFromSetting,
  priceMatches,
  productIdFor,
  recurringPrice,
  statusFromDodo,
  verifyStandardWebhook,
} from "./dodo-payments.ts";

test("the payment mode is test unless the server says live_mode", () => {
  assert.equal(payEnvFromSetting(undefined), "sandbox");
  assert.equal(payEnvFromSetting("test_mode"), "sandbox");
  assert.equal(payEnvFromSetting(" LIVE_MODE "), "live");
  assert.equal(payEnvFromSetting("live"), "sandbox");
});

test("each payment mode reads its own product id", () => {
  const row = { dodo_product_test: " pdt_test ", dodo_product_live: "pdt_live" };
  assert.equal(productIdFor(row, "sandbox"), "pdt_test");
  assert.equal(productIdFor(row, "live"), "pdt_live");
  assert.equal(productIdFor({ dodo_product_test: " " }, "sandbox"), null);
  assert.equal(productIdFor(null, "live"), null);
});

test("a plan's price renews on its own period; a year is a year", () => {
  const monthly = recurringPrice({ price_cents: 2300, currency: "usd", billing_months: 1 });
  assert.equal(monthly.price, 2300);
  assert.equal(monthly.currency, "USD");
  assert.deepEqual(
    [monthly.payment_frequency_count, monthly.payment_frequency_interval],
    [1, "Month"],
  );
  const seven = recurringPrice({ price_cents: 4900, billing_months: 7 });
  assert.deepEqual([seven.payment_frequency_count, seven.payment_frequency_interval], [7, "Month"]);
  const year = recurringPrice({ price_cents: 7900, billing_months: 12 });
  assert.deepEqual([year.payment_frequency_count, year.payment_frequency_interval], [1, "Year"]);
  // Never a subscription that ends after one period.
  assert.deepEqual(
    [year.subscription_period_count, year.subscription_period_interval],
    [20, "Year"],
  );
});

test("a product read back matches only with the same price, currency and period", () => {
  const wanted = recurringPrice({ price_cents: 2300, billing_months: 1 });
  const product = { price: { ...wanted } };
  assert.equal(priceMatches(product, wanted), true);
  assert.equal(priceMatches({ price: { ...wanted, price: 2500 } }, wanted), false);
  assert.equal(priceMatches({ price: { ...wanted, payment_frequency_count: 3 } }, wanted), false);
  const once = oneTimePrice({ price_cents: 300 });
  assert.equal(priceMatches({ price: { ...once } }, once), true);
  assert.equal(priceMatches({ price: { ...wanted } }, once), false);
  assert.equal(priceMatches(null, once), false);
});

test("Dodo's subscription states map to the site's", () => {
  assert.equal(statusFromDodo("active"), "active");
  assert.equal(statusFromDodo("on_hold"), "past_due");
  assert.equal(statusFromDodo("past_due"), "past_due");
  assert.equal(statusFromDodo("cancelled"), "canceled");
  assert.equal(statusFromDodo("expired"), "canceled");
  assert.equal(statusFromDodo("failed"), "canceled");
  assert.equal(statusFromDodo("paused"), "paused");
  assert.equal(statusFromDodo("pending"), null);
});

test("billing history keeps paid and refunded payments, newest first", () => {
  const rows = billingHistory([
    {
      payment_id: "pay_1",
      status: "succeeded",
      total_amount: 2300,
      currency: "usd",
      created_at: "2026-12-01T00:00:00Z",
      subscription_id: "sub_1",
    },
    {
      payment_id: "pay_2",
      status: "failed",
      total_amount: 2300,
      created_at: "2026-12-02T00:00:00Z",
    },
    {
      payment_id: "pay_3",
      status: "succeeded",
      refund_status: "full",
      total_amount: 300,
      created_at: "2026-12-03T00:00:00Z",
    },
    {
      payment_id: "pay_4",
      status: "succeeded",
      total_amount: 0,
      created_at: "2026-12-04T00:00:00Z",
    },
    { nope: true },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.id, r.status, r.description]),
    [
      ["pay_3", "refunded", "Uzywa purchase"],
      ["pay_1", "paid", "Uzywa subscription"],
    ],
  );
  assert.equal(rows[1].currency, "USD");
  assert.equal(money(2300), "$23.00");
});

const KEY_BYTES = Buffer.from("not-a-real-key-only-for-this-test-1234");
const SECRET = `whsec_${KEY_BYTES.toString("base64")}`;
function sign(id: string, ts: string, body: string) {
  return createHmac("sha256", KEY_BYTES).update(`${id}.${ts}.${body}`).digest("base64");
}

test("a webhook signed with the endpoint key passes; anything else fails", async () => {
  const body = JSON.stringify({ type: "payment.succeeded", data: { payment_id: "pay_1" } });
  const now = 1_800_000_000;
  const ts = String(now);
  const good = sign("msg_1", ts, body);
  const headers = { id: "msg_1", timestamp: ts, signature: `v1,${good}` };
  assert.equal(await verifyStandardWebhook(headers, body, SECRET, now), true);
  // Several signatures: any one that matches is enough.
  assert.equal(
    await verifyStandardWebhook({ ...headers, signature: `v1,AAAA v1,${good}` }, body, SECRET, now),
    true,
  );
  // A changed body, id or key, a wrong version, an old or future timestamp: refused.
  assert.equal(await verifyStandardWebhook(headers, body + " ", SECRET, now), false);
  assert.equal(await verifyStandardWebhook({ ...headers, id: "msg_2" }, body, SECRET, now), false);
  assert.equal(
    await verifyStandardWebhook(
      headers,
      body,
      `whsec_${Buffer.from("other").toString("base64")}`,
      now,
    ),
    false,
  );
  assert.equal(
    await verifyStandardWebhook({ ...headers, signature: `v2,${good}` }, body, SECRET, now),
    false,
  );
  assert.equal(await verifyStandardWebhook(headers, body, SECRET, now + 301), false);
  assert.equal(await verifyStandardWebhook(headers, body, SECRET, now - 301), false);
  assert.equal(
    await verifyStandardWebhook({ ...headers, signature: null }, body, SECRET, now),
    false,
  );
  assert.equal(await verifyStandardWebhook(headers, body, "", now), false);
});

test("only Dodo's own checkout addresses are loaded or opened", () => {
  assert.equal(
    dodoCheckoutUrl("https://test.checkout.dodopayments.com/session/cks_1"),
    "https://test.checkout.dodopayments.com/session/cks_1",
  );
  assert.equal(
    dodoCheckoutUrl("https://checkout.dodopayments.com/session/cks_2"),
    "https://checkout.dodopayments.com/session/cks_2",
  );
  for (const bad of [
    "http://checkout.dodopayments.com/session/x",
    "https://checkout.dodopayments.com.evil.example/session/x",
    "https://evil.example/https://checkout.dodopayments.com",
    "javascript:alert(1)",
    "",
    null,
    42,
  ])
    assert.equal(dodoCheckoutUrl(bad), null, String(bad));
});

test("the checkout look sends only plain colours and a px radius", () => {
  assert.equal(CHECKOUT_LOOK.theme, "light");
  assert.match(CHECKOUT_LOOK.theme_config.radius, /^\d+px$/);
  for (const [key, value] of Object.entries(CHECKOUT_LOOK.theme_config.light))
    assert.match(value, /^#[0-9a-f]{6}$/, key);
});
