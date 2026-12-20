// Call time top-ups (20261219210000_call_time_top_up.sql): extra hours of calls with Uzywa, bought
// on top of a plan, like the Emith top-up. One hour for $3 a step, up to `max_quantity` steps in one
// payment, as often as the learner likes. Only learners whose paid plan has calls may buy them
// (not Books Reader, not Uzywa Lite, not the free plan). Bought time is used after the plan's own
// time runs out and never expires. Pure parts, tested with node (call-time-packs.test.ts).

export type CallTimePack = {
  slug: string;
  name: string;
  /** Call time in one step, in seconds (3600: one hour). */
  seconds: number;
  price_cents: number;
  currency: string;
  /** The most steps in one payment (call_time_packs.max_quantity). */
  max_quantity?: number | null;
};

/** Whether the signed-in learner may buy call time, and how much bought time they have left. */
export type CallTimeAccess = {
  canBuy: boolean;
  /** Bought seconds left right now (not counting a call that is open). */
  boughtSeconds: number;
};

/** The call time sold on the pricing page: the first active one with time and a price. */
export function mainCallTimePack(packs: CallTimePack[] | undefined): CallTimePack | null {
  return packs?.find((p) => p.seconds > 0 && p.price_cents > 0) ?? null;
}

/** What `steps` steps of the pack add and cost. */
export function timeStepsTotal(
  pack: Pick<CallTimePack, "seconds" | "price_cents" | "currency">,
  steps: number,
): { seconds: number; price_cents: number; currency: string } {
  return {
    seconds: pack.seconds * steps,
    price_cents: pack.price_cents * steps,
    currency: pack.currency,
  };
}

/** "1 hour", "3 hours", "30 minutes", "1 hour 30 min". */
export function hoursWords(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} ${m === 1 ? "minute" : "minutes"}`;
  const hours = `${h.toLocaleString("en-US")} ${h === 1 ? "hour" : "hours"}`;
  return m ? `${hours} ${m} min` : hours;
}

/** Whole hours as a number for the big figure ("3"), with one decimal when needed ("1.5"). */
export function hoursFigure(seconds: number): string {
  const h = Math.max(0, seconds) / 3600;
  return Number.isInteger(h) ? h.toLocaleString("en-US") : h.toFixed(1);
}

/** Where call time is bought: `/checkout?time=…`, with `&qty=…` past one step. */
export function timeTopUpHref(pack: Pick<CallTimePack, "slug">, steps = 1): string {
  const base = `/checkout?time=${encodeURIComponent(pack.slug)}`;
  return steps > 1 ? `${base}&qty=${Math.floor(steps)}` : base;
}

/**
 * A plan that may buy call time: paid for, with calls, and not Books Reader (the same rule as the
 * database's call_time_plan_ok). Used only to choose the pricing page's words; the server decides.
 */
export function planHasCallTime(
  plan:
    | {
        slug?: string | null;
        free_talk_seconds?: number | null;
        price_cents?: number | null;
        yearly_cents?: number | null;
        once_cents?: number | null;
      }
    | null
    | undefined,
): boolean {
  if (!plan || plan.slug === "books_reader") return false;
  if (!((plan.free_talk_seconds ?? 0) > 0)) return false;
  return (plan.price_cents ?? 0) > 0 || (plan.yearly_cents ?? 0) > 0 || (plan.once_cents ?? 0) > 0;
}
