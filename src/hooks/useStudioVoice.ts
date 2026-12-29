import { useCallback, useContext } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import type { PlanUsage } from "@/lib/plans.functions";
import { isPaidPlan } from "@/lib/emith-packs";

/**
 * Whether this learner's words are said by the studio voice (/api/german/tts), which comes with a
 * plan. Without one the device's own voice says them. Asked at the tap, from the plan the top bar
 * has already read, so the device's voice starts inside the tap (Safari allows it only there); while
 * the plan is unknown the server decides (402) and the page falls back to the device's voice.
 */
export function useStudioVoice(): () => boolean {
  const queryClient = useContext(QueryClientContext);
  return useCallback(() => {
    const usage = queryClient
      ?.getQueriesData<PlanUsage>({ queryKey: ["my-plan-usage"] })
      .map(([, data]) => data)
      .find(Boolean);
    if (!usage?.plan) return true;
    return Boolean(usage.is_admin || usage.offer_name || isPaidPlan(usage.plan));
  }, [queryClient]);
}

/** The device voice's language for a German or English phrase. */
export const DEVICE_VOICE = { de: "de-DE", en: "en-US" } as const;
