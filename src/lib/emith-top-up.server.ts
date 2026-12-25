import { isAdminStatus } from "@/lib/groq-requests";
import { isPaidPlan, type EmithTopUpAccess } from "@/lib/emith-packs";

/**
 * May this learner buy an Emith top-up: admins (also in their test of 500) and learners on a plan they really pay
 * for (groq_request_status's plan is quota_plan_slug: the free plan while a paid one is unpaid).
 * Books Reader is a paid plan, so its readers may top up. `supabase` is the learner's own client.
 */
export async function emithTopUpAccess(supabase: any): Promise<EmithTopUpAccess> {
  const { data: status, error } = await supabase.rpc("groq_request_status");
  if (error) {
    console.error("Emith top-up check failed:", String(error.message).slice(0, 200));
    return { canBuy: false, bought: 0 };
  }
  const bought = Math.max(0, Number(status?.bought ?? 0) || 0);
  if (isAdminStatus(status)) return { canBuy: true, bought };
  const slug = typeof status?.plan === "string" ? status.plan : "";
  if (!slug) return { canBuy: false, bought };
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const { data: plan } = await (supabaseAdmin.from as any)("plans")
    .select("price_cents,yearly_cents,once_cents")
    .eq("slug", slug)
    .maybeSingle();
  return { canBuy: isPaidPlan(plan), bought };
}
