import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { myServiceAccess } from "@/lib/service-access.functions";
import type { ServiceAccess } from "@/lib/service-access";

export type ServiceAccessState = {
  /** Still finding out (signed in, answer not here yet). */
  loading: boolean;
  /** Signed in, and the services are closed to this account (no subscription). */
  locked: boolean;
  data: ServiceAccess | null;
};

/**
 * Whether the signed-in learner may open the services. Signed out it is neither loading nor
 * locked: those pages send the visitor to sign in first.
 */
export function useServiceAccess(): ServiceAccessState {
  const { user, loading: authLoading } = useAuth();
  const accessFn = useServerFn(myServiceAccess);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["service-access", user?.id ?? "anon"],
    queryFn: () => accessFn() as Promise<ServiceAccess>,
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
