// The admin page of Emith's real use (/admin/emith-usage, Dec 19 2026): what each tool's answers
// used in tokens and really cost, what learners were charged for them, the latest answers, and the
// prices one request is counted at (20261219140000_emith_token_metering.sql). Admins only: read
// with the admin's own session (the database checks the role again), nothing a learner sees.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";

export type EmithToolUsage = {
  tool: string;
  calls: number;
  delivered: number;
  failed: number;
  open: number;
  learners: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  costUsd: number;
  /** Requests learners were charged (whole and decimal). */
  charged: number;
  /** What could not be charged because nothing was left. */
  unpaid: number;
};

export type EmithRecentCall = {
  at: string;
  tool: string;
  status: "held" | "settled" | "refunded";
  admin: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
  costUsd: number | null;
  charged: number | null;
};

export type EmithMeterPrices = {
  inputPerM: number;
  cachedPerM: number;
  outputPerM: number;
  requestUsd: number;
  pricesReadOn: string;
};

export type EmithUsageView =
  | {
      ok: true;
      days: number;
      tools: EmithToolUsage[];
      recent: EmithRecentCall[];
      prices: EmithMeterPrices;
    }
  | { ok: false; message: string };

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : num(v));

/** A database that has not had the file applied yet says so in words an admin can act on. */
function problem(error: unknown): string {
  const text = String((error as { message?: unknown })?.message ?? error);
  if (/emith_admin_only/.test(text)) return "هاي الصفحة للإدارة بس.";
  if (/emith_calls|emith_usage_summary|emith_meter|could not find|does not exist/i.test(text))
    return "ملف قاعدة البيانات تبع الخصم بالتوكنز (20261219140000_emith_token_metering.sql) لسا ما انشغّل على Supabase.";
  return "ما قدرنا نقرأ الاستهلاك هلأ. جرّب كمان شوي.";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function isAdmin(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  return !error && !!data;
}

/** Usage since `days` days ago, by tool; the latest 40 answers; the prices. */
export const readEmithUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ days: z.number().int().min(1).max(90) }).parse(data),
  )
  .handler(async ({ data, context }): Promise<EmithUsageView> => {
    if (!(await isAdmin(context))) return { ok: false, message: "هاي الصفحة للإدارة بس." };
    const since = new Date(Date.now() - data.days * 86_400_000).toISOString();
    const [summary, recent, prices] = await Promise.all([
      context.supabase.rpc("emith_usage_summary", { p_since: since }),
      context.supabase
        .from("emith_calls")
        .select(
          "created_at, tool, status, unlimited, period, input_tokens, output_tokens, reasoning_tokens, cost_usd, charged_milli",
        )
        .order("created_at", { ascending: false })
        .limit(40),
      context.supabase.rpc("emith_meter_read"),
    ]);
    const failed = summary.error ?? recent.error ?? prices.error;
    if (failed) return { ok: false, message: problem(failed) };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tools = ((summary.data as any[]) ?? []).map((t): EmithToolUsage => ({
      tool: String(t.tool),
      calls: num(t.calls),
      delivered: num(t.delivered),
      failed: num(t.failed),
      open: num(t.open),
      learners: num(t.learners),
      inputTokens: num(t.input_tokens),
      cachedTokens: num(t.cached_tokens),
      outputTokens: num(t.output_tokens),
      reasoningTokens: num(t.reasoning_tokens),
      costUsd: num(t.cost_usd),
      charged: num(t.charged_milli) / 1000,
      unpaid: num(t.unpaid_milli) / 1000,
    }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = ((recent.data as any[]) ?? []).map((r): EmithRecentCall => ({
      at: String(r.created_at),
      tool: String(r.tool),
      status: r.status,
      // An admin's answer: without a limit, or in their test of 500 requests.
      admin: !!r.unlimited || String(r.period).startsWith("test-"),
      inputTokens: numOrNull(r.input_tokens),
      outputTokens: numOrNull(r.output_tokens),
      reasoningTokens: numOrNull(r.reasoning_tokens),
      costUsd: numOrNull(r.cost_usd),
      charged: r.charged_milli === null ? null : num(r.charged_milli) / 1000,
    }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = (prices.data ?? {}) as any;
    return {
      ok: true,
      days: data.days,
      tools,
      recent: rows,
      prices: {
        inputPerM: num(p.inputPerM),
        cachedPerM: num(p.cachedPerM),
        outputPerM: num(p.outputPerM),
        requestUsd: num(p.requestUsd),
        pricesReadOn: String(p.pricesReadOn ?? ""),
      },
    };
  });

const PricesInput = z.object({
  inputPerM: z.number().min(0).max(100),
  cachedPerM: z.number().min(0).max(100),
  outputPerM: z.number().min(0).max(100),
  requestUsd: z.number().gt(0).max(1),
  pricesReadOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** New prices, or a new value for one request (from the next answer on). */
export const saveEmithPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => PricesInput.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; message: string }> => {
    if (!(await isAdmin(context))) return { ok: false, message: "هاي الصفحة للإدارة بس." };
    const { error } = await context.supabase.rpc("emith_meter_set", {
      p_input: data.inputPerM,
      p_cached: data.cachedPerM,
      p_output: data.outputPerM,
      p_request_usd: data.requestUsd,
      p_read_on: data.pricesReadOn,
    });
    return error ? { ok: false, message: problem(error) } : { ok: true };
  });
