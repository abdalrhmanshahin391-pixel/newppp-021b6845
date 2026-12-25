// Emith top-ups: Emith requests bought on top of a plan's monthly ones. They never expire and are
// used after the month's own. Only subscribers buy them. Since 20261224110000_emith_top_up_packs.sql
// there are four packs (250 for $2, 500 for $3, 1,000 for $5, 2,000 for $8): one purchase is one
// pack, 2,000 requests at most, and a learner may buy again as often as they like. Prices always come
// from the table, never from here. Pure parts, tested with node (emith-packs.test.ts).

export type EmithPack = {
  slug: string;
  name: string;
  requests: number;
  price_cents: number;
  currency: string;
  /** The most of this pack in one payment (emith_packs.max_quantity; 1 for today's packs). */
  max_quantity?: number | null;
};

/** The most Emith requests one purchase may add. The next purchase may add as many again. */
export const EMITH_MAX_PER_PURCHASE = 2000;

/** Steps in one payment when a top-up does not say (extra call time is still sold in steps). */
export const TOP_UP_MAX_STEPS = 20;

/** Who may buy a top-up: a learner on a paid plan (or an admin). */
export type EmithTopUpAccess = {
  canBuy: boolean;
  /** Bought requests left right now. */
  bought: number;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

/** "$3", "$2.50". */
export function packPrice(pack: Pick<EmithPack, "price_cents" | "currency">): string {
  const sym = SYMBOL[pack.currency] ?? `${pack.currency} `;
  const cents = Math.max(0, Math.round(pack.price_cents));
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** The packs a learner can pick, smallest first (nothing without a price or over the limit). */
export function packsOnSale(packs: EmithPack[] | undefined): EmithPack[] {
  return (packs ?? [])
    .filter((p) => p.requests > 0 && p.price_cents > 0 && p.requests <= EMITH_MAX_PER_PURCHASE)
    .sort((a, b) => a.requests - b.requests);
}

/** The smallest pack on sale: what a top-up button starts from. */
export function mainPack(packs: EmithPack[] | undefined): EmithPack | null {
  return packsOnSale(packs)[0] ?? null;
}

/**
 * The pack a checkout address asks for. An address that names no pack on sale (an old link to 250
 * requests a step, `?pack=emith_250&qty=4`, or "any pack") starts on the biggest one that gives no
 * more than it asked for; the learner sees all of them there and picks.
 */
export function askedPack(
  packs: EmithPack[] | undefined,
  slug: string,
  qty: unknown = 1,
): EmithPack | null {
  const sale = packsOnSale(packs);
  const named = sale.find((p) => p.slug === slug);
  if (named) return named;
  const wanted = 250 * Math.max(1, Math.floor(Number(qty)) || 1);
  return sale.filter((p) => p.requests <= wanted).at(-1) ?? sale[0] ?? null;
}

/** What a pack saves against buying the smallest one again and again, in cents (0: nothing). */
export function packSaving(pack: EmithPack, packs: EmithPack[] | undefined): number {
  const small = mainPack(packs);
  if (!small || small.currency !== pack.currency) return 0;
  const alone = (pack.requests / small.requests) * small.price_cents;
  return Math.max(0, Math.floor(alone - pack.price_cents));
}

/** "250 for $2, 500 for $3, 1,000 for $5 or 2,000 for $8". */
export function packsInWords(packs: EmithPack[] | undefined): string {
  const each = packsOnSale(packs).map(
    (p) => `${p.requests.toLocaleString("en-US")} for ${packPrice(p)}`,
  );
  return each.length > 1 ? `${each.slice(0, -1).join(", ")} or ${each.at(-1)}` : (each[0] ?? "");
}

/** How many of a pack one payment may hold: its own most, and never over 2,000 requests. */
export function mostInOnePurchase(pack: Pick<EmithPack, "requests" | "max_quantity">): number {
  return Math.min(maxSteps(pack), Math.floor(EMITH_MAX_PER_PURCHASE / Math.max(1, pack.requests)));
}

/** The most steps one payment may buy (1 to 100). */
export function maxSteps(pack: Pick<EmithPack, "max_quantity">): number {
  const n = Math.floor(Number(pack.max_quantity ?? TOP_UP_MAX_STEPS));
  return Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : TOP_UP_MAX_STEPS;
}

/** A step count kept inside 1..maxSteps (anything unreadable is one step). */
export function clampSteps(pack: Pick<EmithPack, "max_quantity">, steps: unknown): number {
  const n = Math.floor(Number(steps));
  return Number.isFinite(n) ? Math.min(maxSteps(pack), Math.max(1, n)) : 1;
}

/** Where a pack is bought: `/checkout?pack=…`. */
export function topUpHref(pack: Pick<EmithPack, "slug">): string {
  return `/checkout?pack=${encodeURIComponent(pack.slug)}`;
}

/** The checkout with every pack to pick from, for a button that knows none (a toast). */
export const EMITH_TOP_UP_HREF = "/checkout?pack=emith";

/** A plan that is paid for (price, yearly price or one-time price above zero). */
export function isPaidPlan(
  plan:
    | { price_cents?: number | null; yearly_cents?: number | null; once_cents?: number | null }
    | null
    | undefined,
): boolean {
  if (!plan) return false;
  return (plan.price_cents ?? 0) > 0 || (plan.yearly_cents ?? 0) > 0 || (plan.once_cents ?? 0) > 0;
}
