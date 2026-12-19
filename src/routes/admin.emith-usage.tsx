import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { EmithUsage } from "@/components/admin/EmithUsage";
import { useAuth } from "@/hooks/useAuth";
import { guardRedirect } from "@/lib/guard-redirect";
import {
  readEmithUsage,
  saveEmithPrices,
  type EmithMeterPrices,
} from "@/lib/emith-usage-admin.functions";

export const Route = createFileRoute("/admin/emith-usage")({
  head: () => ({
    meta: [{ title: "استهلاك إيمث — Uzywa" }, { name: "robots", content: "noindex" }],
  }),
  component: EmithUsagePage,
});

/** Admins: what Emith's answers really used and cost, by tool, and the prices they count at. */
function EmithUsagePage() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const readFn = useServerFn(readEmithUsage);
  const saveFn = useServerFn(saveEmithPrices);
  const read = useCallback((days: number) => readFn({ data: { days } }), [readFn]);
  const save = useCallback((prices: EmithMeterPrices) => saveFn({ data: prices }), [saveFn]);

  useEffect(() => {
    if (!loading && !isAdmin) guardRedirect(navigate);
  }, [loading, isAdmin, navigate]);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      {isAdmin ? (
        <EmithUsage read={read} save={save} />
      ) : (
        <p className="mx-auto max-w-6xl px-5 py-12 text-sm text-[#55556a]" dir="rtl">
          {loading ? "…" : "هاي الصفحة للإدارة بس."}
        </p>
      )}
    </div>
  );
}
