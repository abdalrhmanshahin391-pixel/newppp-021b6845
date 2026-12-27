// Saves the time a learner spends inside a study lesson (study-time.ts). The row is the learner's own
// and is written with their own token, so the database's rules decide; no service key is used here.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { STUDY_SECONDS, addStudyTime, readStudyTime, studiedEnough } from "./study-time";

const Input = z.object({
  lessonId: z.string().uuid(),
  /** Seconds the page counted since its last save; 0 just asks how much there is. */
  seconds: z.number().min(0).max(STUDY_SECONDS),
});

type Row = { id: string; objectives: unknown; completed_at: string | null };

export const saveStudyTime = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<{ seconds: number; done: boolean }> => {
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const db = context.supabase;
    // Two saves can meet on a lesson's first row; the one that comes second reads it and adds to it.
    for (let attempt = 0; ; attempt += 1) {
      const { data: found, error: readError } = await db
        .from("rita_lesson_progress")
        .select("id, objectives, completed_at")
        .eq("user_id", context.userId)
        .eq("lesson_id", data.lessonId)
        .maybeSingle();
      if (readError) throw new Error(`study time: ${readError.message}`);
      const row = found as Row | null;
      const before = readStudyTime(row?.objectives);
      // Opening the lesson only asks: writing then could undo a save that is still on its way.
      if (studiedEnough(before.seconds) || data.seconds === 0)
        return { seconds: before.seconds, done: studiedEnough(before.seconds) };

      const now = new Date();
      const time = addStudyTime(before, data.seconds, now.getTime());
      const done = studiedEnough(time.seconds);
      const stamp = now.toISOString();
      const patch = {
        objectives: {
          ...((row?.objectives ?? {}) as Record<string, unknown>),
          study_time: { seconds: time.seconds, at: stamp },
        },
        ...(done
          ? {
              status: "completed",
              completed_at: row?.completed_at ?? stamp,
              last_completed_at: stamp,
            }
          : {}),
      };
      const { error } = row
        ? await db
            .from("rita_lesson_progress")
            .update(patch)
            .eq("id", row.id)
            .eq("user_id", context.userId)
        : await db
            .from("rita_lesson_progress")
            .insert({ user_id: context.userId, lesson_id: data.lessonId, ...patch });
      if (!error) return { seconds: time.seconds, done };
      if (row || attempt > 0 || error.code !== "23505")
        throw new Error(`study time: ${error.message}`);
    }
  });
