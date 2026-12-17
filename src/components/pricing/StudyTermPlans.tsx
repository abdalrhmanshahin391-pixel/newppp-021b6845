// The plans without voice on the pricing page (Dec 2026): lessons, books and Emith in writing,
// paid for 3 months, 7 months or a year. They sit in a row of their own under the Uzywa plans,
// in the same cards (24px corners, 16px figure tiles, the pill), so the row of plans with calls
// keeps its five columns and its table. Every figure comes from the plan in the admin.
import { Check, Minus } from "lucide-react";
import { periodSuffix, planBillingMonths } from "@/lib/plan-billing";

type StudyTermPlan = {
  slug: string;
  name: string;
  tagline: string;
  price_cents: number;
  currency?: string;
  billing_months?: number;
  max_groq_requests?: number | null;
  cta_label?: string | null;
  highlight?: boolean;
};

const INCLUDED = [
  "Path lessons and exercises",
  "Books, with Emith beside every page",
  "Whiteboard explanations, in writing",
  "Flashcards, quizzes and word games",
];

const NOT_INCLUDED = [
  "No calls: free conversation and lessons by voice",
  "No voice on the whiteboard",
];

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

function money(cents: number, currency = "USD") {
  const sym = SYMBOL[currency] ?? `${currency} `;
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** What the plan comes to in a month, rounded to the cent: "$8.33 a month". */
function perMonth(plan: Pick<StudyTermPlan, "price_cents" | "currency" | "billing_months">) {
  const cents = Math.round(plan.price_cents / planBillingMonths(plan));
  const sym = SYMBOL[plan.currency ?? "USD"] ?? `${plan.currency} `;
  return `${sym}${(cents / 100).toFixed(2)} a month`;
}

export function StudyTermPlans({
  plans,
  mySlug,
  onBuy,
}: {
  plans: StudyTermPlan[];
  mySlug?: string | null;
  onBuy: (plan: StudyTermPlan) => void;
}) {
  if (plans.length === 0) return null;
  const sorted = [...plans].sort((a, b) => planBillingMonths(a) - planBillingMonths(b));
  return (
    <section aria-labelledby="study-terms-title" className="mt-12 md:mt-16">
      <h2
        id="study-terms-title"
        className="text-[28px] font-[450] leading-[1.06] tracking-[-0.035em] md:text-[34px]"
      >
        Lessons and books, no calls
      </h2>
      <p className="mt-3 max-w-xl text-[14.5px] leading-[1.5] text-white/45">
        Everything in writing, for less: lessons, books and Emith. Pay for 3 months, 7 months or a
        year; it renews at the end unless you cancel.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {sorted.map((p) => {
          const mine = mySlug === p.slug;
          const requests =
            p.max_groq_requests === null || p.max_groq_requests === undefined
              ? "Unlimited"
              : p.max_groq_requests.toLocaleString("en-US");
          return (
            <article
              key={p.slug}
              className="pr-plan relative flex flex-col overflow-hidden rounded-[24px] p-7"
              data-popular={p.highlight ? "true" : undefined}
              data-mine={mine ? "true" : undefined}
            >
              <div className="flex min-h-[26px] items-center justify-between gap-3">
                <h3 className="text-[17px] font-medium leading-[1.5] tracking-[-0.01em]">
                  {p.name}
                </h3>
                {mine && (
                  <span className="rounded-full bg-white/[0.1] px-2.5 py-0.5 text-[12.5px] font-medium leading-[18.75px] text-white/80">
                    Your plan
                  </span>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[40px] font-[450] leading-[1.4] tracking-[-0.04em]">
                  {money(p.price_cents, p.currency)}
                </span>
                <span className="text-[15px] leading-[1.5] text-white/40">{periodSuffix(p)}</span>
              </div>
              <p className="text-[13.5px] leading-[1.5] text-white/55">{perMonth(p)}</p>
              <p className="mt-1 text-[14px] leading-[1.5] text-white/45">{p.tagline}</p>

              <dl className="mt-6 grid gap-2">
                <div className="pr-tile rounded-[16px] px-4 py-3">
                  <dt className="sr-only">Emith requests</dt>
                  <dd>
                    <span className="block text-[22px] font-[450] leading-[1.3] tabular-nums tracking-[-0.02em]">
                      {requests}
                    </span>
                    <span className="text-[13px] leading-[1.4] text-white/55">
                      Emith requests a month
                    </span>
                  </dd>
                </div>
              </dl>

              <ul className="mt-6 grid gap-2.5">
                {INCLUDED.map((text) => (
                  <li
                    key={text}
                    className="flex items-start gap-3 text-[14px] leading-[1.5] text-white/85"
                  >
                    <Check
                      size={15}
                      strokeWidth={2}
                      className="pr-check mt-[3px] shrink-0"
                      aria-hidden
                    />
                    {text}
                  </li>
                ))}
              </ul>
              <ul className="mb-8 mt-3 grid gap-2.5">
                {NOT_INCLUDED.map((text) => (
                  <li
                    key={text}
                    className="flex items-start gap-3 text-[14px] leading-[1.5] text-white/45"
                  >
                    <Minus size={15} strokeWidth={2} className="mt-[3px] shrink-0" aria-hidden />
                    {text}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => onBuy(p)}
                className="mt-auto h-12 rounded-full bg-[var(--pro-ink)] text-[14.5px] font-medium text-[var(--pro-page)] transition-transform duration-150 active:scale-[0.98]"
              >
                {p.cta_label ||
                  `Get ${planBillingMonths(p) === 12 ? "a year" : `${planBillingMonths(p)} months`}`}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
