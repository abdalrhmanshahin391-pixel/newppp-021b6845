// "Plans from $X a month" for the subscribers note (ServiceLock): the cheapest published plan that
// renews every month. Pure, so node tests it; the note leaves the price out when nothing fits.
import { planBillingMonths } from "./plan-billing.ts";

type PlanLike = {
  price_cents?: number | null;
  currency?: string | null;
  billing_kind?: string | null;
  billing_months?: number | null;
  published?: boolean | null;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

/** The same money format as the pricing page: "$17", "$16.50". */
export function formatPlanMoney(cents: number, currency = "USD"): string {
  const sym = SYMBOL[currency] ?? `${currency} `;
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** The lowest monthly price among the paid, published, monthly plans, or null. */
export function lowestMonthlyPrice(plans: readonly PlanLike[] | null | undefined): string | null {
  let best: PlanLike | null = null;
  for (const plan of plans ?? []) {
    const cents = Number(plan.price_cents) || 0;
    if (cents <= 0 || plan.published === false) continue;
    if ((plan.billing_kind ?? "monthly") !== "monthly") continue;
    if (planBillingMonths(plan) !== 1) continue;
    if (!best || cents < (Number(best.price_cents) || 0)) best = plan;
  }
  return best ? formatPlanMoney(Number(best.price_cents), best.currency ?? "USD") : null;
}
