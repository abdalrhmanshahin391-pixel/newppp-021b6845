import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "./useAuth";
import { useGroqRequests } from "./useGroqRequests";
import { setEmithAdminTest, type EmithTestSwitch } from "@/lib/emith-admin-test.functions";
import { isAdminStatus } from "@/lib/groq-requests";
import { toast } from "@/lib/toast";

const PROBLEM: Record<Extract<EmithTestSwitch, { ok: false }>["reason"], [string, string]> = {
  admin_only: ["This switch is for admins only.", "هالزر للأدمن بس."],
  not_ready: [
    "The switch needs its database file first (20261224100000_emith_admin_test.sql).",
    "الزر بده ملف قاعدة البيانات أول (20261224100000_emith_admin_test.sql).",
  ],
  failed: ["That didn't switch. Try again in a moment.", "ما تبدّل. جرّب كمان شوي."],
};

/**
 * An admin's switch between no limit and a test of 500 Emith requests. `show` only for an admin
 * (never in "view as learner"); the server decides again on every press. Each switch to 500 starts
 * a fresh 500.
 */
export function useEmithAdminTest(ar: boolean) {
  const { user, isAdmin } = useAuth();
  const status = useGroqRequests().data;
  const queryClient = useQueryClient();
  const send = useServerFn(setEmithAdminTest);
  const [pending, setPending] = useState(false);
  const on = !!status?.test;
  const toggle = async () => {
    if (pending) return;
    setPending(true);
    try {
      const out = await send({ data: { on: !on } });
      if (out.ok) queryClient.setQueryData(["emith-requests", user?.id ?? "anon"], out.status);
      else toast.error(PROBLEM[out.reason][ar ? 1 : 0]);
    } catch {
      toast.error(PROBLEM.failed[ar ? 1 : 0]);
    } finally {
      setPending(false);
    }
  };
  return { show: isAdmin && isAdminStatus(status), on, pending, toggle };
}
