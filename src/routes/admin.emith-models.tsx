import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { EmithModelCompare } from "@/components/admin/EmithModelCompare";
import { useAuth } from "@/hooks/useAuth";
import { guardRedirect } from "@/lib/guard-redirect";
import { runEmithCompare } from "@/lib/emith-compare.functions";

export const Route = createFileRoute("/admin/emith-models")({
  head: () => ({
    meta: [{ title: "مقارنة نماذج إيمث — Uzywa" }, { name: "robots", content: "noindex" }],
  }),
  component: EmithModelsPage,
});

/** Admins: the same Emith question as Emith asks it today and with little thinking, side by side. */
function EmithModelsPage() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const compare = useServerFn(runEmithCompare);

  useEffect(() => {
    if (!loading && !isAdmin) guardRedirect(navigate);
  }, [loading, isAdmin, navigate]);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      {isAdmin ? (
        <EmithModelCompare run={(caseId) => compare({ data: { caseId } })} />
      ) : (
        <p className="mx-auto max-w-6xl px-5 py-12 text-sm text-[#55556a]" dir="rtl">
          {loading ? "…" : "هاي الصفحة للإدارة بس."}
        </p>
      )}
    </div>
  );
}
