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

/** Reads a Dodo subscription; null when it could not be read. */
async function readSubscription(fetchProvider: ProviderFetch, subscriptionId: string) {
  const response = await fetchProvider(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  return (await response.json()) as {
    status?: string;
    cancel_at_next_billing_date?: boolean;
  } | null;
}

/**
 * Stops renewal at the end of the paid period (Dodo: cancel_at_next_billing_date). An uncertain
 * PATCH is confirmed by reading the subscription back, which makes retries safe.
 */
export async function confirmCancellation(fetchProvider: ProviderFetch, subscriptionId: string) {
  try {
    const response = await fetchProvider(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: "PATCH",
      body: JSON.stringify({ cancel_at_next_billing_date: true }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return;
  } catch {
    /* A timeout can happen after the provider applied the change. */
  }
  const sub = await readSubscription(fetchProvider, subscriptionId);
  if (sub && (sub.status === "cancelled" || sub.cancel_at_next_billing_date === true)) return;
  throw new Error("Cancellation was not confirmed by Dodo Payments.");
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
    throw new Error("Card removal was not confirmed by Dodo Payments.");
}

export { billingHistory, invoiceFromPayment, type BillingInvoice } from "./dodo-payments.ts";

/**
 * Removes a scheduled cancellation so the plan renews again. An uncertain PATCH is confirmed by
 * reading the subscription back, like a cancellation.
 */
export async function confirmResume(fetchProvider: ProviderFetch, subscriptionId: string) {
  try {
    const response = await fetchProvider(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: "PATCH",
      body: JSON.stringify({ cancel_at_next_billing_date: false }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) return;
  } catch {
    /* A timeout can happen after the provider applied the change. */
  }
  const sub = await readSubscription(fetchProvider, subscriptionId);
  if (sub && sub.status !== "cancelled" && sub.cancel_at_next_billing_date !== true) return;
  throw new Error("Renewal was not confirmed by Dodo Payments.");
}
