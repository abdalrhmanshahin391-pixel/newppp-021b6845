// The "Lesson translations" card of /admin/emith-usage (Dec 28 2026): translating lessons into the
// learners' languages on or off, the most it may cost a day, what it cost, and how many texts each
// language has (20261228150000_translated_texts.sql). Read and changed with the admin's own session:
// the database checks the role itself.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import {
  MAX_DAILY_USD,
  lessonTranslationsProblem,
  readLessonTranslations,
  type LessonTranslationsAnswer,
} from "@/lib/lesson-translations-admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Context = { supabase: any };

async function call(context: Context, name: string, args?: Record<string, unknown>) {
  const { data, error } = await context.supabase.rpc(name, args);
  const view = error ? null : readLessonTranslations(data);
  return (
    view ? { ok: true, view } : { ok: false, message: lessonTranslationsProblem(error) }
  ) as LessonTranslationsAnswer;
}

export const getLessonTranslations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }): Promise<LessonTranslationsAnswer> =>
    call(context, "translation_admin_read"),
  );

export const saveLessonTranslations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ enabled: z.boolean(), dailyUsd: z.number().min(0).max(MAX_DAILY_USD) }).parse(data),
  )
  .handler(({ data, context }): Promise<LessonTranslationsAnswer> =>
    call(context, "translation_admin_set", {
      p_enabled: data.enabled,
      p_daily_usd: data.dailyUsd,
    }),
  );
