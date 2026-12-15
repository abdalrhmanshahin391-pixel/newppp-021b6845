import assert from "node:assert/strict";
import test from "node:test";
import {
  applyBillingChange,
  confirmCancellation,
  confirmCardRemoval,
  billingHistory,
  confirmResume,
  invoiceFromTransaction,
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
  const methods: string[] = [];
  await confirmCancellation(async (_path, init) => {
    methods.push(init?.method ?? "GET");
    return methods.length === 1
      ? new Response("already scheduled", { status: 400 })
      : Response.json({ data: { scheduled_change: { action: "cancel" } } });
  }, "sub_own");
  assert.deepEqual(methods, ["POST", "GET"]);
});
test("a timed-out request that actually succeeded is confirmed, and unconfirmed changes fail", async () => {
  let calls = 0;
  await confirmCancellation(async () => {
    if (++calls === 1) throw new Error("timeout");
    return Response.json({ data: { status: "canceled" } });
  }, "sub_own");
  await assert.rejects(
    confirmCancellation(async () => new Response("failure", { status: 500 }), "sub_own"),
  );
  await confirmCardRemoval(async () => new Response(null, { status: 404 }), "ctm_own", "pmt_own");
  await assert.rejects(
    confirmCardRemoval(async () => new Response(null, { status: 503 }), "ctm_own", "pmt_own"),
  );
});

test("stored provider identifiers cannot change the payment API path", async () => {
  let path = "";
  await confirmCardRemoval(
    async (value) => {
      path = value;
      return new Response(null, { status: 204 });
    },
    "ctm_own",
    "../../ctm_foreign/payment-methods/pmt_foreign",
  );
  assert.equal(
    path,
    "/customers/ctm_own/payment-methods/..%2F..%2Fctm_foreign%2Fpayment-methods%2Fpmt_foreign",
  );
});

test("billing history keeps charged transactions only, newest first", () => {
  const rows = billingHistory([
    {
      id: "txn_old",
      status: "completed",
      billed_at: "2026-10-01T10:00:00Z",
      currency_code: "usd",
      invoice_number: "325-10001",
      details: { totals: { grand_total: "2300" } },
      items: [{ price: { description: "Uzywa monthly" } }],
    },
    {
      id: "txn_new",
      status: "completed",
      billed_at: "2026-11-01T10:00:00Z",
      currency_code: "USD",
      details: { totals: { grand_total: "2300" } },
      items: [],
    },
    { id: "txn_draft", status: "draft", details: { totals: { grand_total: "2300" } } },
    { id: "txn_zero", status: "completed", details: { totals: { grand_total: "0" } } },
    { id: "not_a_txn", status: "completed", details: { totals: { grand_total: "100" } } },
  ]);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["txn_new", "txn_old"],
  );
  assert.equal(rows[1].currency, "USD");
  assert.equal(rows[1].totalCents, 2300);
  assert.equal(rows[1].description, "Uzywa monthly");
  assert.equal(rows[0].description, "Uzywa purchase");
  assert.deepEqual(billingHistory(null), []);
});

test("an approved refund marks the invoice refunded", () => {
  const row = invoiceFromTransaction({
    id: "txn_r",
    status: "completed",
    details: { totals: { grand_total: "300" } },
    adjustments: [{ action: "refund", status: "approved" }],
  });
  assert.equal(row?.status, "refunded");
});

test("resuming renewal is confirmed by Paddle, even after an uncertain PATCH", async () => {
  const calls: string[] = [];
  await confirmResume(async (path, init) => {
    calls.push(`${init?.method ?? "GET"} ${path}`);
    if (init?.method === "PATCH") {
      assert.equal(init.body, JSON.stringify({ scheduled_change: null }));
      throw new Error("timeout");
    }
    return Response.json({ data: { status: "active", scheduled_change: null } });
  }, "sub_1");
  assert.deepEqual(calls, ["PATCH /subscriptions/sub_1", "GET /subscriptions/sub_1"]);
  await assert.rejects(
    confirmResume(
      async (_path, init) =>
        init?.method === "PATCH"
          ? new Response("no", { status: 500 })
          : Response.json({ data: { status: "active", scheduled_change: { action: "cancel" } } }),
      "sub_1",
    ),
    /not confirmed/,
  );
});
