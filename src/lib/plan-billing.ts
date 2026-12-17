/**
 * How often a plan's subscription renews, from `plans.billing_months`: Uzywa every month, the
 * older plans every 3 months (the column's default), and the plans without voice every 3, 7 or 12
 * months (0045_no_voice_term_plans.sql). Pure, so the pricing page, the checkout and the Paddle
 * catalog sync in Admin > Uzywa Prices read it the same way.
 */
export function planBillingMonths(plan: unknown): number {
  const months = Number((plan as { billing_months?: unknown } | null)?.billing_months);
  return Number.isInteger(months) && months >= 1 && months <= 12 ? months : 3;
}

/** The price's period after the amount: "/month", "/3 months" or "/year". */
export function periodSuffix(plan: unknown): string {
  const months = planBillingMonths(plan);
  return months === 1 ? "/month" : months === 12 ? "/year" : `/${months} months`;
}

/** The checkout's words for the period: "per month", "for 3 months", "for a year". */
export function periodWords(plan: unknown): { charge: string; renews: string } {
  const months = planBillingMonths(plan);
  if (months === 1) return { charge: "per month", renews: "every month" };
  if (months === 12) return { charge: "for a year", renews: "every year" };
  return { charge: `for ${months} months`, renews: `every ${months} months` };
}

/** The period's name, as in "a 3-month subscription": "monthly", "3-month", "yearly". */
export function periodName(plan: unknown): string {
  const months = planBillingMonths(plan);
  return months === 1 ? "monthly" : months === 12 ? "yearly" : `${months}-month`;
}

/** The renewal period sent to Paddle (and Dodo): a year as a year, anything else in months. */
export function billingCycle(plan: unknown): { interval: "month" | "year"; frequency: number } {
  const months = planBillingMonths(plan);
  return months === 12
    ? { interval: "year", frequency: 1 }
    : { interval: "month", frequency: months };
}

/**
 * A paid plan without voice that is paid for a stretch of months (3, 7, a year): no call time and
 * a period longer than a month. The pricing page shows these in a row of their own.
 */
export function isTermPlanWithoutVoice(plan: unknown): boolean {
  const p = plan as { free_talk_seconds?: unknown; price_cents?: unknown } | null;
  return (
    Number(p?.free_talk_seconds ?? 0) === 0 &&
    Number(p?.price_cents ?? 0) > 0 &&
    planBillingMonths(plan) > 1
  );
}
