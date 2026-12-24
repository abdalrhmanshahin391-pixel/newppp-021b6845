import { createServerFn } from "@tanstack/react-start";
import { periodName, periodWords } from "./plan-billing";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { z } from "zod";
import { currentProductCopy } from "@/lib/brand";
import {
  oneTimePrice,
  priceMatches,
  productColumn,
  productIdFor,
  recurringPrice,
  type PayEnv,
} from "@/lib/dodo-payments";

/** A Dodo product id typed or pasted in the admin form (pdt_...); blank means none. */
const dodoProductId = z
  .string()
  .trim()
  .max(80)
  .nullable()
  .default(null)
  .transform((v) => (v ? v : null));

const planSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(60),
  tagline: z.string().max(200).default(""),
  price_cents: z.number().int().min(0).max(1_000_000),
  yearly_cents: z.number().int().min(0).max(10_000_000),
  currency: z.string().min(1).max(6).default("USD"),
  billing_kind: z.enum(["monthly", "lifetime"]).default("monthly"),
  once_cents: z.number().int().min(0).max(10_000_000).default(0),
  /** The plan's Dodo product in test mode and in live mode (one id per mode). */
  dodo_product_test: dodoProductId,
  dodo_product_live: dodoProductId,
  cta_label: z.string().max(40).nullable().default(null),
  free_talk_seconds: z.number().int().min(0).max(3600000).default(0),
  free_talk_period: z.enum(["monthly", "lifetime", "daily"]).default("monthly"),
  max_flashcards: z.number().int().min(0).nullable(),
  max_ai_questions: z.number().int().min(0).nullable(),
  max_summaries: z.number().int().min(0).nullable(),
  max_todo_tasks: z.number().int().min(0).nullable().default(null),
  max_calendar_items: z.number().int().min(0).nullable().default(null),
  max_groups: z.number().int().min(0).nullable().default(null),
  max_all_in_one_lectures: z.number().int().min(0).nullable().default(null),
  max_all_in_one_questions: z.number().int().min(0).nullable().default(null),
  max_archive_questions: z.number().int().min(0).nullable().default(null),
  /** Emith requests a month; null = no cap. */
  max_emith_requests: z.number().int().min(0).nullable().default(null),
  todo_full: z.boolean(),
  rich_cards: z.boolean(),
  feature_ai_import: z.boolean(),
  feature_review: z.boolean(),
  feature_lecture_qgen: z.boolean().default(true),
  feature_archive_qgen: z.boolean().default(true),
  feature_all_in_one: z.boolean().default(true),
  /** Whiteboard explanations; left out of the save until the column exists (0046). */
  feature_whiteboard: z.boolean().optional(),
  perks: z.array(z.string().max(120)).max(12).default([]),
  published: z.boolean(),
  highlight: z.boolean(),
  sort: z.number().int().min(0).max(999),
  /* Offer / discount */
  ribbon_label: z.string().max(24).nullable().default(null),
  ribbon_color: z.string().max(16).nullable().default(null),
  compare_cents: z.number().int().min(0).max(10_000_000).nullable().default(null),
  offer_ends_at: z.string().nullable().default(null),
});

export type AdminPlan = z.infer<typeof planSchema>;

async function assertAdmin(context: unknown) {
  const ctx = context as { supabase: any; userId: string };
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Forbidden");
}

/** Every plan, published or not — admin only. */
export const adminListPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { data, error } = await (supabaseAdmin as any).from("plans").select("*").order("sort");
    if (error) throw new Error(error.message);
    const { publicPlan } = await import("@/lib/plan-public.server");
    return ((data ?? []) as AdminPlan[]).map((plan) => publicPlan(plan));
  });

type Env = PayEnv;

/** Dodo's own name for a payment mode: "sandbox" is Dodo's test mode. */
function modeName(env: Env): "test" | "live" {
  return env === "live" ? "live" : "test";
}

/** "15.00 USD" from cents. */
function amount(cents: number, currency: string): string {
  return `${(Number(cents) / 100).toFixed(2)} ${String(currency).toUpperCase()}`;
}

/** The server's own payment mode (DODO_PAYMENTS_ENVIRONMENT); the browser never picks it. */
async function serverDodoEnv(): Promise<Env> {
  const { dodoEnvironment } = await import("@/lib/dodo.server");
  return dodoEnvironment();
}

/** A product as Dodo returns it (only the parts used here). */
type DodoProduct = {
  product_id: string;
  name?: string | null;
  description?: string | null;
  price?: Record<string, unknown> | null;
};

type WantedPrice = ReturnType<typeof recurringPrice> | ReturnType<typeof oneTimePrice>;

/** How a Dodo price renews, in words: "every 3 months", "every year" or "one-time". */
function dodoPeriodWords(price: Record<string, unknown> | null | undefined): string {
  if (!price) return "no price";
  if (price.type === "one_time_price") return "one-time";
  const count = Number(price.payment_frequency_count ?? 1);
  const unit = String(price.payment_frequency_interval ?? "Month").toLowerCase();
  return count === 1 ? `every ${unit}` : `every ${count} ${unit}s`;
}

/** A product in `env`'s catalog, or null when Dodo does not know the id (404). */
async function getDodoProduct(env: Env, id: string): Promise<DodoProduct | null> {
  const { dodoJson, dodoStatus } = await import("@/lib/dodo.server");
  try {
    const product = await dodoJson<DodoProduct>(env, `/products/${encodeURIComponent(id)}`);
    return product?.product_id ? product : null;
  } catch (err) {
    if (dodoStatus(err) === 404) return null;
    throw err;
  }
}

/** New product ids by column, as saved to the row (dodo_product_test or dodo_product_live). */
export type DodoProductIds = Partial<Record<"dodo_product_test" | "dodo_product_live", string>>;

export type SyncResult = {
  done: string[];
  failed: { id: string; reason: string }[];
  env: Env;
  /** Product ids made by this sync and saved to the row. */
  updatedPriceIds?: DodoProductIds;
};

/**
 * Makes one product in Dodo match what the website sells: reads the saved product of this mode,
 * leaves it alone when its name and price already match, updates it when they differ, and makes a
 * new product (saved to the row's column for this mode) when none is saved or Dodo does not know it.
 * Existing subscribers are never moved by this code.
 */
async function sendProductToDodo(args: {
  env: Env;
  table: "plans" | "emith_packs" | "call_time_packs" | "book_products";
  slug: string;
  label: string;
  savedId: string | null;
  name: string;
  description: string;
  price: WantedPrice;
  metadata: Record<string, string>;
  priceWords: string;
  /** What Dodo taxes it as (a book is not a course). */
  taxCategory?: "edtech" | "e_book";
}): Promise<SyncResult> {
  const { env, table, slug, label, savedId, name, description, price, metadata, priceWords } = args;
  const tax_category = args.taxCategory ?? "edtech";
  const done: string[] = [];
  const failed: { id: string; reason: string }[] = [];
  const updatedPriceIds: DodoProductIds = {};
  const mode = modeName(env);

  try {
    const { dodoJson } = await import("@/lib/dodo.server");
    const existing = savedId ? await getDodoProduct(env, savedId) : null;

    if (existing) {
      if (priceMatches(existing, price) && (existing.name ?? "") === name) {
        done.push(
          `${label}: already in sync with Dodo (${mode}), ${priceWords} (${existing.product_id})`,
        );
        return { done, failed, env, updatedPriceIds };
      }
      await dodoJson(env, `/products/${encodeURIComponent(existing.product_id)}`, {
        method: "PATCH",
        body: JSON.stringify({ name, description, price, tax_category }),
      });
      done.push(`${label}: updated in Dodo (${mode}) to ${priceWords} (${existing.product_id})`);
      return { done, failed, env, updatedPriceIds };
    }

    // No product saved for this mode, or Dodo does not know the saved id (for example a test-mode
    // id while the site runs live): make a new product. The catalog is never searched by name, so
    // an older product that happens to share the name is not reused.
    const created = await dodoJson<DodoProduct>(env, "/products", {
      method: "POST",
      body: JSON.stringify({ name, description, price, tax_category, metadata }),
    });
    const productId = created?.product_id;
    if (!productId) throw new Error(`Dodo did not return a product for "${name}"`);
    const column = productColumn(env);
    updatedPriceIds[column] = productId;
    done.push(
      savedId
        ? `${label}: ${savedId} was not found in Dodo (${mode}), so created ${productId} at ${priceWords}`
        : `${label}: created ${productId} in Dodo (${mode}) at ${priceWords}`,
    );

    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { error } = await (supabaseAdmin as any)
      .from(table)
      .update({ [column]: productId, updated_at: new Date().toISOString() })
      .eq("slug", slug);
    if (error) {
      failed.push({
        id: label,
        reason: `Created in Dodo (${productId}) but not saved here: ${error.message}`,
      });
    }
  } catch (err) {
    const { dodoDetail } = await import("@/lib/dodo.server");
    failed.push({ id: label, reason: dodoDetail(err) || "Dodo update failed" });
  }
  return { done, failed, env, updatedPriceIds };
}

/**
 * Keeps one published paid plan's product in Dodo (in the server's payment mode) in step with the
 * pricing page, so the amount and renewal period a learner is charged always match it.
 *
 * Only what the pricing page sells is touched: a hidden plan is skipped (its product is left
 * exactly as it is), a free plan is not sent, and one-time "lifetime" plans are not sold through
 * Dodo. Nothing is archived or deleted here; that is done by hand in Dodo, never by this code.
 */
async function syncPlanToDodo(plan: AdminPlan, env: Env): Promise<SyncResult> {
  if (!plan.published) {
    return {
      done: [`${plan.name}: hidden from the pricing page, so its Dodo product was left as it is`],
      failed: [],
      env,
      updatedPriceIds: {},
    };
  }
  if ((plan.billing_kind ?? "monthly") === "lifetime") {
    return {
      done: [],
      failed: [
        {
          id: plan.name,
          reason: "One-time packs are not sent to Dodo. Make it a recurring plan, or hide it.",
        },
      ],
      env,
      updatedPriceIds: {},
    };
  }
  const cents = plan.price_cents ?? 0;
  if (cents <= 0) return { done: [], failed: [], env, updatedPriceIds: {} };

  const renews = periodWords(plan).renews;
  const period = periodName(plan);
  const label = `${period.charAt(0).toUpperCase()}${period.slice(1)} subscription`;
  return await sendProductToDodo({
    env,
    table: "plans",
    slug: plan.slug,
    label,
    savedId: productIdFor(plan, env),
    // The public name (old rows still say Uzyra), so Dodo's checkout shows the site's own brand.
    name: currentProductCopy(plan.name),
    description: currentProductCopy(plan.tagline || `${plan.name}, billed ${renews}`),
    price: recurringPrice(plan),
    metadata: { planSlug: plan.slug },
    priceWords: `${amount(cents, plan.currency)} ${renews}`,
  });
}

/**
 * An Emith top-up (emith_packs) as a one-time Dodo product: one step of the pack (the webhook
 * grants requests times the quantity bought). Creates the product when missing, keeps its name and
 * amount in step, and stores the id in the pack's column for the server's payment mode.
 */
async function syncEmithPackToDodo(pack: Record<string, any>, env: Env): Promise<SyncResult> {
  const label = `${pack.name} (${pack.requests} requests)`;
  if (pack.active === false) {
    return {
      done: [`${label}: switched off, so its Dodo product was left as it is`],
      failed: [],
      env,
      updatedPriceIds: {},
    };
  }
  const cents = Number(pack.price_cents ?? 0);
  if (cents <= 0) return { done: [], failed: [], env, updatedPriceIds: {} };
  return await sendProductToDodo({
    env,
    table: "emith_packs",
    slug: String(pack.slug),
    label,
    savedId: productIdFor(pack, env),
    name: label,
    description: `${pack.requests} Emith requests for every step, on top of a plan`,
    price: oneTimePrice(pack),
    metadata: { packSlug: String(pack.slug) },
    priceWords: `${amount(cents, String(pack.currency ?? "USD"))} a step`,
  });
}

/**
 * Extra call time (call_time_packs) as a one-time Dodo product: one step (an hour) of the pack; the
 * webhook grants the hours times the quantity bought. Kept in step like the Emith top-up.
 */
async function syncCallTimeToDodo(pack: Record<string, any>, env: Env): Promise<SyncResult> {
  const hours = Number(pack.seconds ?? 0) / 3600;
  const time =
    hours === 1 ? "1 hour" : `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
  const label = `${pack.name} (${time} of calls)`;
  if (pack.active === false) {
    return {
      done: [`${label}: switched off, so its Dodo product was left as it is`],
      failed: [],
      env,
      updatedPriceIds: {},
    };
  }
  const cents = Number(pack.price_cents ?? 0);
  if (cents <= 0) return { done: [], failed: [], env, updatedPriceIds: {} };
  return await sendProductToDodo({
    env,
    table: "call_time_packs",
    slug: String(pack.slug),
    label,
    savedId: productIdFor(pack, env),
    name: label,
    description: `${time} of calls with Uzywa for every step, on top of a plan with calls`,
    price: oneTimePrice(pack),
    metadata: { timeSlug: String(pack.slug) },
    priceWords: `${amount(cents, String(pack.currency ?? "USD"))} a step`,
  });
}

/**
 * One of Uzywa's own books (book_products) as a one-time Dodo product. Skipped while it has no
 * price or is out of the section.
 */
async function syncBookToDodo(row: Record<string, any>, env: Env): Promise<SyncResult> {
  const title = String(row.books?.title ?? row.slug);
  const cents = Number(row.price_cents ?? 0);
  if (row.active === false || cents <= 0) {
    return {
      done: [
        `${title}: ${cents <= 0 ? "no price yet" : "not in the section"}, so not sent to Dodo`,
      ],
      failed: [],
      env,
      updatedPriceIds: {},
    };
  }
  return await sendProductToDodo({
    env,
    table: "book_products",
    slug: String(row.slug),
    label: title,
    savedId: productIdFor(row, env),
    name: `${title} (Uzywa book)`,
    description: "A book by Uzywa, bought once and read on the site",
    price: oneTimePrice(row),
    metadata: { bookSlug: String(row.slug) },
    priceWords: `${amount(cents, String(row.currency ?? "USD"))} once`,
    taxCategory: "e_book",
  });
}

/** Every book of the section (none before 20261222100000_book_store.sql: nothing to send). */
async function syncBooksToDodo(
  env: Env,
): Promise<{ slug: string; name: string; sync: SyncResult }[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("book_products")
    .select("*, books(title)")
    .order("sort");
  const results: { slug: string; name: string; sync: SyncResult }[] = [];
  if (error)
    results.push({
      slug: "book_products",
      name: "Books for sale",
      sync: { done: [], failed: [{ id: "book_products", reason: error.message }], env },
    });
  for (const row of data ?? [])
    results.push({
      slug: String(row.slug),
      name: String(row.books?.title ?? row.slug),
      sync: await syncBookToDodo(row, env),
    });
  return results;
}

/** Sends only the books for sale to Dodo (/admin/books, «كتب للبيع»). */
export const adminSendBooksToDodo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const env = await serverDodoEnv();
    return { mode: modeName(env), results: await syncBooksToDodo(env) };
  });

export type DodoProductInspection = {
  key: "product";
  label: string;
  configuredId: string;
  expectedCents: number;
  currency: string;
  foundInDodo: boolean;
  dodoProductId?: string;
  dodoName?: string;
  dodoCents?: number;
  dodoCurrency?: string;
  /** How Dodo's price renews, in words ("every 3 months"). */
  dodoPeriod?: string;
  status: "in_sync" | "desynced" | "not_found" | "error";
  message: string;
};

export type DodoPlanInspection = {
  slug: string;
  name: string;
  activeEnv: Env;
  /** Dodo's name for activeEnv. */
  mode: "test" | "live";
  /** At most one: a plan has one product in each payment mode. */
  targets: DodoProductInspection[];
  overallStatus: "in_sync" | "desynced" | "not_found" | "not_configured" | "error";
  /** Why there is nothing to compare, when overallStatus is "not_configured". */
  note: string;
};

/** Reads the selected plan's product straight from Dodo, in the server's payment mode. */
export const adminInspectDodoProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        // Kept for older callers; the mode is always the server's own.
        environment: z.literal("auto").optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<DodoPlanInspection> => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { data: row, error } = await (supabaseAdmin as any)
      .from("plans")
      .select("*")
      .eq("slug", data.slug)
      .maybeSingle();
    if (error || !row) throw new Error("Plan not found");

    const plan = row as AdminPlan;
    const env = await serverDodoEnv();
    const mode = modeName(env);
    const base = { slug: plan.slug, name: plan.name, activeEnv: env, mode };

    if ((plan.billing_kind ?? "monthly") === "lifetime") {
      return {
        ...base,
        targets: [],
        overallStatus: "not_configured",
        note: "One-time packs are not sold through Dodo.",
      };
    }
    if ((plan.price_cents ?? 0) <= 0) {
      return {
        ...base,
        targets: [],
        overallStatus: "not_configured",
        note: "Free plan: nothing is sent to Dodo.",
      };
    }
    const configuredId = productIdFor(plan, env);
    if (!configuredId) {
      return {
        ...base,
        targets: [],
        overallStatus: "not_configured",
        note: `No Dodo product is saved for ${mode} mode yet.`,
      };
    }

    const period = periodName(plan);
    const label = `${period.charAt(0).toUpperCase()}${period.slice(1)} subscription`;
    const wanted = recurringPrice(plan);
    const expectedCents = plan.price_cents;
    const siteWords = `${amount(expectedCents, plan.currency)} ${periodWords(plan).renews}`;
    let target: DodoProductInspection;

    try {
      const product = await getDodoProduct(env, configuredId);
      if (!product) {
        target = {
          key: "product",
          label,
          configuredId,
          expectedCents,
          currency: plan.currency,
          foundInDodo: false,
          status: "not_found",
          message: `Not found in Dodo (${mode} mode)`,
        };
      } else {
        const price = product.price ?? null;
        const dodoCents = Number(price?.price ?? 0);
        const dodoCurrency = String(price?.currency ?? plan.currency).toUpperCase();
        const dodoPeriod = dodoPeriodWords(price);
        const priceOk = priceMatches(product, wanted);
        const nameOk = (product.name ?? "") === currentProductCopy(plan.name);
        const dodoWords = `${amount(dodoCents, dodoCurrency)} ${dodoPeriod}`;
        target = {
          key: "product",
          label,
          configuredId,
          expectedCents,
          currency: plan.currency,
          foundInDodo: true,
          dodoProductId: product.product_id,
          dodoName: product.name ?? undefined,
          dodoCents,
          dodoCurrency,
          dodoPeriod,
          status: priceOk && nameOk ? "in_sync" : "desynced",
          message:
            priceOk && nameOk
              ? `In sync (${dodoWords})`
              : !priceOk
                ? `Desynced: Dodo has ${dodoWords}, website has ${siteWords}`
                : `Desynced: Dodo calls it "${product.name ?? ""}", website calls it "${currentProductCopy(plan.name)}"`,
        };
      }
    } catch (err) {
      const { dodoDetail } = await import("@/lib/dodo.server");
      target = {
        key: "product",
        label,
        configuredId,
        expectedCents,
        currency: plan.currency,
        foundInDodo: false,
        status: "error",
        message: dodoDetail(err) || "Dodo lookup failed",
      };
    }

    return { ...base, targets: [target], overallStatus: target.status, note: "" };
  });

/** Create or update one plan, and keep its Dodo product in step. */
export const adminSavePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => planSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { planColumns } = await import("@/lib/plan-public.server");
    const { error } = await (supabaseAdmin as any)
      .from("plans")
      .upsert(
        { ...planColumns(data), updated_at: new Date().toISOString() },
        { onConflict: "slug" },
      );
    if (error) throw new Error(error.message);

    // Sync the saved row (it has billing_months, which the form does not send) to Dodo in the
    // server's payment mode. Only that mode: each product column holds one mode's id.
    let env: Env = "sandbox";
    let sync: SyncResult = { done: [], failed: [], env };
    try {
      env = await serverDodoEnv();
      const { data: saved } = await (supabaseAdmin as any)
        .from("plans")
        .select("*")
        .eq("slug", data.slug)
        .maybeSingle();
      sync = await syncPlanToDodo((saved ?? data) as AdminPlan, env);
    } catch (e: any) {
      sync = {
        done: [],
        failed: [{ id: "all", reason: e?.message || "Dodo unreachable" }],
        env,
      };
    }
    return { ok: true, sync };
  });

/** Re-send one plan to Dodo on demand, in the server's payment mode. */
export const adminSyncPlanPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        slug: z.string().min(1),
        // Kept for older callers; the mode is always the server's own.
        environment: z.literal("auto").optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { data: row, error } = await (supabaseAdmin as any)
      .from("plans")
      .select("*")
      .eq("slug", data.slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("That plan no longer exists.");

    const env = await serverDodoEnv();
    return await syncPlanToDodo(row as AdminPlan, env);
  });

/**
 * Sends every plan on the pricing page, and every active Emith top-up, to Dodo in the server's
 * payment mode. Hidden plans are not touched. Runs only when the admin presses the button.
 */
export const adminSendAllToDodo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { data: rows, error } = await (supabaseAdmin as any)
      .from("plans")
      .select("*")
      .neq("slug", "starter")
      .eq("published", true)
      .order("sort");
    if (error) throw new Error(error.message);

    const env = await serverDodoEnv();
    const results: Array<{ slug: string; name: string; sync: SyncResult }> = [];

    for (const row of rows ?? []) {
      try {
        const sync = await syncPlanToDodo(row as AdminPlan, env);
        results.push({ slug: row.slug, name: row.name, sync });
      } catch (e: any) {
        results.push({
          slug: row.slug,
          name: row.name,
          sync: {
            done: [],
            failed: [{ id: row.slug, reason: e?.message || "Sending to Dodo failed" }],
            env,
          },
        });
      }
    }
    // Emith top-ups too, so the checkout can sell them.
    const { data: packs, error: packsError } = await (supabaseAdmin as any)
      .from("emith_packs")
      .select("*")
      .eq("active", true)
      .order("sort");
    if (packsError)
      results.push({
        slug: "emith_packs",
        name: "Emith top-ups",
        sync: { done: [], failed: [{ id: "emith_packs", reason: packsError.message }], env },
      });
    for (const pack of packs ?? []) {
      results.push({
        slug: pack.slug,
        name: pack.name,
        sync: await syncEmithPackToDodo(pack, env),
      });
    }
    // Extra call time too (none before 20261219210000_call_time_top_up.sql: nothing to send).
    const { data: timePacks, error: timeError } = await (supabaseAdmin as any)
      .from("call_time_packs")
      .select("*")
      .eq("active", true)
      .order("sort");
    if (timeError)
      results.push({
        slug: "call_time_packs",
        name: "Call time",
        sync: {
          done: [],
          failed: [
            {
              id: "call_time_packs",
              reason: `${timeError.message} (is ${DODO_MIGRATION.time} applied?)`,
            },
          ],
          env,
        },
      });
    for (const pack of timePacks ?? []) {
      results.push({
        slug: pack.slug,
        name: pack.name,
        sync: await syncCallTimeToDodo(pack, env),
      });
    }
    // And Uzywa's own books that have a price.
    results.push(...(await syncBooksToDodo(env)));
    return { ok: true, env, mode: modeName(env), results };
  });

/** What the site sells through Dodo, by kind: a plan, an Emith top-up, call time or a book. */
export type DodoItemKind = "plan" | "pack" | "time" | "book";

const DODO_TABLE: Record<
  DodoItemKind,
  "plans" | "emith_packs" | "call_time_packs" | "book_products"
> = {
  plan: "plans",
  pack: "emith_packs",
  time: "call_time_packs",
  book: "book_products",
};

/** The migration that makes each table's Dodo product columns, named when a table cannot be read. */
const DODO_MIGRATION: Record<DodoItemKind, string> = {
  plan: "20261219200000_dodo_payments.sql",
  pack: "20261219200000_dodo_payments.sql",
  time: "20261219210000_call_time_top_up.sql",
  book: "20261222100000_book_store.sql",
};

const DODO_KIND_WORDS: Record<DodoItemKind, string> = {
  plan: "Plans",
  pack: "Emith top-ups",
  time: "Call time",
  book: "Books for sale",
};

export type DodoCatalogItem = {
  kind: DodoItemKind;
  slug: string;
  name: string;
  /** A Dodo product is saved for the site's current payment mode. */
  hasProduct: boolean;
};

/** Reads one kind's rows, for the catalog or for one send. */
async function dodoRows(kind: DodoItemKind, slug?: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  let query = (supabaseAdmin as any)
    .from(DODO_TABLE[kind])
    .select(kind === "book" ? "*, books(title)" : "*");
  if (slug) query = query.eq("slug", slug);
  else if (kind === "plan") query = query.neq("slug", "starter").eq("published", true);
  else if (kind !== "book") query = query.eq("active", true);
  const { data, error } = await query.order("sort");
  return {
    rows: (data ?? []) as Record<string, any>[],
    error: error as { message?: string } | null,
  };
}

const itemName = (kind: DodoItemKind, row: Record<string, any>) =>
  String((kind === "book" ? row.books?.title : row.name) ?? row.slug);

/**
 * Everything the site sells through Dodo, in the order Admin > Plans sends it: the plans on the
 * pricing page, the Emith top-ups, call time and the books for sale, each with whether a Dodo
 * product is saved for the current payment mode. A table that cannot be read is named in
 * `problems` with the migration that makes it, never skipped without a word.
 */
export const adminDodoCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const env = await serverDodoEnv();
    const items: DodoCatalogItem[] = [];
    const problems: string[] = [];
    for (const kind of ["plan", "pack", "time", "book"] as const) {
      const { rows, error } = await dodoRows(kind);
      if (error) {
        problems.push(
          `${DODO_KIND_WORDS[kind]} could not be read (${String(error.message ?? "error").slice(0, 160)}). The database may be missing supabase/migrations/${DODO_MIGRATION[kind]}.`,
        );
        continue;
      }
      for (const row of rows)
        items.push({
          kind,
          slug: String(row.slug),
          name: itemName(kind, row),
          hasProduct: Boolean(productIdFor(row as any, env)),
        });
    }
    return { env, mode: modeName(env), items, problems };
  });

/**
 * Sends one item to Dodo (creates its product, or brings it in step) and saves the product id for
 * the current payment mode. One request per item, so a long catalog never runs out of time or
 * requests halfway, and every item gets its own answer.
 */
export const adminSendOneToDodo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["plan", "pack", "time", "book"]),
        slug: z.string().regex(/^[a-z0-9_]{2,40}$/),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const env = await serverDodoEnv();
    const { rows, error } = await dodoRows(data.kind, data.slug);
    const row = rows[0];
    const fail = (reason: string) => ({
      kind: data.kind,
      slug: data.slug,
      name: row ? itemName(data.kind, row) : data.slug,
      sync: { done: [], failed: [{ id: data.slug, reason }], env } as SyncResult,
    });
    if (error)
      return fail(
        `Could not read it (${String(error.message ?? "error").slice(0, 160)}). The database may be missing supabase/migrations/${DODO_MIGRATION[data.kind]}.`,
      );
    if (!row) return fail("Not found on the site.");
    try {
      const sync =
        data.kind === "plan"
          ? await syncPlanToDodo(row as AdminPlan, env)
          : data.kind === "pack"
            ? await syncEmithPackToDodo(row, env)
            : data.kind === "time"
              ? await syncCallTimeToDodo(row, env)
              : await syncBookToDodo(row, env);
      return { kind: data.kind, slug: data.slug, name: itemName(data.kind, row), sync };
    } catch (e: any) {
      return fail(e?.message || "Sending to Dodo failed");
    }
  });

/** Delete a plan; students on it fall back to Starter. */
export const adminDeletePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.slug === "starter") throw new Error("The Starter plan cannot be deleted.");
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const admin = supabaseAdmin as any;
    await admin.from("user_plans").update({ plan_slug: "starter" }).eq("plan_slug", data.slug);
    const { error } = await admin.from("plans").delete().eq("slug", data.slug);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const grantSchema = z.object({
  query: z.string().trim().min(2).max(200),
  slug: z.string().min(1),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  reason: z.string().trim().max(500).default(""),
  overridesPaid: z.boolean().default(true),
});

async function exactStudent(admin: any, raw: string) {
  const q = raw.trim().toLowerCase();
  const { data: rows, error } = await admin
    .from("profiles")
    .select("id, full_name, email, username")
    .or(`email.eq.${q},username.eq.${q}`)
    .limit(2);
  if (error) throw new Error(error.message);
  if (!rows?.length)
    throw new Error(`No exact account matches “${raw.trim()}”. Check the full username or email.`);
  if (rows.length > 1)
    throw new Error("More than one account matched. Use the complete email address.");
  return rows[0];
}

/** Preview the exact account before granting access. */
export const adminFindGrantStudent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ query: z.string().trim().min(2).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const admin = supabaseAdmin as any;
    const student = await exactStudent(admin, data.query);
    const [{ data: paid }, { data: manual }] = await Promise.all([
      admin
        .from("user_plans")
        .select("plan_slug, updated_at")
        .eq("user_id", student.id)
        .maybeSingle(),
      admin
        .from("manual_plan_grants")
        .select("id, plan_slug, starts_at, expires_at, overrides_paid")
        .eq("user_id", student.id)
        .is("revoked_at", null)
        .order("granted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return { student, paid: paid ?? null, manual: manual ?? null };
  });

/** Create a dated, audited manual access grant without changing a purchase. */
export const adminCreatePlanGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => grantSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const admin = supabaseAdmin as any;
    const target = await exactStudent(admin, data.query);
    if (data.expiresAt && new Date(data.expiresAt) <= new Date(data.startsAt)) {
      throw new Error("The expiry must be after the start date.");
    }
    const { error } = await admin.from("manual_plan_grants").insert({
      user_id: target.id,
      plan_slug: data.slug,
      starts_at: data.startsAt,
      expires_at: data.expiresAt,
      reason: data.reason,
      overrides_paid: data.overridesPaid,
      granted_by: (context as any).userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true, who: target.email ?? target.username ?? data.query };
  });

export type ManualPlanGrant = {
  id: string;
  user_id: string;
  plan_slug: string;
  starts_at: string;
  expires_at: string | null;
  reason: string;
  overrides_paid: boolean;
  granted_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
  student: { full_name: string; username: string; email: string } | null;
};

/** Recent manual-access history, including expired and revoked entries. */
export const adminListPlanGrants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const admin = supabaseAdmin as any;
    const { data, error } = await admin
      .from("manual_plan_grants")
      .select(
        "id,user_id,plan_slug,starts_at,expires_at,reason,overrides_paid,granted_at,revoked_at,revoke_reason",
      )
      .order("granted_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    const ids = [...new Set((data ?? []).map((row: any) => row.user_id))];
    const { data: people } = ids.length
      ? await admin.from("profiles").select("id,full_name,username,email").in("id", ids)
      : { data: [] };
    const byId = new Map((people ?? []).map((person: any) => [person.id, person]));
    return (data ?? []).map((row: any) => ({
      ...row,
      student: byId.get(row.user_id) ?? null,
    })) as ManualPlanGrant[];
  });

export const adminRevokePlanGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), reason: z.string().trim().max(500).default("") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { error } = await (supabaseAdmin as any)
      .from("manual_plan_grants")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_by: (context as any).userId,
        revoke_reason: data.reason,
      })
      .eq("id", data.id)
      .is("revoked_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
