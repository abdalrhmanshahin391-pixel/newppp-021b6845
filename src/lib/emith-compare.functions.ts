// The admin model comparison (/admin/emith-models): one ready question asked of the model Emith
// uses and of a variant of it (little thinking), with the instructions that tool sends today. Admins only; no
// Emith requests are taken and nothing a learner sees changes.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { EMITH_COMPARE_CASE_IDS, type EmithCompareResult } from "@/lib/emith-compare-cases";

const Input = z.object({ caseId: z.enum(EMITH_COMPARE_CASE_IDS) });

export type EmithCompareOutcome =
  | { ok: true; result: EmithCompareResult }
  | { ok: false; message: string };

export const runEmithCompare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<EmithCompareOutcome> => {
    const { data: admin, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error || !admin) return { ok: false, message: "هاي الصفحة للإدارة بس." };
    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key) return { ok: false, message: "مفتاح إيمث مش موجود على السيرفر." };
    const { runCompareCase } = await import("@/lib/emith-compare.server");
    // Wrapped: the platform's fetch must be called on its own, not as a method of another object.
    const result = await runCompareCase((input, init) => fetch(input, init), key, data.caseId);
    return { ok: true, result };
  });
