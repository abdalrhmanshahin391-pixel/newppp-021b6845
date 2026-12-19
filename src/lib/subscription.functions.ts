// The learner's own billing in Settings, with Dodo Payments: their subscription, saved cards,
// cancelling and resuming renewal, Dodo's customer portal, billing history and invoices, and
// replacing the card. Every provider id comes from the signed-in owner's own records (rows written
// by the verified webhook), and a customer is checked against Dodo before anything is read or
// changed for it. Rows from before Dodo (provider 'paddle') are ignored.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyBillingChange,
  billingHistory,
  confirmCancellation,
  confirmCardRemoval,
  confirmResume,
  type BillingInvoice,
} from "./subscription-management";
import type { PayEnv } from "./dodo-payments";
import { siteUrl } from "./site";

type BillingClient = SupabaseClient;

/**
 * A subscription row. For Dodo rows paddle_subscription_id holds Dodo's subscription id (sub_...)
 * and paddle_customer_id its customer id (cus_...); the column names are historical.
 */
export type SubscriptionRow = {
  id: string;
  user_id: string;
  provider?: string;
  paddle_subscription_id: string;
  paddle_customer_id: string | null;
  product_id: string | null;
  price_id: string | null;
  plan_slug: string | null;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  environment: string;
  created_at: string;
  updated_at: string;
};

export type SavedPaymentMethod = {
  id: string;
  user_id: string;
  provider?: string;
  paddle_customer_id: string | null;
  paddle_payment_method_id: string | null;
  card_brand: string;
  card_last4: string;
  card_exp_month: number | null;
  card_exp_year: number | null;
  cardholder_name: string | null;
  environment: string;
  created_at: string;
};

type DodoSavedMethod = {
  payment_method_id?: string;
  card?: {
    card_network?: string | null;
    last4_digits?: string | null;
    expiry_month?: string | null;
    expiry_year?: string | null;
    card_holder_name?: string | null;
  } | null;
};

const envOf = (value: string | null | undefined): PayEnv => (value === "live" ? "live" : "sandbox");

async function dodoFetchFor(env: PayEnv) {
  const { dodoFetch } = await import("@/lib/dodo.server");
  return (path: string, init?: RequestInit) => dodoFetch(env, path, init);
}

/** The owner's newest Dodo subscription row, or null. */
async function latestSubscription(client: BillingClient, userId: string) {
  const result = await client
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "dodo")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return result as { data: SubscriptionRow | null; error: unknown };
}

/** Retrieves the authenticated student's latest subscription. */
export const getMySubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await latestSubscription(context.supabase, context.userId);
    if (error) {
      console.warn("getMySubscription query error:", error);
      throw new Error("Could not load your subscription.");
    }
    return data as SubscriptionRow | null;
  });

/** Retrieves saved payment methods for the authenticated student. */
export const getMySavedPaymentMethods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId;
    const client = context.supabase;

    // 1. Cards recorded from verified payments.
    const { data: localCards, error: localErr } = await client
      .from("customer_payment_methods")
      .select("*")
      .eq("user_id", userId)
      .eq("provider", "dodo")
      .order("created_at", { ascending: false });

    if (localErr) throw new Error("Could not load your saved payment methods.");
    if (localCards && localCards.length > 0) {
      return localCards as SavedPaymentMethod[];
    }

    // 2. None yet: ask Dodo for the cards of the owner's own customer.
    const { data: sub, error: subError } = await latestSubscription(client, userId);
    if (subError) throw new Error("Could not check your saved payment methods.");
    if (sub?.paddle_customer_id) {
      const env = envOf(sub.environment);
      try {
        const fetchProvider = await dodoFetchFor(env);
        const res = await fetchProvider(
          `/customers/${encodeURIComponent(sub.paddle_customer_id)}/payment-methods`,
          { signal: AbortSignal.timeout(15_000) },
        );
        if (!res.ok) throw new Error("Could not load saved payment methods from Dodo.");
        const body = await res.json();
        const list = (body?.items ?? []) as DodoSavedMethod[];
        const savedList: SavedPaymentMethod[] = [];
        for (const item of list) {
          const card = item?.card;
          if (!card || !item.payment_method_id) continue;
          const month = Number(card.expiry_month);
          const year = Number(card.expiry_year);
          const { data: inserted, error: insertError } = await client
            .from("customer_payment_methods")
            .insert({
              user_id: userId,
              provider: "dodo",
              paddle_customer_id: sub.paddle_customer_id,
              paddle_payment_method_id: item.payment_method_id,
              card_brand: String(card.card_network || "card").toLowerCase(),
              card_last4: card.last4_digits || "••••",
              card_exp_month: Number.isInteger(month) && month > 0 ? month : null,
              card_exp_year:
                Number.isInteger(year) && year > 0 ? (year < 100 ? 2000 + year : year) : null,
              cardholder_name: card.card_holder_name || null,
              environment: env,
            })
            .select()
            .maybeSingle();
          if (insertError) throw new Error("Could not update saved payment methods.");
          if (inserted) savedList.push(inserted as SavedPaymentMethod);
        }
        if (savedList.length > 0) return savedList;
      } catch (e) {
        console.warn("Syncing saved cards from Dodo failed:", e);
        throw new Error("Could not load your saved payment methods. Please try again.");
      }
    }

    return (localCards ?? []) as SavedPaymentMethod[];
  });

/** Saves or records a credit card used at checkout. */
export const saveCheckoutPaymentMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        cardBrand: z.string().default("card"),
        cardLast4: z.string().min(1).max(10),
        cardExpMonth: z.number().int().optional().nullable(),
        cardExpYear: z.number().int().optional().nullable(),
        cardholderName: z.string().optional().nullable(),
        customerId: z.string().optional().nullable(),
        paymentMethodId: z.string().optional().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = {
      user_id: context.userId,
      provider: "dodo",
      paddle_customer_id: data.customerId || null,
      paddle_payment_method_id: data.paymentMethodId || null,
      card_brand: data.cardBrand.toLowerCase(),
      card_last4: data.cardLast4,
      card_exp_month: data.cardExpMonth || null,
      card_exp_year: data.cardExpYear || null,
      cardholder_name: data.cardholderName || null,
      updated_at: new Date().toISOString(),
    };
    const { data: saved, error } = await context.supabase
      .from("customer_payment_methods")
      .insert(row)
      .select()
      .maybeSingle();
    if (error) {
      console.warn("saveCheckoutPaymentMethod insert error:", error);
    }
    return { ok: true, card: saved };
  });

/** Card rows are user-editable, so their provider IDs are not an ownership proof. */
async function assertOwnedBillingCustomer(
  client: BillingClient,
  userId: string,
  customerId: string,
  environment: PayEnv,
) {
  const linked = await client
    .from("subscriptions")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", "dodo")
    .eq("paddle_customer_id", customerId)
    .eq("environment", environment)
    .limit(1)
    .maybeSingle();
  if (linked.error) throw new Error("Could not verify your billing account.");
  if (linked.data) return;
  // One-time buyers may have no subscription mapping. Match a current verified
  // auth email against Dodo, never an editable profile or request field.
  const auth = await client.auth.getUser();
  const user = auth.data?.user;
  if (auth.error || user?.id !== userId || !user.email_confirmed_at || !user.email)
    throw new Error("Could not verify your billing account.");
  const fetchProvider = await dodoFetchFor(environment);
  const response = await fetchProvider(`/customers/${encodeURIComponent(customerId)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Could not verify your billing account.");
  const body = await response.json();
  if (
    typeof body?.email !== "string" ||
    body.email.trim().toLowerCase() !== user.email.trim().toLowerCase()
  )
    throw new Error("Billing account not found on your account.");
}

/** Sync a confirmed provider cancellation using the existing user-scoped RPC. */
async function syncCancellation(client: BillingClient, userId: string, sub: SubscriptionRow) {
  const { error } = await client.rpc("cancel_user_subscription", {
    _user_id: userId,
    _paddle_sub_id: sub.paddle_subscription_id,
  });
  if (!error) return;
  const result = await client
    .from("subscriptions")
    .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
    .eq("id", sub.id)
    .eq("user_id", userId)
    .select("id")
    .single();
  if (result.error) throw new Error("Subscription display update is pending.");
}

export const removeSavedPaymentMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ cardId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    const client = context.supabase;
    // All provider identifiers come from the authenticated owner's stored records.
    const owned = await client
      .from("customer_payment_methods")
      .select("*")
      .eq("id", data.cardId)
      .eq("user_id", userId)
      .eq("provider", "dodo")
      .maybeSingle();
    if (owned.error || !owned.data)
      throw new Error("Saved payment method not found on your account.");
    const card = owned.data as SavedPaymentMethod;
    const result = await latestSubscription(client, userId);
    if (result.error) throw new Error("Could not check your subscription.");
    const sub = result.data;
    const subFetch = await dodoFetchFor(envOf(sub?.environment));
    const cardEnv = envOf(card.environment);
    const cardFetch = await dodoFetchFor(cardEnv);
    if (card.paddle_customer_id && card.paddle_payment_method_id)
      await assertOwnedBillingCustomer(client, userId, card.paddle_customer_id, cardEnv);
    // A card that still pays for a running plan: renewal stops first, like before.
    const renews = sub && sub.status !== "canceled";
    return applyBillingChange({
      ...(renews
        ? {
            cancelRenewal: () => confirmCancellation(subFetch, sub.paddle_subscription_id),
            syncCancellation: () => syncCancellation(client, userId, sub),
          }
        : {}),
      removeCard:
        card.paddle_customer_id && card.paddle_payment_method_id
          ? () =>
              confirmCardRemoval(
                cardFetch,
                card.paddle_customer_id!,
                card.paddle_payment_method_id!,
              )
          : undefined,
      syncCardRemoval: async () => {
        const deleted = await client
          .from("customer_payment_methods")
          .delete()
          .eq("id", card.id)
          .eq("user_id", userId);
        if (deleted.error) throw new Error("Card display update is pending.");
      },
    });
  });

/** The signed-in owner's Dodo customer, from their own records, verified against Dodo. */
async function ownedBillingCustomer(client: BillingClient, userId: string) {
  const result = await latestSubscription(client, userId);
  if (result.error) throw new Error("Could not load billing details.");
  const sub = result.data;
  let customerId = sub?.paddle_customer_id ?? null;
  let environment = sub?.environment;
  if (!customerId) {
    const card = await client
      .from("customer_payment_methods")
      .select("paddle_customer_id, environment")
      .eq("user_id", userId)
      .eq("provider", "dodo")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (card.error) throw new Error("Could not load billing details.");
    customerId = card.data?.paddle_customer_id ?? null;
    environment = card.data?.environment;
  }
  if (!customerId) return null;
  const env = envOf(environment);
  await assertOwnedBillingCustomer(client, userId, customerId, env);
  return { customerId, env, sub };
}

/** Fresh authenticated portal sessions are created only when the user opens billing. */
export const createCustomerPortalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const owned = await ownedBillingCustomer(context.supabase, context.userId);
    if (!owned) throw new Error("No billing account yet.");
    const fetchProvider = await dodoFetchFor(owned.env);
    const response = await fetchProvider(
      `/customers/${encodeURIComponent(owned.customerId)}/customer-portal/session`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ return_url: siteUrl("/settings?section=plan") }),
      },
    );
    if (!response.ok) throw new Error("Could not open the payment portal.");
    const body = await response.json();
    const url = body?.link;
    if (typeof url !== "string" || !url.startsWith("https://"))
      throw new Error("Could not open the payment portal.");
    return { url };
  });

/** Stop renewal at period end only after Dodo confirms the change. */
export const cancelSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ subscriptionId: z.string().min(1).max(100) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    const client = context.supabase;
    const result = await client
      .from("subscriptions")
      .select("*")
      .eq("paddle_subscription_id", data.subscriptionId)
      .eq("user_id", userId)
      .eq("provider", "dodo")
      .maybeSingle();
    if (result.error || !result.data) throw new Error("Subscription not found on your account.");
    const sub = result.data as SubscriptionRow;
    const fetchProvider = await dodoFetchFor(envOf(sub.environment));
    return applyBillingChange({
      cancelRenewal: () => confirmCancellation(fetchProvider, sub.paddle_subscription_id),
      syncCancellation: () => syncCancellation(client, userId, sub),
    });
  });

/** Billing history (paid and refunded payments) read from Dodo for the owner only. */
export const listMyInvoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BillingInvoice[]> => {
    const owned = await ownedBillingCustomer(context.supabase, context.userId);
    if (!owned) return [];
    const fetchProvider = await dodoFetchFor(owned.env);
    const query = new URLSearchParams({
      customer_id: owned.customerId,
      sort_by: "created_at",
      sort_order: "desc",
      page_size: "24",
    });
    const response = await fetchProvider(`/payments?${query.toString()}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error("Could not load your invoices.");
    const body = await response.json();
    return billingHistory(body?.items);
  });

/** The invoice of one payment, only for a payment of the owner's own customer. */
export const getMyInvoiceUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ paymentId: z.string().regex(/^pay_[A-Za-z0-9]+$/) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const owned = await ownedBillingCustomer(context.supabase, context.userId);
    if (!owned) throw new Error("Invoice not found on your account.");
    const fetchProvider = await dodoFetchFor(owned.env);
    const response = await fetchProvider(`/payments/${encodeURIComponent(data.paymentId)}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error("Invoice not found on your account.");
    const payment = await response.json();
    if (payment?.customer?.customer_id !== owned.customerId)
      throw new Error("Invoice not found on your account.");
    const url = payment?.invoice_url;
    if (typeof url === "string" && url.startsWith("https://")) return { url };
    // No invoice link on the payment yet: Dodo's customer portal lists every invoice.
    const portal = await fetchProvider(
      `/customers/${encodeURIComponent(owned.customerId)}/customer-portal/session`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ return_url: siteUrl("/settings?section=plan") }),
      },
    );
    const link = portal.ok ? (await portal.json())?.link : null;
    if (typeof link !== "string" || !link.startsWith("https://"))
      throw new Error("This invoice is not ready yet.");
    return { url: link };
  });

/** Turns automatic renewal back on (removes a scheduled cancellation) once Dodo confirms. */
export const resumeSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await latestSubscription(context.supabase, context.userId);
    const sub = result.data;
    if (result.error || !sub?.paddle_subscription_id)
      throw new Error("Subscription not found on your account.");
    if (sub.status === "canceled") throw new Error("This subscription has already ended.");
    const fetchProvider = await dodoFetchFor(envOf(sub.environment));
    await confirmResume(fetchProvider, sub.paddle_subscription_id);
    // The account display follows Dodo's subscription.updated notification.
    return { ok: true as const };
  });

/**
 * A Dodo page where the owner replaces the card on their subscription (cards only). Dodo saves the
 * new card and brings them back to Settings; nothing is charged now.
 */
export const startCardUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await latestSubscription(context.supabase, context.userId);
    const sub = result.data;
    if (result.error || !sub?.paddle_subscription_id || sub.status === "canceled")
      throw new Error("Subscription not found on your account.");
    const fetchProvider = await dodoFetchFor(envOf(sub.environment));
    const response = await fetchProvider(
      `/subscriptions/${encodeURIComponent(sub.paddle_subscription_id)}/update-payment-method`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          type: "new",
          allowed_payment_method_types: ["credit", "debit"],
          return_url: siteUrl("/settings?section=plan&card=updated"),
        }),
      },
    );
    if (!response.ok) throw new Error("The card form could not open.");
    const body = await response.json();
    const url = body?.payment_link;
    if (typeof url !== "string" || !url.startsWith("https://"))
      throw new Error("The card form could not open.");
    return { url };
  });
