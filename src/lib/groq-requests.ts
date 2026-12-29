/** What the learner has left of this month's Emith (Groq) requests (groq_request_status()). */
export type GroqRequestStatus = {
  unlimited: boolean;
  /** The plan the allowance comes from ("admin" for admins). */
  plan?: string;
  used: number | null;
  /** The same in thousandths of a request. */
  usedMilli?: number | null;
  /** null: no cap. */
  limit: number | null;
  /** Left of this month's own requests. */
  left: number | null;
  /** The same in thousandths of a request. */
  leftMilli?: number | null;
  /**
   * Bought requests left (top-ups, 20261204100000_emith_topups_board_requests.sql): they never
   * expire and are used after the month's own. Missing before that file is applied.
   */
  bought?: number | null;
  /** "YYYY-MM", Amman time; "lifetime" for requests given once per account (the free plan's). */
  period: string;
  resetsAt: string | null;
  /**
   * Only in an admin's test of 500 requests (20261224100000_emith_admin_test.sql): the run so far.
   * `unlimited` is false then and `plan` stays "admin". The site counts finished answers only
   * (finishedTestStatus), so used and left match the answers beside them at any moment.
   */
  test?: EmithTestReport | null;
};

/** An admin's test so far: its finished answers. */
export type EmithTestReport = {
  /** Answers that arrived. */
  answers: number;
  /** What the model really cost in this run, in dollars (failed answers too). */
  costUsd: number;
  /** The last finished answer; null before the first. */
  last: {
    tool: string;
    /** false: it failed, so nothing was taken. */
    delivered: boolean;
    /** What it took, in thousandths of a request. */
    takenMilli: number;
    costUsd: number | null;
    at: string | null;
  } | null;
};

/** The account is an admin's: without a limit, or in a test of 500 requests. */
export function isAdminStatus(
  status: { unlimited?: unknown; plan?: unknown } | null | undefined,
): boolean {
  return Boolean(status?.unlimited) || status?.plan === "admin";
}

/** What the learner reads when a request is turned away because their requests are used up. */
export const GROQ_REQUESTS_USED_TEXT =
  "خلصت طلبات Emith تبعتك. اشحن طلبات من صفحة الأسعار، أو استنى أول الشهر.";

/** The same for the free plan's requests, given once: they do not come back, and a plan has more. */
export const FREE_REQUESTS_USED_TEXT =
  "خلصت طلبات Emith المجانية تبعتك. اختار خطة من صفحة الأسعار وكمّل. (Your free Emith requests are used up. Pick a plan on the pricing page to carry on.)";

/** The period of requests that are given once per account (plans.emith_period = 'lifetime'). */
export const ONCE = "lifetime";

/** Requests given once per account: nothing comes back on the 1st. */
export function givenOnce(status: { period?: string } | null | undefined): boolean {
  return status?.period === ONCE;
}

/**
 * The text for a refusal of the counter ('groq_requests_used'); its detail names the period the
 * requests were counted in.
 */
export function usedUpText(error: unknown): string {
  const detail = (error as { details?: unknown } | null)?.details;
  return detail === ONCE ? FREE_REQUESTS_USED_TEXT : GROQ_REQUESTS_USED_TEXT;
}

/** What a board in a call took before boards were counted by their tokens (the fallback until the
 * database file 20261219140000_emith_token_metering.sql is applied). */
export const EMITH_BOARD_REQUESTS = 5;

/** At or below this share of the month's requests (bought ones counted) the number warns. */
export const GROQ_LOW_SHARE = 0.2;

/** Bought requests left; 0 when there are none or the status does not say. */
export function boughtLeft(status: GroqRequestStatus | undefined): number {
  return Math.max(0, Number(status?.bought ?? 0) || 0);
}

/** Everything the learner can still use: this month's own and bought ones. null: no cap. */
export function totalLeft(status: GroqRequestStatus | undefined): number | null {
  if (!status || status.unlimited || status.limit === null || status.left === null) return null;
  return Math.max(0, status.left) + boughtLeft(status);
}

export function groqRequestLevel(status: GroqRequestStatus | undefined): "ok" | "low" | "out" {
  const left = totalLeft(status);
  if (left === null || !status || status.limit === null) return "ok";
  if (left <= 0) return "out";
  return left / Math.max(1, status.limit) <= GROQ_LOW_SHARE ? "low" : "ok";
}
