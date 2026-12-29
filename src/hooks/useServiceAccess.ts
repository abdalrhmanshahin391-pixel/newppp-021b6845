import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { ServiceAccess } from "@/lib/service-access";

// Read with the learner's own client: the same facts the server checks (service-access.read.ts),
// without pulling server code into the page.
async function readAccess(userId: string): Promise<ServiceAccess> {
  const [{ getLegacySupabase }, { readMyServiceAccess }] = await Promise.all([
    import("@/integrations/supabase/lazy"),
    import("@/lib/service-access.read"),
  ]);
  return readMyServiceAccess(await getLegacySupabase(), userId);
}

export type ServiceAccessState = {
  /** Still finding out (signed in, answer not here yet). */
  loading: boolean;
  /** Signed in, and the services are closed to this account (see service-access.ts). */
  locked: boolean;
  data: ServiceAccess | null;
};

/**
 * Whether the signed-in learner may open the services. Signed out it is neither loading nor
 * locked: those pages send the visitor to sign in first.
 */
export function useServiceAccess(): ServiceAccessState {
  const { user, loading: authLoading } = useAuth();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["service-access", user?.id ?? "anon"],
    queryFn: () => readAccess(user!.id),
    enabled: !!user,
    staleTime: 60_000,
    retry: 1,
  });
  if (authLoading) return { loading: true, locked: false, data: null };
  if (!user) return { loading: false, locked: false, data: null };
  if (isLoading) return { loading: true, locked: false, data: null };
  // The answer could not be read: the server still checks every request, so the page stays open
  // rather than locking a paying learner out over a hiccup.
  if (isError || !data) return { loading: false, locked: false, data: null };
  return { loading: false, locked: !data.access, data };
}
