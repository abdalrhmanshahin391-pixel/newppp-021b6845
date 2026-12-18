/**
 * A plan as the browser receives it: the table's request cap (max_groq_requests) goes out under a
 * plain name (max_emith_requests), so no response names the service behind Emith. Every other
 * column is unchanged. Server-only, so the column's name stays out of the browser's code too.
 */
export function publicPlan<T>(plan: T): T {
  if (!plan || typeof plan !== "object" || !("max_groq_requests" in plan)) return plan;
  const { max_groq_requests, ...rest } = plan as Record<string, unknown>;
  return { ...rest, max_emith_requests: max_groq_requests } as T;
}

/** The admin form's plain request-cap name back to the plans table's column. */
export function planColumns<T extends { max_emith_requests?: number | null }>(plan: T) {
  const { max_emith_requests, ...rest } = plan;
  return { ...rest, max_groq_requests: max_emith_requests ?? null };
}
