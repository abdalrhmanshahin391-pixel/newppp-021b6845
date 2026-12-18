import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import type { ServiceAccess } from "@/lib/service-access";

/** Whether the signed-in learner may open the services (the pages lock them when not). */
export const myServiceAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ServiceAccess> => {
    const { serviceAccessFor } = await import("@/lib/service-access.server");
    try {
      return await serviceAccessFor(context.supabase, context.userId);
    } catch (error) {
      console.error(
        "Service access could not be read",
        String((error as Error)?.message).slice(0, 200),
      );
      return { access: false, admin: false, paid: false };
    }
  });
