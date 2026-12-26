// Pure parts of the Dodo Payments checkout, tested with node (dodo-payments.test.ts): which Dodo
// product a plan or top-up uses in each payment mode, how a plan's price and renewal period are
// described to Dodo, how Dodo's subscription states map to ours, and billing-history rows.
// No secrets here; the API key and webhook key are only read in dodo.server.ts.

/**
 * The payment mode, named as the database already names it: "sandbox" is Dodo's test mode and
 * "live" is live mode. The SQL that counts a subscription toward a plan's allowances only trusts
 * "live" rows, so test purchases never unlock paid limits by themselves (activate_user_plan does).
 */
export type PayEnv = "sandbox" | "live";

/** What the checkout page sells: a plan subscription or an Emith top-up. */
export type CheckoutItem = { kind: "plan"; slug: string } | { kind: "pack"; slug: string };

type ProductIds = {
  dodo_product_test?: string | null;
  dodo_product_live?: string | null;
};

/** The payment mode from the server setting DODO_PAYMENTS_ENVIRONMENT ("live_mode" or test). */
export function payEnvFromSetting(value: string | undefined | null): PayEnv {
  return String(value ?? "")
    .trim()
    .toLowerCase() === "live_mode"
    ? "live"
    : "sandbox";
}

/**
 * How Dodo's payment form looks, sent with every checkout session (customization): light, with
 * the checkout page's own colours (checkout.css: ink #121212, grey #6b6b73, lines #e4e4e7, the
 * pale field #f6f6f7, a black pay button) and its 10px corners, so the form inside our page, and
 * Dodo's own page when it is used, read as ours. Only plain colour values and a px radius: Dodo
 * refuses anything else.
 */
export const CHECKOUT_LOOK = {
  theme: "light",
  theme_config: {
    radius: "10px",
    light: {
      bg_primary: "#ffffff",
      bg_secondary: "#f6f6f7",
      border_primary: "#e4e4e7",
      border_secondary: "#e4e4e7",
      button_primary: "#121212",
      button_primary_hover: "#000000",
      button_text_primary: "#ffffff",
      button_secondary: "#f4f4f5",
      button_secondary_hover: "#e4e4e7",
      button_text_secondary: "#121212",
      input_focus_border: "#121212",
      text_primary: "#121212",
      text_secondary: "#6b6b73",
      text_placeholder: "#a1a1aa",
      text_error: "#b91c1c",
      text_success: "#15803d",
    },
  },
} as const;

/** Dodo's checkout address for a session, checked: https on Dodo's own checkout host. */
export function dodoCheckoutUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (url.protocol !== "https:") return null;
    if (host !== "checkout.dodopayments.com" && host !== "test.checkout.dodopayments.com")
      return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** The Dodo product saved for a plan or top-up in this payment mode, or null when none is set. */
export function productIdFor(row: ProductIds | null | undefined, env: PayEnv): string | null {
  const raw = env === "live" ? row?.dodo_product_live : row?.dodo_product_test;
  const clean = typeof raw === "string" ? raw.trim() : "";
  return clean ? clean : null;
}

/** Dodo's own name for a payment mode: "sandbox" is Dodo's test mode. */
export function modeName(env: PayEnv): "test" | "live" {
  return env === "live" ? "live" : "test";
}

/** "15.00 USD" from cents. */
export function amountWords(cents: number, currency: string): string {
  return `${(Number(cents) / 100).toFixed(2)} ${String(currency).toUpperCase()}`;
}

/** The column that holds the product id for this payment mode. */
export function productColumn(env: PayEnv): "dodo_product_test" | "dodo_product_live" {
  return env === "live" ? "dodo_product_live" : "dodo_product_test";
}

type PricedPlan = {
  price_cents?: unknown;
  currency?: unknown;
  billing_months?: unknown;
};

function billingMonths(plan: PricedPlan): number {
  const months = Number(plan?.billing_months);
  return Number.isInteger(months) && months >= 1 && months <= 12 ? months : 3;
}

/**
 * The recurring price Dodo keeps on a plan's product: the plan's price every 1, 3, 7 or 12 months
 * (a year as a year). The subscription runs until it is cancelled; Dodo needs a total length, so it
 * is set far ahead (20 years, as Dodo's own example does). Tax is added on top of the price.
 */
export function recurringPrice(plan: PricedPlan) {
  const months = billingMonths(plan);
  const yearly = months === 12;
  return {
    type: "recurring_price" as const,
    price: Math.max(0, Math.round(Number(plan?.price_cents ?? 0))),
    currency: String(plan?.currency ?? "USD").toUpperCase(),
    discount: 0,
    purchasing_power_parity: false,
    tax_inclusive: false,
    payment_frequency_count: yearly ? 1 : months,
    payment_frequency_interval: yearly ? ("Year" as const) : ("Month" as const),
    subscription_period_count: 20,
    subscription_period_interval: "Year" as const,
  };
}

/** The one-time price of one step of an Emith top-up. */
export function oneTimePrice(pack: { price_cents?: unknown; currency?: unknown }) {
  return {
    type: "one_time_price" as const,
    price: Math.max(0, Math.round(Number(pack?.price_cents ?? 0))),
    currency: String(pack?.currency ?? "USD").toUpperCase(),
    discount: 0,
    purchasing_power_parity: false,
    tax_inclusive: false,
  };
}

/** Whether a product read back from Dodo still has the price and period the website shows. */
export function priceMatches(
  product: { price?: Record<string, unknown> | null } | null | undefined,
  wanted: ReturnType<typeof recurringPrice> | ReturnType<typeof oneTimePrice>,
): boolean {
  const p = product?.price;
  if (!p || p.type !== wanted.type) return false;
  if (Number(p.price) !== wanted.price) return false;
  if (String(p.currency ?? "").toUpperCase() !== wanted.currency) return false;
  if (wanted.type === "recurring_price") {
    return (
      Number(p.payment_frequency_count) === wanted.payment_frequency_count &&
      p.payment_frequency_interval === wanted.payment_frequency_interval
    );
  }
  return true;
}

/**
 * Dodo's subscription status in the words the rest of the site already uses: "active" (and
 * "trialing") count toward a plan, "past_due" keeps access while Dodo retries the card, "canceled"
 * ends it. Null for a status that changes nothing here ("pending" before the first payment).
 */
export function statusFromDodo(status: unknown): string | null {
  switch (String(status ?? "")) {
    case "active":
      return "active";
    case "on_hold":
    case "past_due":
      return "past_due";
    case "paused":
      return "paused";
    case "cancelled":
    case "expired":
    case "failed":
      return "canceled";
    default:
      return null;
  }
}

/** A short, safe metadata value (Dodo allows 500 characters; we send ids and slugs only). */
export function metaString(value: unknown): string | null {
  return typeof value === "string" && value.trim() && value.length <= 200 ? value.trim() : null;
}

/** One row of the in-app billing history, read from a Dodo payment. */
export type BillingInvoice = {
  id: string;
  /** ISO date the payment was made. */
  date: string | null;
  status: "paid" | "billed" | "past_due" | "refunded" | "other";
  /** Amount in minor units (cents), as Dodo reports it. */
  totalCents: number;
  currency: string;
  invoiceNumber: string | null;
  description: string;
};

/** Maps a Dodo payment (list API shape) to a billing-history row; null when unusable. */
export function invoiceFromPayment(payment: unknown): BillingInvoice | null {
  const p = payment as Record<string, unknown> | null | undefined;
  if (!p || typeof p.payment_id !== "string" || !p.payment_id) return null;
  const total = Number(p.total_amount ?? 0);
  const refunded = p.refund_status === "full" || p.refund_status === "partial";
  const status: BillingInvoice["status"] = refunded
    ? "refunded"
    : p.status === "succeeded"
      ? "paid"
      : "other";
  return {
    id: p.payment_id,
    date: typeof p.created_at === "string" ? p.created_at : null,
    status,
    totalCents: Number.isFinite(total) ? total : 0,
    currency: String(p.currency ?? "USD").toUpperCase(),
    invoiceNumber: typeof p.invoice_id === "string" ? p.invoice_id : null,
    description:
      typeof p.subscription_id === "string" && p.subscription_id
        ? "Uzywa subscription"
        : "Uzywa purchase",
  };
}

/** Only payments that charged money belong in the billing history (newest first). */
export function billingHistory(list: unknown): BillingInvoice[] {
  if (!Array.isArray(list)) return [];
  return list
    .map(invoiceFromPayment)
    .filter((row): row is BillingInvoice => !!row && row.status !== "other" && row.totalCents > 0)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

/** "$23.00" from cents. */
export function money(cents: number, currency = "USD"): string {
  const sym = SYMBOL[currency] ?? `${currency} `;
  const amount = cents / 100;
  return `${amount < 0 ? "−" : ""}${sym}${Math.abs(amount).toFixed(2)}`;
}

// ------------------------------------------------------------------ webhooks

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes: ArrayBuffer): string {
  let bin = "";
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i++) bin += String.fromCharCode(view[i]);
  return btoa(bin);
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Five minutes either way, as the Standard Webhooks libraries allow. */
export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

/**
 * Checks a Dodo webhook the Standard Webhooks way: HMAC-SHA256 over "id.timestamp.body" with the
 * endpoint's key ("whsec_" + base64), compared with each "v1,<base64>" in webhook-signature, and a
 * timestamp no more than five minutes away. The raw body must be the exact text Dodo sent.
 */
export async function verifyStandardWebhook(
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  rawBody: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) return false;
  let keyBytes: Uint8Array;
  try {
    keyBytes = base64ToBytes(secret.startsWith("whsec_") ? secret.slice(6) : secret);
  } catch {
    return false;
  }
  if (keyBytes.length === 0) return false;
  // A plain ArrayBuffer copy: Web Crypto's types do not take every Uint8Array.
  const raw = keyBytes.buffer.slice(
    keyBytes.byteOffset,
    keyBytes.byteOffset + keyBytes.byteLength,
  ) as ArrayBuffer;
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`),
  );
  const expected = bytesToBase64(mac);
  return signature
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .some((part) => sameText(part.slice(3), expected));
}
