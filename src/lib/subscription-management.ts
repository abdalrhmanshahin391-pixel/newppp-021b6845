export type BillingChangeResult = {
  ok: boolean;
  code?: "provider_failed" | "card_failed" | "sync_pending";
  renewalStopped: boolean;
  cardRemoved: boolean;
};

/** Provider confirmation always precedes local changes; partial outcomes stay explicit. */
export async function applyBillingChange(steps: {
  cancelRenewal?: () => Promise<void>;
  syncCancellation?: () => Promise<void>;
  removeCard?: () => Promise<void>;
  syncCardRemoval?: () => Promise<void>;
}): Promise<BillingChangeResult> {
  const result: BillingChangeResult = { ok: false, renewalStopped: false, cardRemoved: false };
  if (steps.cancelRenewal) {
    try {
      await steps.cancelRenewal();
      result.renewalStopped = true;
    } catch {
      return { ...result, code: "provider_failed" };
    }
    try {
      await steps.syncCancellation?.();
    } catch {
      return { ...result, code: "sync_pending" };
    }
  }
  if (steps.removeCard) {
    try {
      await steps.removeCard();
      result.cardRemoved = true;
    } catch {
      return { ...result, code: "card_failed" };
    }
  }
  try {
    await steps.syncCardRemoval?.();
    if (steps.syncCardRemoval) result.cardRemoved = true;
  } catch {
    return { ...result, code: "sync_pending" };
  }
  return { ...result, ok: true };
}

type ProviderFetch = (path: string, init?: RequestInit) => Promise<Response>;
/** An uncertain POST is confirmed by reading provider state, making retries safe. */
export async function confirmCancellation(fetchProvider: ProviderFetch, subscriptionId: string) {
  try {
    const response = await fetchProvider(
      `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
      {
        method: "POST",
        body: JSON.stringify({ effective_from: "next_billing_period" }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (response.ok) return;
  } catch {
    /* A timeout can happen after the provider applied the change. */
  }
  const response = await fetchProvider(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (response.ok) {
    const { data } = await response.json();
    if (data?.status === "canceled" || data?.scheduled_change?.action === "cancel") return;
  }
  throw new Error("Cancellation was not confirmed by Paddle.");
}
export async function confirmCardRemoval(
  fetchProvider: ProviderFetch,
  customerId: string,
  methodId: string,
) {
  const response = await fetchProvider(
    `/customers/${encodeURIComponent(customerId)}/payment-methods/${encodeURIComponent(methodId)}`,
    {
      method: "DELETE",
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok && response.status !== 404)
    throw new Error("Card removal was not confirmed by Paddle.");
}

/** One row of the in-app billing history, read from a Paddle transaction. */
export type BillingInvoice = {
  id: string;
  /** ISO date the charge was billed (or created, for older rows). */
  date: string | null;
  status: "paid" | "billed" | "past_due" | "refunded" | "other";
  /** Amount in minor units (cents), as Paddle reports it. */
  totalCents: number;
  currency: string;
  invoiceNumber: string | null;
  description: string;
};

const INVOICE_STATUS: Record<string, BillingInvoice["status"]> = {
  completed: "paid",
  paid: "paid",
  billed: "billed",
  past_due: "past_due",
};

/** Maps a Paddle transaction (API shape, snake_case) to a billing-history row; null when unusable. */
export function invoiceFromTransaction(tx: unknown): BillingInvoice | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped Paddle API JSON, checked field by field below
  const t = tx as Record<string, any> | null | undefined;
  if (!t || typeof t.id !== "string" || !t.id.startsWith("txn_")) return null;
  const totals = t.details?.totals ?? {};
  const total = Number(totals.grand_total ?? totals.total ?? 0);
  const refunded = Array.isArray(t.adjustments)
    ? t.adjustments.some(
        (a: { action?: string; status?: string } | null) =>
          a?.action === "refund" && a?.status === "approved",
      )
    : false;
  const firstItem = Array.isArray(t.items) ? t.items[0] : null;
  const description =
    (typeof firstItem?.price?.description === "string" && firstItem.price.description.trim()) ||
    (typeof firstItem?.price?.name === "string" && firstItem.price.name.trim()) ||
    (t.origin === "subscription_payment_method_change" ? "Card update" : "Uzywa purchase");
  return {
    id: t.id,
    date: (t.billed_at as string | null) ?? (t.created_at as string | null) ?? null,
    status: refunded ? "refunded" : (INVOICE_STATUS[String(t.status)] ?? "other"),
    totalCents: Number.isFinite(total) ? total : 0,
    currency: String(t.currency_code ?? "USD").toUpperCase(),
    invoiceNumber: typeof t.invoice_number === "string" ? t.invoice_number : null,
    description,
  };
}

/** Only transactions that charged money belong in the billing history (newest first). */
export function billingHistory(list: unknown): BillingInvoice[] {
  if (!Array.isArray(list)) return [];
  return list
    .map(invoiceFromTransaction)
    .filter((row): row is BillingInvoice => !!row && row.status !== "other" && row.totalCents > 0)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/**
 * Removes a scheduled cancellation so the plan renews again. An uncertain PATCH is confirmed by
 * reading the subscription back, like a cancellation.
 */
export async function confirmResume(fetchProvider: ProviderFetch, subscriptionId: string) {
  const path = `/subscriptions/${encodeURIComponent(subscriptionId)}`;
  try {
    const response = await fetchProvider(path, {
      method: "PATCH",
      body: JSON.stringify({ scheduled_change: null }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return;
  } catch {
    /* A timeout can happen after the provider applied the change. */
  }
  const response = await fetchProvider(path, { signal: AbortSignal.timeout(15_000) });
  if (response.ok) {
    const { data } = await response.json();
    if (data && data.status !== "canceled" && data.scheduled_change?.action !== "cancel") return;
  }
  throw new Error("Renewal was not confirmed by Paddle.");
}
