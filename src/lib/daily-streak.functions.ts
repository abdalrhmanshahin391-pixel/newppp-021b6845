import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { z } from "zod";
import type { Celebration } from "@/lib/daily-streak";

export type StreakSummary = {
  /** Today in the learner's own time zone. */
  today: string;
  /** Every counted day (oldest first), up to about 400 days back. */
  days: string[];
  current: number;
  best: number;
  activeToday: boolean;
  /** Set only on the visit that counted today for the first time (on any device). */
  celebrate: Celebration | null;
  /** False until the streak table exists: the numbers then come from learning alone. */
  tracked: boolean;
};

const HISTORY_DAYS = 400;

type Stamped = { started_at?: unknown; updated_at?: unknown; completed_at?: unknown };

/**
 * The daily streak for the signed-in learner. With `mark`, today counts too (a visit to the
 * site), and the answer says whether this was the first visit of the day, for the pop-up.
 * Earlier learning (cards, lessons, talks) also counts, so nobody starts from nothing.
 */
export const dailyStreak = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ tz: z.string().max(64).default("UTC"), mark: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<StreakSummary> => {
    const { supabase, userId } = context;
    const { safeTimeZone, localDayKey, stampDayKey, shiftDay, streakNumbers, celebrationFor } =
      await import("@/lib/daily-streak");

    const tz = safeTimeZone(data.tz);
    const today = localDayKey(new Date(), tz);
    const since = shiftDay(today, -HISTORY_DAYS);
    const sinceStamp = new Date(Date.parse(`${since}T00:00:00Z`) - 86_400_000).toISOString();

    // Learning that already counts, each source optional.
    const learned = new Set<string>();
    const add = (value: unknown) => {
      const key = stampDayKey(value, tz);
      if (key && key >= since && key <= today) learned.add(key);
    };
    const [cardDays, progress, talks, visits] = await Promise.all([
      supabase
        .from("study_days")
        .select("day, cards")
        .eq("user_id", userId)
        .gte("day", since)
        .gt("cards", 0)
        .limit(HISTORY_DAYS + 5),
      supabase
        .from("rita_lesson_progress")
        .select("started_at, updated_at, completed_at")
        .eq("user_id", userId)
        .gte("updated_at", sinceStamp)
        .limit(1000),
      supabase
        .from("rita_v3_sessions")
        .select("started_at")
        .eq("user_id", userId)
        .neq("status", "failed")
        .gte("started_at", sinceStamp)
        .order("started_at", { ascending: false })
        .limit(1000),
      supabase
        .from("learner_streak_days")
        .select("day")
        .eq("user_id", userId)
        .gte("day", since)
        .limit(HISTORY_DAYS + 5),
    ]);
    for (const row of (cardDays.data ?? []) as { day: string }[]) add(row.day);
    for (const row of (progress.data ?? []) as Stamped[]) {
      add(row.started_at);
      add(row.updated_at);
      add(row.completed_at);
    }
    for (const row of (talks.data ?? []) as Stamped[]) add(row.started_at);

    const tracked = !visits.error;
    const visited = new Set<string>();
    for (const row of (visits.data ?? []) as { day: unknown }[]) {
      if (typeof row.day === "string") visited.add(row.day.slice(0, 10));
    }

    let celebrate: Celebration | null = null;
    if (tracked && data.mark && !visited.has(today)) {
      // Only the first visit of the day (on any device) gets a row back, and so the pop-up.
      const before = new Set([...learned, ...visited]);
      const { data: inserted, error } = await supabase
        .from("learner_streak_days")
        .upsert(
          { user_id: userId, day: today },
          { onConflict: "user_id,day", ignoreDuplicates: true },
        )
        .select("day");
      if (!error) {
        visited.add(today);
        if ((inserted ?? []).length) celebrate = celebrationFor(before, today);
      }
    }

    const all = new Set([...learned, ...visited]);
    const numbers = streakNumbers(all, today);
    return {
      today,
      days: [...all].sort(),
      ...numbers,
      celebrate,
      tracked,
    };
  });
