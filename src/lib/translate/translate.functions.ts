// «لغتك»: the texts of something the learner has open, in their own language. The browser says what
// is open (a lesson, a words stop, a quiz, an exercise, titles of the path) and never what to
// translate: the texts are read here, with the learner's own session, so nothing a visitor writes
// can be sent to be translated or kept for others (translate.server.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { pathTitleFor } from "@/lib/path-titles-en";
import { cleanStopSentences, cleanStopWords } from "@/lib/path-words";
import { baseCode, translatedLanguage } from "./languages";
import { taughtName } from "./prompt";
import type { Translated } from "./translate.server";
import {
  clipsDoc,
  exerciseUnits,
  guideDoc,
  MAX_TITLES,
  questionsDoc,
  quizUnits,
  titleUnits,
  wordsDoc,
  type Doc,
  type Unit,
} from "./units";

const uuid = z.string().uuid();
const Input = z.object({
  kind: z.enum(["guide", "words", "clips", "quiz", "exercises", "titles"]),
  /** The lesson, or the stop; for titles, the path's items. */
  ids: z.array(uuid).min(1).max(MAX_TITLES),
  lang: z.string().max(12),
  /** What the learner needs now: the first group, or everything. */
  step: z.enum(["first", "rest"]),
  /**
   * Quizzes and exercises only: the texts on the learner's screen. Their explanations stay on the
   * server until the question is answered, so only the translations of these are given back.
   */
  seen: z.array(z.string().max(4000)).max(40).optional(),
  /** An admin's preview of a lesson that is not published yet. */
  preview: z.boolean().optional(),
});
export type TranslateInput = z.infer<typeof Input>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Context = { supabase: any; userId: string };
type Source = { taught: string; doc: Doc } | null;

async function admin() {
  return (await import("@/integrations/supabase/legacy-client.server")).supabaseAdmin;
}

const all = (units: Unit[]): Doc => ({ first: units, rest: [] });

async function readSource(data: TranslateInput, context: Context): Promise<Source> {
  const id = data.ids[0];
  const db = context.supabase;
  if (data.kind === "guide") {
    const { loadStudyLesson } = await import("@/lib/study/study-lesson.server");
    const lesson = await loadStudyLesson(db, context.userId, id, data.preview);
    if (!lesson.ok) return null;
    const { content, content_en } = lesson.data.guide;
    return { taught: lesson.data.lesson.taught, doc: guideDoc(content, content_en) };
  }
  if (data.kind === "exercises") {
    // The learner's session decides whether they may see the lesson; its content is the server's.
    const { data: lesson } = await db
      .from("rita_lessons")
      .select("id, status, curriculum:rita_curricula!inner(target_language)")
      .eq("id", id)
      .eq("status", "published")
      .maybeSingle();
    if (!lesson) return null;
    const { data: stored } = await (
      await admin()
    )
      .from("rita_lesson_contents")
      .select("content")
      .eq("lesson_id", id)
      .eq("status", "published")
      .maybeSingle();
    if (!stored) return null;
    return {
      taught: String(lesson.curriculum?.target_language ?? "en"),
      doc: questionsDoc(exerciseUnits(stored.content)),
    };
  }
  const { data: items } = await db
    .from("rita_path_items")
    .select("id, title, language")
    .in("id", data.ids);
  if (!items?.length) return null;
  const taught = String(items[0].language ?? "en");
  if (data.kind === "titles") {
    const titles = (items as { title: string | null; language: string | null }[])
      .filter((item) => String(item.language ?? "en") === taught)
      .map((item) => String(item.title ?? ""));
    return { taught, doc: all(titleUnits(titles, (title) => pathTitleFor(title, "en", taught))) };
  }
  if (data.kind === "words") {
    const { data: row } = await db
      .from("rita_path_words")
      .select("*")
      .eq("item_id", id)
      .maybeSingle();
    if (!row) return null;
    const words = cleanStopWords(row.words, taught);
    return { taught, doc: wordsDoc(words, cleanStopSentences(row.sentences ?? [])) };
  }
  if (data.kind === "clips") {
    const { data: stop } = await db
      .from("rita_path_items")
      .select("clip_ids")
      .eq("id", id)
      .maybeSingle();
    const order: string[] = stop?.clip_ids ?? [];
    if (!order.length) return null;
    const { data: rows } = await db.from("rita_film_clips").select("*").in("id", order);
    const { clipFromRow } = await import("@/lib/film-clips");
    const byId = new Map(
      ((rows ?? []) as Record<string, unknown>[]).map((row) => [String(row.id), clipFromRow(row)]),
    );
    return { taught, doc: clipsDoc(order.flatMap((clip) => byId.get(clip) ?? [])) };
  }
  // The learner may open the quiz (the function answers only for a published one).
  const { data: published } = await db.rpc("read_path_quiz", { p_item: id });
  if (!published) return null;
  const { data: quiz } = await (
    await admin()
  )
    .from("rita_path_quizzes")
    .select("questions")
    .eq("item_id", id)
    .maybeSingle();
  return quiz ? { taught, doc: questionsDoc(quizUnits(quiz.questions)) } : null;
}

const NONE: Translated = { texts: {}, missing: 0 };

export const translateSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<Translated> => {
    const target = translatedLanguage(data.lang);
    if (!target) return NONE;
    if (data.kind !== "titles")
      await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const source = await readSource(data, context);
    if (!source || baseCode(target.code) === source.taught) return NONE;
    const { first, rest } = source.doc;
    let units = data.step === "first" ? first : [...first, ...rest];
    const hidden = data.kind === "quiz" || data.kind === "exercises";
    if (hidden && data.seen?.length) {
      const seen = new Set(data.seen);
      // A meaning of an exercise reaches the page in English already (lessonForLearner).
      units = units.filter((unit) => seen.has(unit.ar) || (unit.en && seen.has(unit.en)));
    }
    if (!units.length) return NONE;

    const [{ translateUnits }, { resolveRitaV3Key }, db] = await Promise.all([
      import("./translate.server"),
      import("@/lib/rita-v3.server"),
      admin(),
    ]);
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    try {
      const done = await translateUnits(
        units,
        {
          target,
          taught: taughtName(source.taught),
          userId: context.userId,
          translate: Boolean(key),
        },
        {
          rpc: (name, args) => db.rpc(name, args),
          key: key ?? "",
          log: (message, detail) => console.error(message, detail ?? ""),
        },
      );
      if (!hidden) return done;
      if (!data.seen?.length) return { ...done, texts: {} };
      // Under the words the page asked with.
      for (const { id, ar, en } of units) {
        if (!done.texts[id]) continue;
        done.texts[ar] ??= done.texts[id];
        if (en) done.texts[en] ??= done.texts[id];
      }
      return done;
    } catch (cause) {
      // The tables are not there yet, or could not be read: the page stays in English.
      console.error("Translation unavailable", String((cause as Error)?.message).slice(0, 200));
      return { texts: {}, missing: units.length, stopped: "off" };
    }
  });
