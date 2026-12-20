import assert from "node:assert/strict";
import test from "node:test";
import {
  applyBillingChange,
  confirmCancellation,
  confirmCardRemoval,
  billingHistory,
  confirmResume,
  invoiceFromPayment,
} from "./subscription-management.ts";

test("a provider failure never cancels locally or removes a card", async () => {
  let mutations = 0;
  const result = await applyBillingChange({
    cancelRenewal: async () => {
      throw new Error("network");
    },
    syncCancellation: async () => {
      mutations++;
    },
    removeCard: async () => {
      mutations++;
    },
    syncCardRemoval: async () => {
      mutations++;
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.renewalStopped, false);
  assert.equal(mutations, 0);
});
test("confirmed cancellation is reported even if later card removal fails", async () => {
  let removedLocally = false;
  const result = await applyBillingChange({
    cancelRenewal: async () => {},
    syncCancellation: async () => {},
    removeCard: async () => {
      throw new Error("declined");
    },
    syncCardRemoval: async () => {
      removedLocally = true;
    },
  });
  assert.equal(result.code, "card_failed");
  assert.equal(result.renewalStopped, true);
  assert.equal(result.cardRemoved, false);
  assert.equal(removedLocally, false);
});
test("local failure stays partial after a confirmed remote change", async () => {
  const result = await applyBillingChange({
    removeCard: async () => {},
    syncCardRemoval: async () => {
      throw new Error("database");
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "sync_pending");
  assert.equal(result.cardRemoved, true);
});
test("a retry confirms an already scheduled cancellation instead of reporting false failure", async () => {
  const calls: string[] = [];
  await confirmCancellation(async (path, init) => {
    calls.push(`${init?.method ?? "GET"} ${path}`);
    if (init?.method === "PATCH") {
      assert.equal(init.body, JSON.stringify({ cancel_at_next_billing_date: true }));
      return new Response("already scheduled", { status: 409 });
    }
    return Response.json({ status: "active", cancel_at_next_billing_date: true });
  }, "sub_own");
  assert.deepEqual(calls, ["PATCH /subscriptions/sub_own", "GET /subscriptions/sub_own"]);
});
test("a timed-out request that actually succeeded is confirmed, and unconfirmed changes fail", async () => {
  let calls = 0;
  await confirmCancellation(async () => {
    if (++calls === 1) throw new Error("timeout");
    return Response.json({ status: "cancelled" });
  }, "sub_own");
  await assert.rejects(
    confirmCancellation(async () => new Response("failure", { status: 500 }), "sub_own"),
  );
  await assert.rejects(
    confirmCancellation(
      async (_p, init) =>
        init?.method === "PATCH"
          ? new Response("failure", { status: 500 })
          : Response.json({ status: "active", cancel_at_next_billing_date: false }),
      "sub_own",
    ),
    /not confirmed/,
  );
  await confirmCardRemoval(async () => new Response(null, { status: 404 }), "cus_own", "pm_own");
  await assert.rejects(
    confirmCardRemoval(async () => new Response(null, { status: 503 }), "cus_own", "pm_own"),
  );
});

test("stored provider identifiers cannot change the payment API path", async () => {
  let path = "";
  await confirmCardRemoval(
    async (value) => {
      path = value;
      return new Response(null, { status: 204 });
    },
    "cus_own",
    "../../cus_foreign/payment-methods/pm_foreign",
  );
  assert.equal(
    path,
    "/customers/cus_own/payment-methods/..%2F..%2Fcus_foreign%2Fpayment-methods%2Fpm_foreign",
  );
});

test("billing history keeps charged payments only, newest first", () => {
  const rows = billingHistory([
    {
      payment_id: "pay_old",
      status: "succeeded",
      created_at: "2026-10-01T10:00:00Z",
      currency: "usd",
      invoice_id: "inv_10001",
      total_amount: 2300,
      subscription_id: "sub_1",
    },
    {
      payment_id: "pay_new",
      status: "succeeded",
      created_at: "2026-11-01T10:00:00Z",
      currency: "USD",
      total_amount: 300,
    },
    { payment_id: "pay_failed", status: "failed", total_amount: 2300 },
    { payment_id: "pay_zero", status: "succeeded", total_amount: 0 },
    { id: "not_a_payment", status: "succeeded", total_amount: 100 },
  ]);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["pay_new", "pay_old"],
  );
  assert.equal(rows[1].currency, "USD");
  assert.equal(rows[1].totalCents, 2300);
  assert.equal(rows[1].description, "Uzywa subscription");
  assert.equal(rows[1].invoiceNumber, "inv_10001");
  assert.equal(rows[0].description, "Uzywa purchase");
  assert.deepEqual(billingHistory(null), []);
});

test("a refunded payment shows as refunded", () => {
  const row = invoiceFromPayment({
    payment_id: "pay_r",
    status: "succeeded",
    total_amount: 300,
    refund_status: "full",
  });
  assert.equal(row?.status, "refunded");
});

test("resuming renewal is confirmed by Dodo, even after an uncertain PATCH", async () => {
  const calls: string[] = [];
  await confirmResume(async (path, init) => {
    calls.push(`${init?.method ?? "GET"} ${path}`);
    if (init?.method === "PATCH") {
      assert.equal(init.body, JSON.stringify({ cancel_at_next_billing_date: false }));
      throw new Error("timeout");
    }
    return Response.json({ status: "active", cancel_at_next_billing_date: false });
  }, "sub_1");
  assert.deepEqual(calls, ["PATCH /subscriptions/sub_1", "GET /subscriptions/sub_1"]);
  await assert.rejects(
    confirmResume(
      async (_path, init) =>
        init?.method === "PATCH"
          ? new Response("no", { status: 500 })
          : Response.json({ status: "active", cancel_at_next_billing_date: true }),
      "sub_1",
    ),
    /not confirmed/,
  );
});
