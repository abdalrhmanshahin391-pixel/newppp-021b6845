// Who may use the services. Since Dec 28 2026 (owner's rule, 20261228010000): everyone signed in.
// Nobody is stopped for having no plan; what stops is what is used up, each for itself: call
// minutes stop calls and spoken whiteboards, Emith requests stop Emith's written answers. The free
// plan gives 10 minutes and 15 requests, once per account.
//
// That opening is a setting of the free plan (plans.services_open). Switched off, the older rule of
// Dec 18 is back: a learner without a subscription sees every service but opens none of them.
//
// "Subscribed" is the same proof the plan allowances use (quota_plan_slug(): a live paid
// subscription, a one-time purchase or an admin grant of a paid plan), or a special offer an admin
// handed out that is still running. Kept free of React, server-only and alias imports, so node can
// test it and the browser, the app server and the SQL rule (service_access) agree.

/** The code a refused request carries, so the page can show the plans instead of an error. */
export const SERVICE_LOCKED_CODE = "subscription_required";

/** What a refused request says when it does reach the learner. */
export const SERVICE_LOCKED_TEXT =
  "subscription_required: هاي الخدمة للمشتركين. اشترك من صفحة الأسعار وبتنفتح إلك كل الخدمات. (This is for subscribers. Subscribe on the Plans page to open every service.)";

export function isServiceLockedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.includes(SERVICE_LOCKED_CODE);
}

type PlanFacts =
  | {
      /** An account on this plan opens every service (missing before 20261228010000: no). */
      services_open?: boolean | null;
      price_cents?: number | null;
      yearly_cents?: number | null;
      once_cents?: number | null;
    }
  | null
  | undefined;

/** A plan that is paid for (price, yearly price or one-time price above zero). */
export function planIsPaid(plan: PlanFacts): boolean {
  if (!plan) return false;
  return (
    (Number(plan.price_cents) || 0) > 0 ||
    (Number(plan.yearly_cents) || 0) > 0 ||
    (Number(plan.once_cents) || 0) > 0
  );
}

export type ServiceAccess = {
  /** May use the services. */
  access: boolean;
  admin: boolean;
  /** On a paid plan that is proven (or a running special offer); null when that was not read. */
  paid: boolean | null;
};

export function serviceAccessOf(facts: {
  admin: boolean;
  provenPlan: PlanFacts;
  runningOffer: boolean;
}): ServiceAccess {
  const paid = planIsPaid(facts.provenPlan) || facts.runningOffer;
  const open = facts.provenPlan?.services_open === true;
  return { access: facts.admin || paid || open, admin: facts.admin, paid };
}

/**
 * The pages that ARE a service: opening one is using it. The pages that only show what there is
 * stay open to everyone signed in: the learning home (/learn), the lesson path (/rita-lessons), the
 * library (/books), the games list (/games), plans, settings and the rest of the site.
 */
const LOCKED_PREFIXES = [
  "/rita-conversations",
  "/rita-live",
  "/rita-study",
  "/path-words/",
  "/path-quiz/",
  "/path-clips/",
  "/books/",
  "/wordcraft",
  "/repeat",
  "/shadowing",
  "/study",
  "/share",
  "/spaces",
  "/join/",
] as const;

/** Whether this address opens a service (and so needs access to the services). */
export function isServicePath(pathname: string): boolean {
  const path = (pathname || "/").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return LOCKED_PREFIXES.some((prefix) => {
    if (prefix.endsWith("/")) return path.startsWith(prefix) && path.length > prefix.length;
    return path === prefix || path.startsWith(`${prefix}/`);
  });
}
