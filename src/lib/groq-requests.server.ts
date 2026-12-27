/**
 * Emith (Groq) requests a month, by plan (20261128020000_groq_voice_plan_quotas.sql). Every written
 * answer from Uzywa's model counts once: a book explanation or translation, an exercise check, a
 * word game round, a whiteboard step. Voice calls are counted in minutes; only a board Uzywa writes
 * in a call takes requests, charged by the voice worker (emith_board_take). Take one right before
 * the model is asked, with the learner's own Supabase client. When the month's own run out, bought
 * requests (top-ups, 20261204100000_emith_topups_board_requests.sql) are used.
 *
 * The counter is the gate: when it cannot be reached (after one retry) the request does not go
 * ahead, so no answer is ever given uncounted. Admins are never held back, even then.
 */

export { GROQ_REQUESTS_USED_TEXT } from "./groq-requests.ts";
import { GROQ_REQUESTS_USED_TEXT, type GroqRequestStatus } from "./groq-requests.ts";

export const GROQ_REQUESTS_UNAVAILABLE_TEXT = "ما قدرنا نحسب طلبك هلأ. جرّب كمان شوي.";

/**
 * Too many requests in a short time (15 a minute, 250 an hour; see
 * 20261130090000_emith_rate_limit_own_budget.sql). Not counted against the month.
 */
export function groqSlowDownText(waitSeconds: number): string {
  const s = Math.max(1, Math.ceil(Number.isFinite(waitSeconds) ? waitSeconds : 60));
  if (s < 60) return `طلبات كثير بوقت قصير. استنى ${s} ثانية وجرّب كمان مرة.`;
  const m = Math.ceil(s / 60);
  return `طلبات كثير بوقت قصير. استنى ${m === 1 ? "دقيقة" : `${m} دقيقة`} وجرّب كمان مرة.`;
}

type RpcClient = {
  rpc: (name: string, args?: Record<string, unknown>) => PromiseLike<{ error: unknown }>;
  // The learner's own client can read the learner's own roles (as the site does at sign-in).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from?: (table: string) => any;
};

/** Whether the learner is an admin, read with their own client (no server-only imports here). */
export async function isAdminLearner(supabase: RpcClient, userId: string): Promise<boolean> {
  try {
    if (!supabase.from) return false;
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    return !!data;
  } catch {
    return false;
  }
}

export type GroqRequestOutcome =
  { ok: true } | { ok: false; reason: "used" | "slow" | "unavailable"; message: string };

/**
 * Take one request for the signed-in learner, or `amount` at once (a whole page's translation is
 * 10): all of them or none.
 */
export async function takeGroqRequestFor(
  context: {
    supabase: RpcClient;
    userId?: string;
  },
  amount = 1,
): Promise<GroqRequestOutcome> {
  let last = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } =
      amount > 1
        ? await context.supabase.rpc("groq_request_take_many", { p_amount: amount })
        : await context.supabase.rpc("groq_request_take");
    if (!error) return { ok: true };
    last = String((error as { message?: unknown })?.message ?? error);
    if (/groq_requests_used/.test(last))
      return { ok: false, reason: "used", message: GROQ_REQUESTS_USED_TEXT };
    if (/groq_requests_slow_down/.test(last))
      return {
        ok: false,
        reason: "slow",
        message: groqSlowDownText(Number((error as { details?: unknown })?.details)),
      };
  }
  console.error("Emith request counter unavailable", last.slice(0, 200));
  if (context.userId && (await isAdminLearner(context.supabase, context.userId)))
    return { ok: true };
  return { ok: false, reason: "unavailable", message: GROQ_REQUESTS_UNAVAILABLE_TEXT };
}

/** One answer of an admin's test, as emith_calls keeps it. */
type TestCall = {
  id: string;
  tool: string;
  status: "held" | "settled" | "refunded";
  charged_milli: number | null;
  cost_usd: number | string | null;
  settled_at: string | null;
};

const TEST_CALLS_PAGE = 1000;

/**
 * An admin's test of 500 requests with its finished answers only (Dec 27 2026). The database's
 * counter also holds what is set aside while an answer is being written (emith_hold), so read in
 * that moment it is up to 2 requests ahead of the answers beside it. Here every number (used, left,
 * answers, cost, last request) is added up from the same finished rows of emith_calls, so they
 * always agree. Only what is shown: the hold, the charge and the refusal at 0 stay the database's.
 *
 * Read with the admin's own client (emith_calls lets admins read). Any other status is returned as
 * it is, and so is a test whose rows cannot be read.
 */
export async function finishedTestStatus(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any },
  userId: string,
  status: GroqRequestStatus,
): Promise<GroqRequestStatus> {
  const cap = status.limit;
  if (!status.test || cap === null) return status;
  // By id: a row that moves between two pages is still counted once.
  const calls = new Map<string, TestCall>();
  try {
    for (let from = 0; ; ) {
      const { data, error, count } = await supabase
        .from("emith_calls")
        .select("id, tool, status, charged_milli, cost_usd, settled_at", { count: "exact" })
        .eq("user_id", userId)
        .eq("period", status.period)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + TEST_CALLS_PAGE - 1);
      if (error) throw error;
      const rows = (data ?? []) as TestCall[];
      for (const row of rows) calls.set(row.id, row);
      from += rows.length;
      if (!rows.length || from >= (count ?? 0)) break;
    }
  } catch (cause) {
    const text = String((cause as { message?: unknown })?.message ?? cause);
    console.error("Emith test: answers unavailable", text.slice(0, 200));
    return status;
  }
  const time = (row: TestCall) => Date.parse(row.settled_at ?? "") || 0;
  let usedMilli = 0;
  let answers = 0;
  let cost = 0;
  let last: TestCall | null = null;
  for (const row of calls.values()) {
    if (row.status === "held") continue;
    usedMilli += row.charged_milli ?? 0;
    cost += Number(row.cost_usd ?? 0);
    if (row.status === "settled") answers += 1;
    if (!last || time(row) >= time(last)) last = row;
  }
  const leftMilli = Math.max(0, cap * 1000 - usedMilli);
  return {
    ...status,
    // Rounded as the database rounds them: used up, left down, to a tenth.
    used: Math.ceil(usedMilli / 100) / 10,
    usedMilli,
    left: Math.floor(leftMilli / 100) / 10,
    leftMilli,
    test: {
      answers,
      costUsd: Number(cost.toFixed(8)),
      last: last && {
        tool: last.tool,
        delivered: last.status === "settled",
        takenMilli: last.charged_milli ?? 0,
        costUsd: last.cost_usd === null ? null : Number(last.cost_usd),
        at: last.settled_at,
      },
    },
  };
}
