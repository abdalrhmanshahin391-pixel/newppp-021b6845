import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { maxSteps } from "@/lib/emith-packs";
import type { CallTimeAccess, CallTimePack } from "@/lib/call-time-packs";

// Call time top-ups on the server: what is sold (read with the server's key, the table is server
// only) and whether the signed-in learner may buy it (a paid plan with calls, or an admin).

const PACKS_CACHE_TTL_MS = 60_000;
let cachedPacks: { at: number; data: CallTimePack[] } | null = null;

async function readPacks(): Promise<CallTimePack[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  const { data, error } = await (supabaseAdmin.from as any)("call_time_packs")
    .select("slug,name,seconds,price_cents,currency,max_quantity")
    .eq("active", true)
    .order("sort");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, any>[]).map((p) => ({
    slug: String(p.slug),
    name: String(p.name),
    seconds: Number(p.seconds),
    price_cents: Number(p.price_cents),
    currency: String(p.currency ?? "USD"),
    max_quantity: maxSteps({ max_quantity: p.max_quantity }),
  }));
}

/**
 * The call time on sale; empty when none can be read (before 20261219210000_call_time_top_up.sql
 * is applied, say), and the pricing page then shows no card.
 */
export const listCallTimePacks = createServerFn({ method: "GET" }).handler(
  async (): Promise<CallTimePack[]> => {
    const now = Date.now();
    if (cachedPacks && now - cachedPacks.at < PACKS_CACHE_TTL_MS) return cachedPacks.data;
    try {
      const data = await readPacks();
      cachedPacks = { at: now, data };
      return data;
    } catch (error) {
      console.error(
        "Call time top-ups unavailable",
        String((error as Error)?.message).slice(0, 200),
      );
      return cachedPacks?.data ?? [];
    }
  },
);

/** May the signed-in learner buy call time, and how much bought time they have left. */
export const myCallTimeTopUp = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CallTimeAccess> => {
    const supabase = (context as any).supabase as any;
    const { data, error } = await supabase.rpc("call_time_top_up_mine");
    if (error || !data) return { canBuy: false, boughtSeconds: 0 };
    return {
      canBuy: data.canBuy === true,
      boughtSeconds: Math.max(0, Number(data.boughtSeconds ?? 0) || 0),
    };
  });
