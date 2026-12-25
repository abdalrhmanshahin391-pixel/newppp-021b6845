// The usage card in the top bar (CreditsMeter, Dec 2026): what the chip says, how full each meter
// is and the one line about what the plan includes. Pure, so node tests it (usage-card.test.ts).
import { planBillingMonths } from "./plan-billing.ts";

export type Lang = "en" | "ar";

/** A meter's state: plenty left, a fifth or less left, or nothing left. */
export type MeterLevel = "ok" | "low" | "out";

/** At or below this share left a meter warns (the same share as the Emith requests). */
export const LOW_SHARE = 0.2;

/** How full a meter is (0 to 1) and its level; `total` 0 or less reads as empty. */
export function meter(left: number, total: number): { share: number; level: MeterLevel } {
  if (!(total > 0)) return { share: 0, level: "out" };
  const share = Math.max(0, Math.min(1, left / total));
  return { share, level: left <= 0 ? "out" : share <= LOW_SHARE ? "low" : "ok" };
}

const n = (value: number, lang: Lang) => value.toLocaleString(lang === "ar" ? "ar-JO" : "en-US");

/** Call time as a person says it: "28 min", "1 h 05 min", "0 min" (whole minutes, rounded down). */
export function timeWords(seconds: number, lang: Lang = "en"): string {
  const total = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (lang === "ar") {
    if (h === 0) return `${n(m, lang)} د`;
    return m ? `${n(h, lang)} س ${n(m, lang)} د` : `${n(h, lang)} س`;
  }
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

/** How often an allowance comes back: " a day", " a month", or nothing for a lifetime one. */
export function perWords(period: string | null | undefined, lang: Lang = "en"): string {
  if (period === "lifetime") return "";
  if (lang === "ar") return period === "daily" ? " باليوم" : " بالشهر";
  return period === "daily" ? " a day" : " a month";
}

/** A plan's call time allowance as words: "30 min a day", "2 h a month". */
export function allowanceWords(
  seconds: number,
  period: string | null | undefined,
  lang: Lang = "en",
): string {
  const time = timeWords(seconds, lang);
  if (lang === "ar")
    return period === "daily" ? `${time} باليوم` : period === "lifetime" ? time : `${time} بالشهر`;
  return period === "daily" ? `${time} a day` : period === "lifetime" ? time : `${time} a month`;
}

export type ChipFacts = {
  loading: boolean;
  admin: boolean;
  /** Call time left in seconds (null: unlimited); undefined while unknown. */
  callSeconds: number | null | undefined;
  /** The plan has call time (limitSeconds above 0). */
  hasCalls: boolean;
  /** Emith requests left (own and bought); null: no cap; undefined while unknown. */
  emithLeft: number | null | undefined;
  emithLevel: MeterLevel;
  callLevel: MeterLevel;
};

/**
 * What the top bar's chip shows, never a bare dash: the call time left when the plan has calls,
 * else the Emith requests left, else the word "Plan" (the card says the rest).
 */
export function chipView(
  facts: ChipFacts,
  lang: Lang = "en",
): { icon: "clock" | "emith"; text: string; level: MeterLevel } {
  // An admin has no limits, except in their test of 500 requests: then the chip counts them.
  if (facts.admin)
    return typeof facts.emithLeft === "number"
      ? { icon: "emith", text: n(facts.emithLeft, lang), level: facts.emithLevel }
      : { icon: "clock", text: "∞", level: "ok" };
  if (facts.hasCalls && facts.callSeconds !== undefined) {
    if (facts.callSeconds === null) return { icon: "clock", text: "∞", level: "ok" };
    return { icon: "clock", text: timeWords(facts.callSeconds, lang), level: facts.callLevel };
  }
  if (facts.emithLeft !== undefined && facts.emithLeft !== null)
    return { icon: "emith", text: n(facts.emithLeft, lang), level: facts.emithLevel };
  if (facts.loading) return { icon: "clock", text: "…", level: "ok" };
  return { icon: "emith", text: lang === "ar" ? "خطتي" : "Plan", level: "ok" };
}

/** What an answer took, from thousandths of a request: "0.406", "3.675", "0". */
export function requestsWords(milli: number, lang: Lang = "en"): string {
  return (Math.max(0, milli) / 1000).toLocaleString(lang === "ar" ? "ar-JO" : "en-US", {
    maximumFractionDigits: 3,
  });
}

/** A small real cost in dollars: "$0.00041", "$0.013", "$1.20" (Western digits everywhere). */
export function costWords(usd: number): string {
  if (!(usd > 0)) return "$0";
  return `$${usd.toFixed(usd >= 1 ? 2 : usd >= 0.01 ? 3 : 5)}`;
}

type PriceLike = {
  price_cents?: number | null;
  currency?: string | null;
  billing_kind?: string | null;
  billing_months?: number | null;
  published?: boolean | null;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

/** "$17", "$16.50": the pricing page's money format. */
export function money(cents: number, currency = "USD"): string {
  const sym = SYMBOL[currency] ?? `${currency} `;
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** The cheapest paid, published plan that renews every month, as money ("$17"), or null. */
export function startingPrice(plans: readonly PriceLike[] | null | undefined): string | null {
  let best: PriceLike | null = null;
  for (const plan of plans ?? []) {
    const cents = Number(plan.price_cents) || 0;
    if (cents <= 0 || plan.published === false) continue;
    if ((plan.billing_kind ?? "monthly") !== "monthly") continue;
    if (planBillingMonths(plan) !== 1) continue;
    if (!best || cents < (Number(best.price_cents) || 0)) best = plan;
  }
  return best ? money(Number(best.price_cents), best.currency ?? "USD") : null;
}
