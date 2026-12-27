// The checkout's server side, with Dodo Payments: which Dodo product a purchase uses (read from our
// own tables, never from the browser), the hosted Dodo checkout a purchase opens, and plan changes
// for learners who already pay for a subscription. The payment mode (test or live) is a server
// setting (DODO_PAYMENTS_ENVIRONMENT), so the browser cannot choose it.
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { CHECKOUT_LOOK, dodoCheckoutUrl, productIdFor, type PayEnv } from "@/lib/dodo-payments";
import { EMITH_MAX_PER_PURCHASE, mostInOnePurchase } from "@/lib/emith-packs";
import { SITE_DOMAIN, siteUrl } from "@/lib/site";

/**
 * Why a plan could not be sold. The learner sees a plain message; the reason lets an admin see on
 * the checkout page what to fix (see CheckoutDesign).
 * - no_price: the plan has no Dodo product saved for this payment mode (Admin > Plans > Send plans to Dodo).
 *   An Emith top-up without one gets it here, at its first sale.
 * - not_in_catalog: the saved product is not in the connected Dodo account for this mode.
 * - inactive: the product is archived in Dodo.
 * - unreachable: Dodo could not be reached, or refused the API key.
 */
export type NotOnSaleReason = "no_price" | "not_in_catalog" | "inactive" | "unreachable";

const NOT_SET_UP =
  "Payments for this plan aren’t switched on yet. Please contact support and we’ll sort it out.";
const UNREACHABLE =
  "We couldn’t reach the payment service just now. Nothing was charged; please try again in a minute.";
const notOnSale = (reason: NotOnSaleReason) =>
  ({
    ok: false,
    error: reason === "unreachable" ? UNREACHABLE : NOT_SET_UP,
    reason,
  }) as const;

type NotSold = { ok: false; error: string; reason?: NotOnSaleReason };
type Product = {
  productId: string;
  amountCents?: number;
  currency?: string;
  /** For a top-up: the most steps one payment may buy (the grant refuses more). */
  maxQuantity?: number;
};

async function dodo() {
  return await import("@/lib/dodo.server");
}

/** One product from the Dodo catalog of `env`, or why it could not be used. Never throws. */
async function lookupProduct(
  env: PayEnv,
  productId: string,
): Promise<{ ok: true; product: Product } | NotSold> {
  const { dodoJson, dodoStatus } = await dodo();
  try {
    const p = await dodoJson<any>(env, `/products/${encodeURIComponent(productId)}`);
    if (!p?.product_id) return notOnSale("not_in_catalog");
    if (p.is_archived === true || p.archived === true) return notOnSale("inactive");
    return {
      ok: true,
      product: {
        productId: p.product_id,
        amountCents: Number.isFinite(Number(p?.price?.price)) ? Number(p.price.price) : undefined,
        currency: typeof p?.price?.currency === "string" ? p.price.currency : undefined,
      },
    };
  } catch (error) {
    const status = dodoStatus(error);
    console.error(`Payments lookup failed (${status ?? "no answer"}) in ${env}.`);
    return notOnSale(status === 404 || status === 422 ? "not_in_catalog" : "unreachable");
  }
}

type Item = { kind: "plan" | "pack" | "time" | "book"; slug: string };

/** The stored Dodo product of a plan or top-up in `env`, checked against Dodo's catalog. */
async function productFor(
  item: Item,
  env: PayEnv,
): Promise<{ ok: true; product: Product } | NotSold> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  let stored: string | null = null;
  let maxQuantity: number | undefined;
  if (item.kind === "plan") {
    const { data } = await (supabaseAdmin as any)
      .from("plans")
      .select("slug, published, price_cents, dodo_product_test, dodo_product_live")
      .eq("slug", item.slug)
      .maybeSingle();
    if (!data || data.published === false || !(Number(data.price_cents) > 0))
      return { ok: false, error: "That plan is not on sale." };
    stored = productIdFor(data, env);
  } else if (item.kind === "book") {
    // One of Uzywa's own books (book_products): sold once it is locked and has a price.
    const { data } = await (supabaseAdmin as any)
      .from("book_products")
      .select("*")
      .eq("slug", item.slug)
      .maybeSingle();
    if (!data || !data.active || !data.locked || !(Number(data.price_cents) > 0))
      return { ok: false, error: "That book is not on sale." };
    stored = productIdFor(data, env);
    maxQuantity = 1;
  } else {
    // An Emith top-up (emith_packs) or extra call time (call_time_packs).
    const { data } = await (supabaseAdmin as any)
      .from(item.kind === "time" ? "call_time_packs" : "emith_packs")
      .select("*")
      .eq("slug", item.slug)
      .maybeSingle();
    if (!data || data.active === false)
      return {
        ok: false,
        error: "That top-up is no longer on sale. Refresh this page to see the ones on sale now.",
      };
    stored = productIdFor(data, env);
    const most = Number(data.max_quantity);
    if (Number.isInteger(most) && most >= 1) maxQuantity = most;
    // One purchase adds 2,000 Emith requests at most, whatever the page or the table says.
    if (item.kind === "pack") {
      maxQuantity = mostInOnePurchase(data);
      if (maxQuantity < 1) return { ok: false, error: EMITH_ONE_PURCHASE };
      const found = await emithProductFor(data, env);
      if (found.ok) found.product.maxQuantity = maxQuantity;
      return found;
    }
  }
  if (!stored) {
    console.error(`Checkout: ${item.kind} ${item.slug} has no Dodo product saved (${env}).`);
    return notOnSale("no_price");
  }
  const found = await lookupProduct(env, stored);
  if (found.ok && maxQuantity) found.product.maxQuantity = maxQuantity;
  return found;
}

/**
 * An Emith top-up's Dodo product, at the price the site shows (the table's price and the service
 * fee). When none is saved yet, or Dodo still has another price, it is made or updated here from our
 * own row, so a sale never waits for an admin's button and Dodo never charges a price other than the
 * one shown. Only for learners who may buy a top-up (both callers check first).
 */
async function emithProductFor(
  row: Record<string, any>,
  env: PayEnv,
): Promise<{ ok: true; product: Product } | NotSold> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const { emithProductOutOfStep, syncEmithPackToDodo } = await import("@/lib/dodo-products.server");
  const saved = productIdFor(row, env);
  const found = saved ? await lookupProduct(env, saved) : null;
  if (found && !found.ok) return found;
  if (found && !emithProductOutOfStep(row, found.product)) return found;

  const sync = await syncEmithPackToDodo(supabaseAdmin, row, env);
  for (const line of sync.done) console.log(`Checkout: ${line}`);
  for (const { id, reason } of sync.failed) console.error(`Checkout: ${id}: ${reason}`);
  const { data: now } = await (supabaseAdmin as any)
    .from("emith_packs")
    .select("*")
    .eq("slug", row.slug)
    .maybeSingle();
  const id = productIdFor(now, env);
  if (!id) return notOnSale(sync.failed.length ? "unreachable" : "no_price");
  const made = await lookupProduct(env, id);
  if (made.ok && emithProductOutOfStep(now, made.product)) {
    console.error(`Checkout: Dodo's price for ${row.slug} is not the site's (${env}).`);
    return notOnSale("unreachable");
  }
  return made;
}

const EMITH_ONE_PURCHASE = `One purchase adds up to ${EMITH_MAX_PER_PURCHASE.toLocaleString("en-US")} Emith requests. You can buy again right after it.`;

const EMITH_TOP_UP_SUBSCRIBERS_ONLY =
  "Emith top-ups are for subscribers. Choose a plan first, then come back for more Emith requests.";

const CALL_TIME_PLANS_ONLY =
  "Extra call time is for plans with calls. Choose a plan with calls first, then come back for more time.";

/** May this learner buy an Emith top-up now (a paid plan, or an admin)? `client` is their own. */
async function mayBuyEmith(client: any): Promise<boolean> {
  const { emithTopUpAccess } = await import("@/lib/emith-top-up.server");
  return (await emithTopUpAccess(client)).canBuy;
}

/** May this learner buy extra call time now (call_time_can_buy: a paid plan with calls, or an admin). */
async function mayBuyCallTime(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const { data, error } = await (supabaseAdmin as any).rpc("call_time_can_buy", { p_user: userId });
  if (error) {
    console.error("Call time check failed:", error.message);
    return false;
  }
  return data === true;
}

/** May this learner buy this book now (book_can_buy)? Null when they may, else what to say. */
async function bookRefusal(userId: string, slug: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const { data, error } = await (supabaseAdmin as any).rpc("book_can_buy", {
    p_user: userId,
    p_slug: slug,
  });
  if (error) console.error("Book check failed:", error.message);
  if (data === "ok") return null;
  return data === "owned"
    ? "This book is already yours. Open it from the library."
    : "That book is not on sale.";
}

type Running = {
  paddle_subscription_id: string;
  plan_slug: string | null;
  status: string;
};

/** The learner's running Dodo subscription in `env` (active or past due), if any. */
async function runningSubscription(
  client: any,
  userId: string,
  env: PayEnv,
): Promise<Running | null> {
  const { data } = await client
    .from("subscriptions")
    .select("paddle_subscription_id, plan_slug, status")
    .eq("user_id", userId)
    .eq("provider", "dodo")
    .eq("environment", env)
    .in("status", ["active", "trialing", "past_due"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data ?? null) as Running | null;
}

/**
 * Where Dodo sends the learner back: the page's own address when it is this site (also a Lovable
 * preview), else the site's main address. The origin is read inside the handler, so the server-only
 * request helper never reaches the browser's bundle.
 */
function returnBase(origin: string): string {
  try {
    const url = new URL(origin);
    const host = url.hostname;
    const ours =
      url.protocol === "https:" &&
      (host === SITE_DOMAIN ||
        host.endsWith(`.${SITE_DOMAIN}`) ||
        host.endsWith(".lovable.app") ||
        host.endsWith(".lovableproject.com"));
    if (ours) return url.origin;
  } catch {
    /* no usable origin */
  }
  return siteUrl("/").replace(/\/$/, "");
}

export type CheckoutInfo =
  | {
      ok: true;
      environment: PayEnv;
      amountCents?: number;
      currency?: string;
      /**
       * The plan of a subscription that is already running ("" when its plan is unknown), or null.
       * A plan bought then changes that subscription instead of starting a second one.
       */
      currentPlan: string | null;
    }
  | NotSold;

/**
 * Whether a plan or top-up can be bought now, in which payment mode, and whether this learner
 * already pays for a plan. Never throws: the checkout shows a calm message instead of breaking.
 */
export const checkoutInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["plan", "pack", "time", "book"]),
        slug: z.string().regex(/^[a-z0-9_]{2,40}$/),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<CheckoutInfo> => {
    try {
      const { dodoEnvironment } = await dodo();
      const env = dodoEnvironment();
      if (data.kind === "book") {
        const refused = await bookRefusal(context.userId, data.slug);
        if (refused) return { ok: false, error: refused };
      }
      if (data.kind === "pack" && !(await mayBuyEmith(context.supabase)))
        return { ok: false, error: EMITH_TOP_UP_SUBSCRIBERS_ONLY };
      const found = await productFor(data, env);
      if (!found.ok) return found;
      const current =
        data.kind === "plan"
          ? await runningSubscription(context.supabase, context.userId, env)
          : null;
      return {
        ok: true,
        environment: env,
        amountCents: found.product.amountCents,
        currency: found.product.currency,
        currentPlan: current ? (current.plan_slug ?? "") : null,
      };
    } catch (error) {
      console.error("checkoutInfo failed:", error);
      return notOnSale("unreachable");
    }
  });

export type CheckoutStart =
  | {
      ok: true;
      /** Dodo's checkout for this order: shown inside our page, or opened as Dodo's own page. */
      url: string;
      /** Dodo's mode for its checkout script ("test" or "live"). */
      mode: "test" | "live";
    }
  | NotSold
  | { ok: false; error: string; badCode: true };

/**
 * Opens Dodo's hosted checkout for a plan, an Emith top-up, extra call time or a book and returns
 * its address. The learner's id and what they buy go in the session's metadata, which Dodo puts on the
 * payment and the subscription; the webhook trusts only those and the product actually paid for.
 */
export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["plan", "pack", "time", "book"]),
        slug: z.string().regex(/^[a-z0-9_]{2,40}$/),
        quantity: z.number().int().min(1).max(100).default(1),
        email: z.string().email().max(200).optional(),
        discountCode: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9_-]{2,32}$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<CheckoutStart> => {
    const { dodoEnvironment, dodoJson, dodoStatus, dodoDetail } = await dodo();
    const env = dodoEnvironment();
    // Extra call time is only for learners whose paid plan has calls (not Books Reader or Uzywa
    // Lite); the database decides, from the plan this learner really pays for.
    if (data.kind === "time" && !(await mayBuyCallTime(context.userId)))
      return { ok: false, error: CALL_TIME_PLANS_ONLY };
    // Emith top-ups are for subscribers (any paid plan, Books Reader too) and admins, never the
    // free plan: the same check as the checkout page's, made here so a link cannot skip it.
    if (data.kind === "pack" && !(await mayBuyEmith(context.supabase)))
      return { ok: false, error: EMITH_TOP_UP_SUBSCRIBERS_ONLY };
    // A book is bought once: nobody pays twice for the same one.
    if (data.kind === "book") {
      const refused = await bookRefusal(context.userId, data.slug);
      if (refused) return { ok: false, error: refused };
    }
    const found = await productFor(data, env);
    if (!found.ok) return found;
    if (
      data.kind !== "plan" &&
      found.product.maxQuantity &&
      data.quantity > found.product.maxQuantity
    )
      return {
        ok: false,
        error:
          data.kind === "pack"
            ? EMITH_ONE_PURCHASE
            : `You can buy up to ${found.product.maxQuantity} at once.`,
      };
    if (data.kind === "plan") {
      const running = await runningSubscription(context.supabase, context.userId, env);
      if (running)
        return {
          ok: false,
          error: "You already pay for a plan. Refresh this page to change it instead.",
        };
    }

    // The receipt address: the one typed on the checkout page, else the account's own.
    let email = data.email;
    if (!email) {
      const auth = await context.supabase.auth.getUser();
      email = auth.data?.user?.email ?? undefined;
    }
    const base = returnBase(getRequestHeader("origin") ?? "");
    const qty = data.quantity > 1 ? `&qty=${data.quantity}` : "";
    const success =
      data.kind === "plan"
        ? `/checkout/success?plan=${data.slug}`
        : data.kind === "time"
          ? "/checkout/success?time=1"
          : data.kind === "book"
            ? `/checkout/success?book=${data.slug}`
            : "/checkout/success?pack=1";
    const back =
      data.kind === "plan"
        ? `/checkout?plan=${data.slug}`
        : data.kind === "time"
          ? `/checkout?time=${data.slug}${qty}`
          : data.kind === "book"
            ? `/checkout?book=${data.slug}`
            : `/checkout?pack=${data.slug}${qty}`;
    const metadata: Record<string, string> = { userId: context.userId, kind: data.kind };
    if (data.kind === "plan") metadata.planSlug = data.slug;
    else if (data.kind === "time") metadata.timeSlug = data.slug;
    else if (data.kind === "book") metadata.bookSlug = data.slug;
    else metadata.packSlug = data.slug;

    const body: Record<string, unknown> = {
      product_cart: [
        {
          product_id: found.product.productId,
          quantity: data.kind === "plan" ? 1 : data.quantity,
        },
      ],
      ...(email ? { customer: { email } } : {}),
      return_url: `${base}${success}`,
      cancel_url: `${base}${back}`,
      metadata,
      // Credit and debit cards only, as the checkout page says.
      allowed_payment_method_types: ["credit", "debit"],
      // The price in the currency our page shows (dollars), not converted by the buyer's
      // country, so Dodo's total matches ours.
      billing_currency: (found.product.currency ?? "USD").toUpperCase(),
      feature_flags: { allow_discount_code: true, allow_currency_selection: false },
      ...(data.discountCode ? { discount_codes: [data.discountCode] } : {}),
      // Dodo's form in our page's colours (light, black pay button, 10px corners).
      customization: CHECKOUT_LOOK,
    };
    const mode = env === "live" ? "live" : "test";
    const create = async (payload: Record<string, unknown>) => {
      const session = await dodoJson<any>(env, "/checkouts", {
        method: "POST",
        body: JSON.stringify(payload),
        timeoutMs: 20_000,
      });
      return dodoCheckoutUrl(session?.checkout_url);
    };
    try {
      let url: string | null;
      try {
        url = await create(body);
      } catch (error) {
        // A look Dodo does not take must never stop a payment: try once more in Dodo's own look.
        const status = dodoStatus(error);
        if (status !== 400 && status !== 422) throw error;
        if (data.discountCode && /discount|code/i.test(dodoDetail(error))) throw error;
        console.warn(`Checkout look refused (${status}): ${dodoDetail(error)}; using Dodo's own.`);
        const plain = { ...body };
        delete plain.customization;
        url = await create(plain);
      }
      if (!url) {
        console.error("Checkout session came back without a Dodo checkout address.");
        return notOnSale("unreachable");
      }
      return { ok: true, url, mode };
    } catch (error) {
      const status = dodoStatus(error);
      const detail = dodoDetail(error);
      console.error(`Checkout session failed (${status ?? "no answer"}): ${detail}`);
      if (
        data.discountCode &&
        (status === 400 || status === 404 || status === 422) &&
        /discount|code/i.test(detail)
      )
        return { ok: false, error: "That code does not work for this order.", badCode: true };
      return notOnSale(status === 404 || status === 422 ? "not_in_catalog" : "unreachable");
    }
  });

export type PlanSwitch =
  | { ok: true; done: boolean; dueTodayCents: number; currency: string; samePlan?: boolean }
  | { ok: false; error: string };

/**
 * Moves a paying learner's running subscription to another plan instead of starting a second one.
 * With `preview` it only asks Dodo what is due today; otherwise Dodo charges the difference on the
 * card it already has (prorated now), and nothing changes if that payment fails. The plan itself
 * changes when Dodo's subscription.plan_changed webhook arrives.
 */
export const switchMyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        planSlug: z.string().regex(/^[a-z0-9_]{2,40}$/),
        preview: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<PlanSwitch> => {
    const { dodoEnvironment, dodoJson, dodoDetail } = await dodo();
    const env = dodoEnvironment();
    const sub = await runningSubscription(context.supabase, context.userId, env);
    if (!sub) return { ok: false, error: "You have no running subscription to change." };
    if (sub.plan_slug === data.planSlug)
      return { ok: true, done: false, dueTodayCents: 0, currency: "USD", samePlan: true };
    const found = await productFor({ kind: "plan", slug: data.planSlug }, env);
    if (!found.ok) return found;

    const id = encodeURIComponent(sub.paddle_subscription_id);
    const body = {
      product_id: found.product.productId,
      quantity: 1,
      proration_billing_mode: "prorated_immediately",
      on_payment_failure: "prevent_change",
      // Kept on the subscription, so the webhook keeps matching it to its learner and new plan.
      metadata: { userId: context.userId, kind: "plan", planSlug: data.planSlug },
    };
    try {
      const res = await dodoJson<any>(
        env,
        `/subscriptions/${id}/change-plan${data.preview ? "/preview" : ""}`,
        { method: "POST", body: JSON.stringify(body), timeoutMs: 20_000 },
      );
      const summary = res?.immediate_charge?.summary;
      const due = Number(summary?.total_amount ?? 0);
      return {
        ok: true,
        done: !data.preview,
        dueTodayCents: Number.isFinite(due) ? due : 0,
        currency: String(summary?.currency ?? found.product.currency ?? "USD").toUpperCase(),
      };
    } catch (error) {
      console.error(`Plan switch failed: ${dodoDetail(error)}`);
      return {
        ok: false,
        error: data.preview
          ? "We could not work out the price of this change. Please try again."
          : "Your card was not charged and your plan did not change. Please try again, or update your card in Settings.",
      };
    }
  });
