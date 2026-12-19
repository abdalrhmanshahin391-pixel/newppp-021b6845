import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { productIdFor, type PayEnv } from "@/lib/dodo-payments";

/**
 * The payment mode a browser may name. It is kept for older callers, but the server's own mode
 * (DODO_PAYMENTS_ENVIRONMENT) always decides: a request for another mode is refused, so the
 * browser can never force live mode.
 */
const envSchema = z.enum(["sandbox", "live"]).optional();

type Env = PayEnv;

/** A discount as Dodo returns it (only the parts used here). */
type DodoDiscount = {
  discount_id: string;
  code?: string | null;
  name?: string | null;
  type?: string | null;
  amount?: number | null;
  expires_at?: string | null;
  starts_at?: string | null;
  usage_limit?: number | null;
  times_used?: number | null;
  restricted_to?: string[] | null;
  subscription_cycles?: number | null;
  created_at?: string | null;
};

/** A promo code as the admin page lists it. */
export type PromoCode = {
  id: string;
  code: string | null;
  name: string;
  type: "percentage" | "flat";
  /** Percent off (20 = 20%), for a percentage code. */
  percent: number | null;
  /** Amount off in cents, for a flat code. */
  amountCents: number | null;
  times_used: number;
  usage_limit: number | null;
  expires_at: string | null;
  starts_at: string | null;
  /** Dodo product ids the code is limited to; empty = every product. */
  restrict_to: string[];
  /** The plan (or top-up) names of restrict_to, in the same order; the id when unknown. */
  restricted_names: string[];
  /** Renewals the code applies to; null = every renewal. */
  subscription_cycles: number | null;
  /** Archived codes are not listed by Dodo, so every listed code is one of these. */
  status: "active" | "scheduled" | "expired" | "used_up";
  created_at: string | null;
};

/** The server's own payment mode; a browser request for the other mode is refused. */
async function serverEnv(requested?: Env): Promise<Env> {
  const { dodoEnvironment } = await import("@/lib/dodo.server");
  const env = dodoEnvironment();
  if (requested && requested !== env) {
    throw new Error(
      `The site runs Dodo in ${env === "live" ? "live" : "test"} mode, so codes are managed there.`,
    );
  }
  return env;
}

/** A request to Dodo whose failure becomes a short admin message (Dodo's own words). */
async function api<T = any>(
  env: Env,
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  const { dodoJson, dodoDetail } = await import("@/lib/dodo.server");
  try {
    return await dodoJson<T>(env, path, init);
  } catch (err) {
    throw new Error(dodoDetail(err) || "Dodo request failed");
  }
}

/** Every page of a Dodo list endpoint (100 a page, at most 1,000 items). */
async function listAll<T>(env: Env, path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 0; page < 10; page++) {
    const body = await api<{ items?: T[] }>(env, `${path}?page_size=100&page_number=${page}`);
    const batch = Array.isArray(body?.items) ? body.items : [];
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return items;
}

async function assertAdmin(context: unknown) {
  const ctx = context as { supabase: any; userId: string };
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Forbidden");
}

type ProductRow = {
  slug: string;
  name: string;
  dodo_product_test: string | null;
  dodo_product_live: string | null;
};

/** Plans and Emith top-ups with their Dodo products (service role, server only). */
async function productRows(): Promise<{ plans: ProductRow[]; packs: ProductRow[] }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const columns = "slug, name, dodo_product_test, dodo_product_live";
  const [plans, packs] = await Promise.all([
    (supabaseAdmin as any).from("plans").select(columns),
    (supabaseAdmin as any).from("emith_packs").select(columns),
  ]);
  if (plans.error) throw new Error(plans.error.message);
  return {
    plans: (plans.data ?? []) as ProductRow[],
    // Top-ups only add names here, so a failed read of them is not an error.
    packs: (packs.error ? [] : (packs.data ?? [])) as ProductRow[],
  };
}

function discountStatus(d: DodoDiscount, now = Date.now()): PromoCode["status"] {
  if (d.expires_at && Date.parse(d.expires_at) <= now) return "expired";
  if (d.usage_limit && Number(d.times_used ?? 0) >= d.usage_limit) return "used_up";
  if (d.starts_at && Date.parse(d.starts_at) > now) return "scheduled";
  return "active";
}

function toPromoCode(d: DodoDiscount, names: Map<string, string>): PromoCode {
  const type = d.type === "flat" ? "flat" : "percentage";
  const amount = Number(d.amount ?? 0);
  const restrictTo = Array.isArray(d.restricted_to) ? d.restricted_to.filter(Boolean) : [];
  return {
    id: d.discount_id,
    code: d.code ?? null,
    name: d.name ?? "",
    type,
    // Dodo keeps a percentage in basis points: 2000 = 20%.
    percent: type === "percentage" ? amount / 100 : null,
    amountCents: type === "flat" ? amount : null,
    times_used: Number(d.times_used ?? 0),
    usage_limit: d.usage_limit ?? null,
    expires_at: d.expires_at ?? null,
    starts_at: d.starts_at ?? null,
    restrict_to: restrictTo,
    restricted_names: restrictTo.map((id) => names.get(id) ?? id),
    subscription_cycles: d.subscription_cycles ?? null,
    status: discountStatus(d),
    created_at: d.created_at ?? null,
  };
}

/**
 * Whether a discount limited to `restrictTo` (Dodo product ids) applies to a plan: an empty list
 * means every product; otherwise the plan's Dodo product for the payment mode must be listed (a
 * product id or plan slug passed directly also counts). The third and fifth arguments are no
 * longer used and are kept only so older callers still work.
 */
export async function doesPromoApplyToPlan(
  restrictTo: string[] | null | undefined,
  planSlug?: string | null,
  _billing?: string | null,
  productId?: string | null,
  _externalId?: string | null,
  environment?: Env,
): Promise<boolean> {
  if (!restrictTo || restrictTo.length === 0) return true;

  const cleanRestrictions = restrictTo.map((r) => r.trim()).filter(Boolean);
  if (cleanRestrictions.length === 0) return true;

  if (productId && cleanRestrictions.includes(productId.trim())) return true;
  if (planSlug && cleanRestrictions.includes(planSlug.trim())) return true;

  if (planSlug) {
    try {
      const env = environment ?? (await serverEnv());
      const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
      const { data: plan } = await (supabaseAdmin as any)
        .from("plans")
        .select("dodo_product_test, dodo_product_live")
        .eq("slug", planSlug)
        .maybeSingle();
      const planProduct = productIdFor(plan, env);
      if (planProduct && cleanRestrictions.includes(planProduct)) return true;
    } catch (err) {
      console.warn("doesPromoApplyToPlan lookup error:", err instanceof Error ? err.message : err);
    }
  }

  return false;
}

/* ---------------------------------------------------------------- admin */

/** The codes in Dodo for the server's payment mode, newest first, with that mode. */
export const adminListDiscounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ environment: envSchema }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const env = await serverEnv(data.environment);
    const [discounts, rows] = await Promise.all([
      listAll<DodoDiscount>(env, "/discounts"),
      productRows(),
    ]);
    const names = new Map<string, string>();
    for (const row of [...rows.packs, ...rows.plans]) {
      const id = productIdFor(row, env);
      if (id) names.set(id, row.name);
    }
    const codes = discounts
      .filter((d) => d && typeof d.discount_id === "string")
      .map((d) => toPromoCode(d, names))
      .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    return { env, codes };
  });

const createSchema = z.object({
  environment: envSchema,
  description: z.string().trim().min(1).max(200),
  code: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[A-Za-z0-9]+$/, "Codes can only use letters and numbers"),
  type: z.enum(["percentage", "flat"]),
  /** Percent off (20 = 20%) or, for a flat code, the amount off in dollars (5 = $5.00). */
  amount: z.number().min(0.01),
  /** Kept for older callers; Dodo takes a flat amount in the product's own currency. */
  currency_code: z.string().length(3).default("USD"),
  recur: z.boolean().default(false),
  maximum_recurring_intervals: z.number().int().min(1).max(60).nullable().default(null),
  usage_limit: z.number().int().min(1).max(1_000_000).nullable().default(null),
  expires_at: z.string().nullable().default(null),
  /** Plan slugs or Dodo product ids of this site; empty = every plan. */
  restrict_to: z.array(z.string()).default([]),
});

/** Creates a real discount code in Dodo, in the server's payment mode. */
export const adminCreateDiscount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => createSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const env = await serverEnv(data.environment);

    if (data.type === "percentage" && data.amount > 100) {
      throw new Error("A percentage code can take at most 100% off");
    }
    // Percentage: basis points (20% = 2000). Flat: cents ($5 = 500).
    const amount = Math.round(data.amount * 100);
    if (amount < 1) throw new Error("The discount is too small");

    const payload: Record<string, unknown> = {
      name: data.description,
      code: data.code.toUpperCase(),
      type: data.type,
      amount,
      // Renewals: every one (null), a set number, or the first payment only.
      subscription_cycles: data.recur ? (data.maximum_recurring_intervals ?? null) : 1,
    };
    if (data.usage_limit) payload.usage_limit = data.usage_limit;
    if (data.expires_at) {
      const expires = new Date(data.expires_at);
      if (Number.isNaN(expires.getTime())) throw new Error("The expiry date is not valid");
      payload.expires_at = expires.toISOString();
    }

    const wanted: string[] = [
      ...new Set<string>(data.restrict_to.map((r: string) => r.trim()).filter(Boolean)),
    ];
    if (wanted.length > 0) {
      const rows = await productRows();
      const known = new Set(
        [...rows.plans, ...rows.packs]
          .map((row) => productIdFor(row, env))
          .filter((id): id is string => !!id),
      );
      const restrictedTo: string[] = [];
      for (const ref of wanted) {
        const plan = rows.plans.find((p) => p.slug === ref);
        if (plan) {
          const productId = productIdFor(plan, env);
          if (!productId) {
            throw new Error(
              `${plan.name} has no Dodo product in ${env === "live" ? "live" : "test"} mode yet. Send plans to Dodo first in Admin > Plans.`,
            );
          }
          restrictedTo.push(productId);
        } else if (known.has(ref)) {
          restrictedTo.push(ref);
        } else {
          throw new Error(
            `"${ref}" is not a plan or a Dodo product of this site. Send plans to Dodo first in Admin > Plans.`,
          );
        }
      }
      payload.restricted_to = [...new Set(restrictedTo)];
    }

    const created = await api<DodoDiscount>(env, "/discounts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return toPromoCode(created, new Map());
  });

/** Archives a code for good, or changes its usage limit or expiry. */
export const adminUpdateDiscount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        environment: envSchema,
        id: z
          .string()
          .min(1)
          .max(80)
          .regex(/^[A-Za-z0-9_-]+$/),
        /** Dodo has no pause switch; kept so an older caller gets a clear answer. */
        enabled_for_checkout: z.boolean().optional(),
        status: z.enum(["active", "archived"]).optional(),
        usage_limit: z.number().int().min(1).max(1_000_000).nullable().optional(),
        expires_at: z.string().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const env = await serverEnv(data.environment);
    const path = `/discounts/${encodeURIComponent(data.id)}`;

    if (data.status === "archived") {
      await api(env, path, { method: "DELETE" });
      return { id: data.id, archived: true };
    }
    if (data.enabled_for_checkout !== undefined) {
      throw new Error("Dodo codes cannot be paused. Archive the code, or set an expiry date.");
    }

    const patch: Record<string, unknown> = {};
    if (data.usage_limit !== undefined) patch.usage_limit = data.usage_limit;
    if (data.expires_at !== undefined) {
      if (data.expires_at === null) {
        patch.expires_at = null;
      } else {
        const expires = new Date(data.expires_at);
        if (Number.isNaN(expires.getTime())) throw new Error("The expiry date is not valid");
        patch.expires_at = expires.toISOString();
      }
    }
    if (Object.keys(patch).length === 0) return { id: data.id, archived: false };
    const updated = await api<DodoDiscount>(env, path, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return { id: updated?.discount_id ?? data.id, archived: false };
  });

/** Products in Dodo's catalog for the server's payment mode, so a code can be limited to some. */
export const adminListDodoProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ environment: envSchema }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const env = await serverEnv(data.environment);
    const items = await listAll<Record<string, any>>(env, "/products");
    const products = items
      .filter((p) => p && typeof p.product_id === "string")
      .map((p) => {
        // A list item may carry the price as plain cents or as a price object.
        const price = p.price;
        const priceObj = price && typeof price === "object" ? price : null;
        const cents = typeof price === "number" ? price : Number(priceObj?.price ?? NaN);
        return {
          id: p.product_id as string,
          name: String(p.name ?? p.product_id),
          priceCents: Number.isFinite(cents) ? cents : null,
          currency: String(p.currency ?? priceObj?.currency ?? "USD").toUpperCase(),
          recurring: Boolean(p.is_recurring ?? priceObj?.type === "recurring_price"),
        };
      });
    return { env, products };
  });
