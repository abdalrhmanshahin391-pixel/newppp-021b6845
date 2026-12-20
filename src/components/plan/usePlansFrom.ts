import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPlans } from "@/lib/plans.functions";
import { lowestMonthlyPrice } from "@/lib/plans-from";

/**
 * "From $X a month" for the subscribers note: the cheapest published monthly plan, read with the
 * pricing page's own query (same key, so a visit to one warms the other). Null while loading, on
 * an error, or when `enabled` is false; the note then simply leaves the price out.
 */
export function usePlansFrom(enabled: boolean): string | null {
  const fetchPlans = useServerFn(listPlans);
  const { data } = useQuery({
    queryKey: ["plans"],
    queryFn: async () => await fetchPlans(),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
  return lowestMonthlyPrice(data as Parameters<typeof lowestMonthlyPrice>[0]);
}
