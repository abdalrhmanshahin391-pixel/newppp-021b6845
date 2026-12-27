// The Dodo products behind what the site sells: made, kept in step with our tables and saved to
// their rows. Used by Admin > Plans ("Send plans to Dodo") for everything, and by the checkout for the
// Emith top-ups, whose product is made (or brought to today's price) the first time someone who may
// buy one asks for it. Names and prices come only from our own rows, never from a browser.
import { dodoDetail, dodoJson, dodoStatus } from "./dodo.server.ts";
import {
  amountWords,
  modeName,
  oneTimePrice,
  priceMatches,
  productColumn,
  productIdFor,
  type PayEnv,
  type recurringPrice,
} from "./dodo-payments.ts";
import { packPrice, withEmithFee } from "./emith-packs.ts";

/** A product as Dodo returns it (only the parts used here). */
export type DodoProduct = {
  product_id: string;
  name?: string | null;
  description?: string | null;
  price?: Record<string, unknown> | null;
};

export type WantedPrice = ReturnType<typeof recurringPrice> | ReturnType<typeof oneTimePrice>;

/** New product ids by column, as saved to the row (dodo_product_test or dodo_product_live). */
export type DodoProductIds = Partial<Record<"dodo_product_test" | "dodo_product_live", string>>;

export type SyncResult = {
  done: string[];
  failed: { id: string; reason: string }[];
  env: PayEnv;
  /** Product ids made by this sync and saved to the row. */
  updatedPriceIds?: DodoProductIds;
};

export type ProductToSend = {
  env: PayEnv;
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
};

/** A product in `env`'s catalog, or null when Dodo does not know the id (404). */
export async function getDodoProduct(env: PayEnv, id: string): Promise<DodoProduct | null> {
  try {
    const product = await dodoJson<DodoProduct>(env, `/products/${encodeURIComponent(id)}`);
    return product?.product_id ? product : null;
  } catch (err) {
    if (dodoStatus(err) === 404) return null;
    throw err;
  }
}

/** Puts away a product that was just made and that no row uses, so nothing is left on sale. */
async function archiveUnused(env: PayEnv, productId: string) {
  try {
    await dodoJson(env, `/products/${encodeURIComponent(productId)}`, { method: "DELETE" });
  } catch (err) {
    console.warn(`Unused Dodo product ${productId} was not archived: ${dodoDetail(err)}`);
  }
}

/**
 * Makes one product in Dodo match what the website sells: reads the saved product of this mode,
 * leaves it alone when its name and price already match, updates it when they differ, and makes a
 * new product (saved to the row's column for this mode) when none is saved or Dodo does not know it.
 * Existing subscribers are never moved by this code. `db` is the server's own client.
 */
export async function sendProductToDodo(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tables outside the typed schema
  db: any,
  args: ProductToSend,
): Promise<SyncResult> {
  const { env, table, slug, label, savedId, name, description, price, metadata, priceWords } = args;
  const tax_category = args.taxCategory ?? "edtech";
  const done: string[] = [];
  const failed: { id: string; reason: string }[] = [];
  const updatedPriceIds: DodoProductIds = {};
  const mode = modeName(env);

  try {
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

    // Saved only while the row still holds what we read, so two requests at the same moment (two
    // buyers, or a buyer and an admin) end with one product: the second one's is put away.
    const row = db
      .from(table)
      .update({ [column]: productId, updated_at: new Date().toISOString() })
      .eq("slug", slug);
    const { data, error } = await (
      savedId ? row.eq(column, savedId) : row.or(`${column}.is.null,${column}.eq.""`)
    ).select("slug");
    if (error) {
      await archiveUnused(env, productId);
      failed.push({
        id: label,
        reason: `Created in Dodo (${productId}) but not saved here: ${error.message}`,
      });
    } else if (!data?.length) {
      await archiveUnused(env, productId);
      done.push(`${label}: another request had just made its product in Dodo (${mode})`);
    } else {
      updatedPriceIds[column] = productId;
      done.push(
        savedId
          ? `${label}: ${savedId} was not found in Dodo (${mode}), so created ${productId} at ${priceWords}`
          : `${label}: created ${productId} in Dodo (${mode}) at ${priceWords}`,
      );
    }
  } catch (err) {
    failed.push({ id: label, reason: dodoDetail(err) || "Dodo update failed" });
  }
  return { done, failed, env, updatedPriceIds };
}

/**
 * An Emith top-up (a row of emith_packs) as a one-time Dodo product: one pack at its price with the
 * service fee in it (the webhook grants its requests times the quantity bought). A pack that is
 * switched off keeps its product and price untouched, so an old payment still means what it did.
 * Creates the product when missing, keeps its name and amount in step, and stores the id in the
 * pack's column for the server's payment mode.
 */
export async function syncEmithPackToDodo(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tables outside the typed schema
  db: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a row of emith_packs
  row: Record<string, any>,
  env: PayEnv,
): Promise<SyncResult> {
  const label = `${row.name} (${row.requests} requests)`;
  if (row.active === false) {
    return {
      done: [`${label}: switched off, so its Dodo product was left as it is`],
      failed: [],
      env,
      updatedPriceIds: {},
    };
  }
  const pack = withEmithFee(row);
  if (pack.price_cents <= 0) return { done: [], failed: [], env, updatedPriceIds: {} };
  const currency = String(row.currency ?? "USD");
  const fee = packPrice({ price_cents: pack.fee_cents, currency });
  return await sendProductToDodo(db, {
    env,
    table: "emith_packs",
    slug: String(row.slug),
    label,
    savedId: productIdFor(row, env),
    name: label,
    description: `${row.requests} Emith requests, on top of a plan. The price includes a ${fee} service fee.`,
    price: oneTimePrice({ price_cents: pack.price_cents, currency }),
    metadata: { packSlug: String(row.slug) },
    priceWords: `${amountWords(pack.price_cents, currency)}, one-time`,
  });
}

/**
 * Whether an Emith top-up's Dodo product has to be made or changed before it can be sold: none is
 * saved, or its price is not the one the site shows. `product` is what Dodo has now (null: none).
 * A product that Dodo does not know or that is archived is left to an admin.
 */
export function emithProductOutOfStep(
  row: { price_cents?: unknown; currency?: unknown },
  product: { amountCents?: number; currency?: string } | null,
): boolean {
  if (!product) return true;
  const want = oneTimePrice({ ...row, price_cents: withEmithFee(row).price_cents });
  return (
    product.amountCents !== want.price ||
    String(product.currency ?? "").toUpperCase() !== want.currency
  );
}
