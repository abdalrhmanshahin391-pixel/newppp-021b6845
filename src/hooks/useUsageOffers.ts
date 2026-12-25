import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "./useAuth";
import { listEmithPacks, myEmithTopUp } from "@/lib/emith-packs.functions";
import { listCallTimePacks, myCallTimeTopUp } from "@/lib/call-time-packs.functions";
import { listPlans } from "@/lib/plans.functions";
import { mainPack, packsOnSale, topUpHref, type EmithPack } from "@/lib/emith-packs";
import { mainCallTimePack, timeTopUpHref, type CallTimePack } from "@/lib/call-time-packs";
import { startingPrice } from "@/lib/usage-card";

/**
 * The Emith top-up, only when this learner may buy it (a paid plan or an admin, as the server
 * decides): `href` is null for a free plan, while it is being checked and when none is on sale,
 * so a top-up button never shows to someone who cannot buy. Same query keys as the checkout.
 * `pack` is the smallest one, where the button starts; the checkout shows them all (`packs`).
 */
export function useEmithTopUp(): {
  pack: EmithPack | null;
  packs: EmithPack[];
  href: string | null;
  canBuy: boolean;
} {
  const { user } = useAuth();
  const fetchPacks = useServerFn(listEmithPacks);
  const fetchAccess = useServerFn(myEmithTopUp);
  const packs = useQuery({
    queryKey: ["emith-packs"],
    queryFn: () => fetchPacks(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const access = useQuery({
    queryKey: ["emith-top-up", user?.id ?? "anon"],
    queryFn: () => fetchAccess(),
    enabled: !!user,
    staleTime: 60_000,
    retry: 1,
  });
  const canBuy = access.data?.canBuy === true;
  const pack = mainPack(packs.data);
  return {
    pack,
    packs: packsOnSale(packs.data),
    canBuy,
    href: canBuy && pack ? topUpHref(pack) : null,
  };
}

/** Extra call time, only when this learner's plan has calls (or an admin); otherwise no `href`. */
export function useCallTimeTopUp(): {
  pack: CallTimePack | null;
  href: string | null;
  canBuy: boolean;
} {
  const { user } = useAuth();
  const fetchPacks = useServerFn(listCallTimePacks);
  const fetchAccess = useServerFn(myCallTimeTopUp);
  const packs = useQuery({
    queryKey: ["call-time-packs"],
    queryFn: () => fetchPacks(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const access = useQuery({
    queryKey: ["call-time-top-up", user?.id ?? "anon"],
    queryFn: () => fetchAccess(),
    enabled: !!user,
    staleTime: 60_000,
    retry: 1,
  });
  const canBuy = access.data?.canBuy === true;
  const pack = mainCallTimePack(packs.data);
  return { pack, canBuy, href: canBuy && pack ? timeTopUpHref(pack) : null };
}

/** "$17": the cheapest monthly plan, with the pricing page's own query; null until known. */
export function useStartingPrice(enabled: boolean): string | null {
  const fetchPlans = useServerFn(listPlans);
  const { data } = useQuery({
    queryKey: ["plans"],
    queryFn: async () => await fetchPlans(),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
  return startingPrice(data as Parameters<typeof startingPrice>[0]);
}
