import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { maxSteps, withEmithFee, type EmithPack, type EmithTopUpAccess } from "@/lib/emith-packs";

// Emith top-ups on the server: what is sold (read with the server's key, the table is server only)
// and whether the signed-in learner may buy one (a paid plan, or an admin).

const PACKS_CACHE_TTL_MS = 60_000;
let cachedPacks: { at: number; data: EmithPack[] } | null = null;

async function readPacks(): Promise<EmithPack[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  // `*`, not a column list: max_quantity exists only after 20261210150000, and the packs must still
  // show before that is applied (20 steps then).
  const { data, error } = await (supabaseAdmin.from as any)("emith_packs")
    .select("*")
    .eq("active", true)
    .order("sort");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, any>[]).map(withEmithFee).map((p) => ({
    slug: String(p.slug),
    name: String(p.name),
    requests: Number(p.requests),
    price_cents: p.price_cents,
    fee_cents: p.fee_cents,
    currency: String(p.currency ?? "USD"),
    max_quantity: maxSteps({ max_quantity: p.max_quantity }),
  }));
}

/** The top-ups on sale; empty when none can be read (the pricing page then shows none). */
export const listEmithPacks = createServerFn({ method: "GET" }).handler(
  async (): Promise<EmithPack[]> => {
    const now = Date.now();
    if (cachedPacks && now - cachedPacks.at < PACKS_CACHE_TTL_MS) return cachedPacks.data;
    try {
      const data = await readPacks();
      cachedPacks = { at: now, data };
      return data;
    } catch (error) {
      console.error("Emith top-ups unavailable", String((error as Error)?.message).slice(0, 200));
      return cachedPacks?.data ?? [];
    }
  },
);

/** May the signed-in learner buy a top-up, and how many bought requests they have left. */
export const myEmithTopUp = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EmithTopUpAccess> => {
    const { emithTopUpAccess } = await import("@/lib/emith-top-up.server");
    return emithTopUpAccess((context as any).supabase);
  });
