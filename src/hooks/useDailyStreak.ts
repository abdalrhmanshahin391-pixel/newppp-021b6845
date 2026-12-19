import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { dailyStreak, type StreakSummary } from "@/lib/daily-streak.functions";
import { localDayKey, safeTimeZone } from "@/lib/daily-streak";

/** Pages that do not count as a visit: signing in, paying, the lock screen, legal text, admin. */
const QUIET = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/checkout",
  "/locked",
  "/join",
  "/admin",
  "/privacy-policy",
  "/refund-policy",
  "/terms",
];

const isQuiet = (pathname: string) =>
  QUIET.some((p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith(p + "."));

function browserZone() {
  try {
    return safeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return "UTC";
  }
}

/**
 * The learner's daily streak. Today is counted only once the page has been on screen for a
 * moment (never from a hidden tab or a background refresh), and again after midnight when the
 * page comes back into view on a new day.
 */
export function useDailyStreak() {
  const { user } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const run = useServerFn(dailyStreak);
  const [tz] = useState(browserZone);
  const [day, setDay] = useState(() => localDayKey(new Date(), tz));
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let timer: number | undefined;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      setDay(localDayKey(new Date(), tz));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setSeen(true), 900);
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [user, tz]);

  // Once today has been counted, a later quiet page reads the same (counted) answer.
  const [markedDay, setMarkedDay] = useState<string | null>(null);
  const quiet = isQuiet(pathname);
  useEffect(() => {
    if (!quiet && seen) setMarkedDay(day);
  }, [quiet, seen, day]);
  const mark = !quiet || markedDay === day;
  return useQuery<StreakSummary>({
    queryKey: ["daily-streak", user?.id ?? "none", day, mark],
    enabled: !!user && seen,
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: () => run({ data: { tz, mark } }),
  });
}
