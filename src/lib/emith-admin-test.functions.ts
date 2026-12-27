// The admin's switch between "unlimited" and a test of 500 Emith requests
// (20261224100000_emith_admin_test.sql). Asked with the signed-in person's own client: the database
// reads who they are, refuses anyone who is not an admin, and can only change their own account.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import type { GroqRequestStatus } from "@/lib/groq-requests";

export type EmithTestSwitch =
  | { ok: true; status: GroqRequestStatus }
  | { ok: false; reason: "admin_only" | "not_ready" | "failed" };

export const setEmithAdminTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ on: z.boolean() }).parse(data))
  .handler(async ({ data, context }): Promise<EmithTestSwitch> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: status, error } = await (context.supabase as any).rpc("emith_admin_test_set", {
      p_on: data.on,
    });
    if (!error && status) {
      const { finishedTestStatus } = await import("./groq-requests.server");
      return {
        ok: true,
        status: await finishedTestStatus(
          context.supabase,
          context.userId,
          status as GroqRequestStatus,
        ),
      };
    }
    const text = String(error?.message ?? "");
    if (/emith_admin_only/.test(text)) return { ok: false, reason: "admin_only" };
    // The database file is not applied yet.
    if (error?.code === "PGRST202" || /could not find the function/i.test(text))
      return { ok: false, reason: "not_ready" };
    console.error("Emith admin test switch failed", { code: error?.code, message: text });
    return { ok: false, reason: "failed" };
  });
