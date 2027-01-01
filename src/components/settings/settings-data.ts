import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { myPlanUsage, type PlanUsage } from "@/lib/plans.functions";
import {
  getMySavedPaymentMethods,
  getMySubscription,
  listMyInvoices,
} from "@/lib/subscription.functions";
import type { SettingsTab } from "@/lib/settings";

export function useSettingsData(userId: string | undefined, tab: SettingsTab) {
  const planFn = useServerFn(myPlanUsage);
  const subscriptionFn = useServerFn(getMySubscription);
  const cardsFn = useServerFn(getMySavedPaymentMethods);
  const invoicesFn = useServerFn(listMyInvoices);
  const plan = useQuery({
    queryKey: ["my-plan-usage", userId ?? "anon"],
    queryFn: () => planFn({}) as Promise<PlanUsage>,
    enabled: !!userId && tab === "plan",
    staleTime: 60_000,
  });
  const subscription = useQuery({
    queryKey: ["my-subscription", userId],
    queryFn: () => subscriptionFn(),
    enabled: !!userId && (tab === "plan" || tab === "billing"),
    staleTime: 30_000,
  });
  const cards = useQuery({
    queryKey: ["my-payment-methods", userId],
    queryFn: () => cardsFn(),
    enabled: !!userId && tab === "billing",
    staleTime: 30_000,
  });
  const invoices = useQuery({
    queryKey: ["my-invoices", userId],
    queryFn: () => invoicesFn(),
    enabled: !!userId && tab === "billing",
    staleTime: 60_000,
  });
  return { plan, subscription, cards, invoices };
}
export type SettingsData = ReturnType<typeof useSettingsData>;
