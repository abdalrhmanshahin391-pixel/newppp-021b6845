import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useDailyStreak } from "@/hooks/useDailyStreak";
import { useAuth } from "@/hooks/useAuth";
import { dayCount } from "@/lib/daily-streak";
import { StreakFlame } from "./StreakFlame";
import { streakSounds } from "./streak-sound";
import { openStreakSheet, STREAK_OPEN_EVENT } from "./streak-events";
import "./streak.css";

const StreakSheet = lazy(() => import("./StreakSheet").then((m) => ({ default: m.StreakSheet })));
const StreakCelebration = lazy(() =>
  import("./StreakCelebration").then((m) => ({ default: m.StreakCelebration })),
);

const SPARKS = 8;

/**
 * The flame and the count in the top bar (signed-in learners). Tapping it makes the flame leap
 * and throw sparks, then opens the streak sheet. Two copies live in the bar (laptop and phone);
 * the sheet and the pop-up are owned once, by StreakHost.
 */
export function StreakBadge({ arabic, compact = false }: { arabic: boolean; compact?: boolean }) {
  const streak = useDailyStreak();
  const data = streak.data;
  const count = data?.current ?? 0;
  const lit = !!data && data.activeToday && count > 0;
  const [pop, setPop] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const label = data
    ? arabic
      ? `السلسلة اليومية: ${count ? dayCount(count, true) : "0"}`
      : `Daily streak: ${dayCount(count, false)}`
    : arabic
      ? "السلسلة اليومية"
      : "Daily streak";

  return (
    <button
      type="button"
      className="uz-streak-btn"
      data-compact={compact || undefined}
      data-lit={lit || undefined}
      data-loading={!data || undefined}
      aria-label={label}
      aria-haspopup="dialog"
      onClick={() => {
        streakSounds.flick();
        setPop((n) => n + 1);
        window.clearTimeout(timer.current);
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        timer.current = window.setTimeout(openStreakSheet, reduce ? 0 : 260);
      }}
    >
      <span className="uz-streak-flame-wrap" key={pop} data-pop={pop > 0 || undefined}>
        <StreakFlame lit={lit} size={compact ? 17 : 18} />
        {pop > 0 && (
          <span className="uz-streak-sparks" aria-hidden="true">
            {Array.from({ length: SPARKS }, (_, i) => (
              <i key={i} style={{ ["--a" as string]: `${(360 / SPARKS) * i + 10}deg` }} />
            ))}
          </span>
        )}
      </span>
      <span className="uz-streak-count" dir="ltr">
        {data ? count : ""}
      </span>
    </button>
  );
}

/**
 * Owns the streak sheet and the "your streak went up" pop-up, once for the whole page. The
 * pop-up shows on the first visit of a day that counts (on any device), once, and waits for any
 * other window on screen to close first.
 */
export function StreakHost({ arabic }: { arabic: boolean }) {
  const { user } = useAuth();
  const streak = useDailyStreak();
  const [sheet, setSheet] = useState(false);
  const [party, setParty] = useState(false);

  useEffect(() => {
    const open = () => {
      setParty(false);
      setSheet(true);
    };
    window.addEventListener(STREAK_OPEN_EVENT, open);
    return () => window.removeEventListener(STREAK_OPEN_EVENT, open);
  }, []);

  const data = streak.data;
  const celebrate = data?.celebrate ?? null;
  useEffect(() => {
    if (!user || !data || !celebrate) return;
    const key = `uz-streak-shown:${user.id}:${data.today}`;
    try {
      if (window.localStorage.getItem(key) === "1") return;
    } catch {
      /* no storage: the server's "first visit today" still keeps it to once */
    }
    let timer: number | undefined;
    let tries = 0;
    const attempt = () => {
      // Not over another window (the tour, a menu sheet, the sign-in); the cookie card is fine.
      const busy = document.querySelector("dialog[open]:not(.uz-cookies)");
      if ((busy || document.visibilityState !== "visible") && tries < 40) {
        tries += 1;
        timer = window.setTimeout(attempt, 1500);
        return;
      }
      if (busy) return;
      try {
        window.localStorage.setItem(key, "1");
      } catch {
        /* see above */
      }
      setParty(true);
    };
    timer = window.setTimeout(attempt, 700);
    return () => window.clearTimeout(timer);
  }, [user, data, celebrate]);

  if (!user) return null;
  return (
    <Suspense fallback={null}>
      {sheet && (
        <StreakSheet
          arabic={arabic}
          summary={data ?? null}
          loading={streak.isPending}
          error={streak.isError}
          onRetry={() => void streak.refetch()}
          onClose={() => setSheet(false)}
        />
      )}
      {party && celebrate && data && (
        <StreakCelebration
          arabic={arabic}
          celebration={celebrate}
          days={data.days}
          today={data.today}
          onClose={() => setParty(false)}
          onOpenCalendar={() => {
            setParty(false);
            setSheet(true);
          }}
        />
      )}
    </Suspense>
  );
}
