// Dodo Payments notifications: payments and subscriptions change what a learner can use.
// Register the site's /api/public/payments/webhook (on the main domain, not www, which redirects) in
// Dodo (Developer > Webhooks) for the events below; its signing key goes in the server secret DODO_PAYMENTS_WEBHOOK_KEY. Every event
// is checked against that key (Standard Webhooks) before anything changes, and every change is
// safe to repeat, because Dodo retries a delivery that did not answer 2xx.
import { createFileRoute } from "@tanstack/react-router";
import { metaString, productColumn, statusFromDodo, type PayEnv } from "@/lib/dodo-payments";

// The service-role client, with the key Lovable Cloud gives the Worker per request.
let _db: unknown = null;
async function loadDb() {
  if (!_db) {
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    _db = supabaseAdmin;
  }
  return _db;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tables outside the typed schema
const db = () => _db as any;

/** The plan a Dodo product belongs to in this payment mode, or null. */
async function planForProduct(productId: string | null | undefined, env: PayEnv) {
  if (!productId) return null;
  const { data } = await db()
    .from("plans")
    .select("slug")
    .eq(productColumn(env), productId)
    .limit(1)
    .maybeSingle();
  return (data ?? null) as { slug: string } | null;
}

/** An Emith top-up bought with this product (emith_packs), or null. */
async function packForProduct(productId: string | null | undefined, env: PayEnv) {
  if (!productId) return null;
  const { data } = await db()
    .from("emith_packs")
    .select("slug")
    .eq(productColumn(env), productId)
    .limit(1)
    .maybeSingle();
  return (data ?? null) as { slug: string } | null;
}

/** Extra call time bought with this product (call_time_packs), or null. */
async function timeForProduct(productId: string | null | undefined, env: PayEnv) {
  if (!productId) return null;
  const { data } = await db()
    .from("call_time_packs")
    .select("slug")
    .eq(productColumn(env), productId)
    .limit(1)
    .maybeSingle();
  return (data ?? null) as { slug: string } | null;
}

/** One of Uzywa's own books bought with this product (book_products), or null. */
async function bookForProduct(productId: string | null | undefined, env: PayEnv) {
  if (!productId) return null;
  const { data } = await db()
    .from("book_products")
    .select("slug")
    .eq(productColumn(env), productId)
    .limit(1)
    .maybeSingle();
  return (data ?? null) as { slug: string } | null;
}

async function putOnPlan(userId: string, slug: string) {
  const { error } = await db().rpc("activate_user_plan", { _user_id: userId, _plan_slug: slug });
  if (error) {
    console.warn("RPC activate_user_plan error, trying direct upsert:", error);
    const res = await db()
      .from("user_plans")
      .upsert(
        { user_id: userId, plan_slug: slug, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (res.error) throw new Error(`Plan not recorded: ${res.error.message}`);
  }
}

/**
 * An Emith top-up paid for: its requests times the steps bought, once per payment
 * (emith_pack_grant is keyed on the payment id). The learner's plan stays as it is.
 */
async function grantEmithPack(
  userId: string,
  slug: string,
  paymentId: string,
  env: PayEnv,
  quantity: number,
) {
  const steps = Number.isInteger(quantity) && quantity > 1 ? quantity : 1;
  const { error } = await db().rpc("emith_pack_grant", {
    p_user: userId,
    p_pack: slug,
    p_transaction: paymentId,
    p_environment: env,
    ...(steps > 1 ? { p_quantity: steps } : {}),
  });
  if (error) throw new Error(`Emith top-up not recorded: ${error.message}`);
}

/**
 * Extra call time paid for: the pack's hours times the steps bought, once per payment
 * (call_time_grant is keyed on the payment id). The learner's plan stays as it is.
 */
async function grantCallTime(
  userId: string,
  slug: string,
  paymentId: string,
  env: PayEnv,
  quantity: number,
) {
  const steps = Number.isInteger(quantity) && quantity > 1 ? quantity : 1;
  const { error } = await db().rpc("call_time_grant", {
    p_user: userId,
    p_pack: slug,
    p_transaction: paymentId,
    p_environment: env,
    p_quantity: steps,
  });
  if (error) throw new Error(`Call time not recorded: ${error.message}`);
}

/** A book paid for: it opens for this learner from now on, once per payment (book_purchase_grant). */
async function grantBook(userId: string, slug: string, paymentId: string, env: PayEnv) {
  const { error } = await db().rpc("book_purchase_grant", {
    p_user: userId,
    p_slug: slug,
    p_transaction: paymentId,
    p_environment: env,
  });
  if (error) throw new Error(`Book purchase not recorded: ${error.message}`);
}

/** The row we stored for a Dodo subscription (its learner and plan). */
async function storedSubscription(subscriptionId: string, env: PayEnv) {
  const { data } = await db()
    .from("subscriptions")
    .select("user_id, plan_slug, status")
    .eq("provider", "dodo")
    .eq("paddle_subscription_id", subscriptionId)
    .eq("environment", env)
    .maybeSingle();
  return (data ?? null) as { user_id: string; plan_slug: string | null; status: string } | null;
}

/** A subscription ended: the plan of another one still running, else the free plan. */
async function planAfterEnd(userId: string, env: PayEnv) {
  const { data } = await db()
    .from("subscriptions")
    .select("plan_slug")
    .eq("user_id", userId)
    .eq("provider", "dodo")
    .eq("environment", env)
    .in("status", ["active", "trialing"])
    .not("plan_slug", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  await putOnPlan(userId, data?.plan_slug ?? "starter");
}

/** The card a payment used, shown in Settings (no full card number ever reaches us). */
async function recordCard(userId: string, payment: any, env: PayEnv) {
  try {
    const last4 = metaString(payment?.card_last_four);
    if (!last4) return;
    const customerId = metaString(payment?.customer?.customer_id);
    const methodId = metaString(payment?.payment_method_id);
    if (methodId) {
      const { data: existing } = await db()
        .from("customer_payment_methods")
        .select("id")
        .eq("user_id", userId)
        .eq("provider", "dodo")
        .eq("paddle_payment_method_id", methodId)
        .limit(1)
        .maybeSingle();
      if (existing) return;
    }
    const month = Number(payment?.card_exp_month);
    const year = Number(payment?.card_exp_year);
    await db()
      .from("customer_payment_methods")
      .insert({
        user_id: userId,
        provider: "dodo",
        paddle_customer_id: customerId,
        paddle_payment_method_id: methodId,
        card_brand: String(payment?.card_network || "card").toLowerCase(),
        card_last4: last4,
        card_exp_month: Number.isInteger(month) && month > 0 ? month : null,
        card_exp_year:
          Number.isInteger(year) && year > 0 ? (year < 100 ? 2000 + year : year) : null,
        cardholder_name: metaString(payment?.card_holder_name),
        environment: env,
      });
  } catch (err) {
    console.warn("Recording the card failed:", err);
  }
}

/**
 * Saves (or refreshes) a Dodo subscription for a learner and puts them on its plan while it runs.
 * The plan comes from the product paid for; the slug in the metadata is only a cross-check.
 */
async function upsertSubscription(sub: any, env: PayEnv, userIdHint?: string | null) {
  const subscriptionId = metaString(sub?.subscription_id);
  if (!subscriptionId) return;
  const stored = await storedSubscription(subscriptionId, env);
  const userId = metaString(sub?.metadata?.userId) ?? userIdHint ?? stored?.user_id ?? null;
  if (!userId) {
    console.warn(`Subscription ${subscriptionId} has no learner in its metadata; skipped.`);
    return;
  }
  const status = statusFromDodo(sub?.status) ?? stored?.status ?? null;
  // "pending" before the first payment: nothing to record yet.
  if (!status) return;
  const productId = metaString(sub?.product_id);
  const plan = await planForProduct(productId, env);
  const metaPlan = metaString(sub?.metadata?.planSlug);
  if (plan && metaPlan && plan.slug !== metaPlan)
    console.warn(
      `Subscription for ${plan.slug} arrived with metadata plan ${metaPlan}; using the product.`,
    );
  const planSlug = plan?.slug ?? stored?.plan_slug ?? null;
  const row: Record<string, unknown> = {
    user_id: userId,
    provider: "dodo",
    paddle_subscription_id: subscriptionId,
    paddle_customer_id: metaString(sub?.customer?.customer_id),
    product_id: productId,
    price_id: productId,
    plan_slug: planSlug,
    status,
    current_period_start: sub?.previous_billing_date ?? null,
    current_period_end: sub?.next_billing_date ?? null,
    cancel_at_period_end: sub?.cancel_at_next_billing_date === true,
    environment: env,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db()
    .from("subscriptions")
    .upsert(row, { onConflict: "paddle_subscription_id" });
  if (error) throw new Error(`Subscription not recorded: ${error.message}`);

  if (status === "canceled") await planAfterEnd(userId, env);
  else if ((status === "active" || status === "past_due") && planSlug)
    await putOnPlan(userId, planSlug);
}

/**
 * A payment went through: an Emith top-up, extra call time or a book is granted; a subscription
 * payment confirms its plan.
 */
async function handlePaymentSucceeded(payment: any, env: PayEnv) {
  const paymentId = metaString(payment?.payment_id);
  const userId = metaString(payment?.metadata?.userId);
  if (!paymentId || !userId) {
    console.warn(`Payment ${paymentId ?? "?"} has no learner in its metadata; skipped.`);
    return;
  }
  const subscriptionId = metaString(payment?.subscription_id);
  const cart = Array.isArray(payment?.product_cart) ? payment.product_cart : [];
  if (!subscriptionId) {
    for (const line of cart) {
      const productId = metaString(line?.product_id);
      const pack = await packForProduct(productId, env);
      if (pack) {
        await grantEmithPack(userId, pack.slug, paymentId, env, Number(line?.quantity ?? 1));
        continue;
      }
      const time = await timeForProduct(productId, env);
      if (time) {
        await grantCallTime(userId, time.slug, paymentId, env, Number(line?.quantity ?? 1));
        continue;
      }
      const book = await bookForProduct(productId, env);
      if (book) await grantBook(userId, book.slug, paymentId, env);
    }
  } else if (!(await storedSubscription(subscriptionId, env))) {
    // The first payment of a subscription can arrive before subscription.active: link the
    // subscription to its learner now, from what Dodo says about it.
    try {
      const { dodoJson } = await import("@/lib/dodo.server");
      const sub = await dodoJson<any>(env, `/subscriptions/${encodeURIComponent(subscriptionId)}`);
      await upsertSubscription(sub, env, userId);
    } catch (err) {
      console.warn(`Could not read subscription ${subscriptionId} yet:`, err);
    }
  }
  await recordCard(userId, payment, env);
}

async function handleWebhook(req: Request) {
  const { verifyDodoWebhook, dodoEnvironment } = await import("@/lib/dodo.server");
  const event = await verifyDodoWebhook(req);
  const env = dodoEnvironment();
  await loadDb();
  switch (event.type) {
    case "payment.succeeded":
      await handlePaymentSucceeded(event.data, env);
      break;
    case "subscription.active":
    case "subscription.renewed":
    case "subscription.plan_changed":
    case "subscription.updated":
    case "subscription.on_hold":
    case "subscription.past_due":
    case "subscription.paused":
    case "subscription.unpaused":
    case "subscription.cancelled":
    case "subscription.expired":
    case "subscription.failed":
      await upsertSubscription(event.data, env);
      break;
    default:
      console.log("Unhandled payments event:", event.type);
  }
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          await handleWebhook(request);
          return Response.json({ received: true });
        } catch (e) {
          console.error("Payments webhook error:", e instanceof Error ? e.message : e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
