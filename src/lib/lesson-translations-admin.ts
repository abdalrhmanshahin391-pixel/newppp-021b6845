/** What the admin card "Lesson translations" shows, read from translation_admin_read(). Pure. */
import { spokenLanguage } from "./translate/languages.ts";

/** The database's own limit for a day (translation_settings.daily_usd). */
export const MAX_DAILY_USD = 1000;

export type LessonTranslations = {
  enabled: boolean;
  dailyUsd: number;
  todayUsd: number;
  monthUsd: number;
  languages: { code: string; name: string; texts: number }[];
};

export type LessonTranslationsAnswer =
  { ok: true; view: LessonTranslations } | { ok: false; message: string };

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** The database's answer, or null when it is not one. */
export function readLessonTranslations(raw: unknown): LessonTranslations | null {
  if (!raw || typeof raw !== "object" || !("enabled" in raw)) return null;
  const row = raw as Record<string, unknown>;
  const languages = Array.isArray(row.languages) ? row.languages : [];
  return {
    enabled: row.enabled === true,
    dailyUsd: num(row.dailyUsd),
    todayUsd: num(row.todayUsd),
    monthUsd: num(row.monthUsd),
    languages: (languages as Record<string, unknown>[]).map(({ code, texts }) => ({
      code: String(code),
      name: spokenLanguage(code)?.en ?? String(code),
      texts: num(texts),
    })),
  };
}

/** What went wrong, in words an admin can act on: before the file has run nothing else is broken. */
export function lessonTranslationsProblem(error: unknown): string {
  const text = String((error as { message?: unknown } | null)?.message ?? error);
  if (/admin access required/i.test(text)) return "هاي الصفحة للإدارة بس.";
  if (/could not find|does not exist/i.test(text))
    return "ملف قاعدة البيانات تبع ترجمة الدروس (20261228170000_translated_texts.sql) لسا ما انشغّل على Supabase. لحد ما ينشغّل، المتعلّم بأي لغة ثانية بيقرأ الشرح بالإنجليزي.";
  return "ما قدرنا نقرأ ترجمات الدروس هلأ. جرّب كمان شوي.";
}
