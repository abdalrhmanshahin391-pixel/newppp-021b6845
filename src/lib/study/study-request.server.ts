// The check behind every request on a lesson's selection (the circle, flashcards, questions, the
// whiteboard): the lesson, the selection and the limits. Server only: it reads saved translations.
import { COURSE_LANGUAGES } from "../course-language.ts";
import { pickText as say, type UiLanguage } from "../ui-language.ts";
import { ACTION_INFO, availableActions, type StudyAction } from "./study-actions.ts";
import { seenPages } from "./seen-guide.server.ts";
import { resolveSeen } from "./seen-guide.ts";
import { limitMessage } from "./study-limits.ts";
import { loadStudyLesson } from "./study-lesson.server.ts";
import type { StudyRequestData, StudyRequestResult } from "./study-request.functions.ts";
import { REFUSAL_TEXT, REFUSAL_TEXT_EN } from "./study-resolve.ts";

const NOT_APPLIED = /could not find|does not exist|schema cache|PGRST20[0-9]|42883|42P01/i;

/** Counts one request against the limits; returns the refusal to send back, or null. */
export async function takeQuota(
  ui: UiLanguage,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: { supabase: any; userId: string },
  args: {
    requestId: string;
    lessonId: string;
    guideId: string;
    /** A circle action, or "ask": a question the learner wrote (counted as an explanation). */
    action: StudyAction | "ask";
    blockIds: string[];
    selectionLen: number;
    channel: "voice" | "text";
    note: string | null;
  },
): Promise<StudyRequestResult | null> {
  const group = args.action === "ask" ? "explain" : (ACTION_INFO[args.action].group ?? "explain");
  const { data: quota, error } = await context.supabase.rpc("rita_study_take_quota", {
    _request_id: args.requestId,
    _lesson_id: args.lessonId,
    _guide_id: args.guideId,
    _action: args.action,
    _quota_group: group,
    // The database keeps at most 12 (a whole table may have more rows): the first ones are enough.
    _block_ids: args.blockIds.slice(0, 12),
    _selection_len: args.selectionLen,
    _channel: args.channel,
    _note: args.note,
  });
  if (error) {
    // Before the migration is applied nothing is counted; the request still works.
    if (!NOT_APPLIED.test(`${error.code ?? ""} ${error.message ?? ""}`))
      console.warn("Study quota check failed", error.message);
    return null;
  }
  if (quota && quota.ok === false) {
    if (quota.code === "rate_limited")
      return {
        ok: false,
        code: "rate_limited",
        message: limitMessage(quota.scope === "day" ? "day" : "minute", ui),
        retryAfter: Number(quota.retry_after) || 60,
      };
    return {
      ok: false,
      code: "failed",
      message: say(
        ui,
        "I couldn't send the request. Try again in a bit.",
        "ما قدرت أبعث الطلب. جرّب كمان شوي.",
      ),
    };
  }
  return null;
}

/** The helpers' instructions take their examples from German; another language's lesson says so up front. */
const lessonNote = (name: string) =>
  `The language being learned in this lesson is ${name}: where the instructions say German, read ${name}.`;

/** What to select instead, for an action that suits only some selections. */
const WRONG_KIND: Partial<Record<StudyAction, string>> = {
  word_by_word: "حدّد جملة أو عبارة من الدرس عشان نفكّك تركيبها.",
  common_mistake: "حدّد قاعدة أو جملة من الدرس عشان نعرض غلطة مرتبطة فيها.",
  why_form: "حدّد كلمة أو صيغة قصيرة من الدرس عشان نشرح ليش استخدمناها هون.",
  each_word: "حدّد جملة أو عبارة بالألماني من الدرس عشان نترجم كل كلمة فيها.",
};
const WRONG_KIND_EN: Partial<Record<StudyAction, string>> = {
  word_by_word: "Select a sentence or phrase from the lesson so we can break down how it's built.",
  common_mistake:
    "Select a rule or sentence from the lesson so we can show a mistake related to it.",
  why_form: "Select a word or short form from the lesson so we can explain why we used it here.",
  each_word:
    "Select a German sentence or phrase from the lesson so we can translate each word in it.",
};

/**
 * Checks the lesson and the selection on the server and counts the request (shared with the
 * flashcards and questions in study-practice.functions.ts).
 */
export async function resolveRequest(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: { supabase: any; userId: string },
  data: Omit<StudyRequestData, "action" | "learner"> & { action: StudyAction; learner?: string },
  ui: UiLanguage,
) {
  const loaded = await loadStudyLesson(
    context.supabase,
    context.userId,
    data.lessonId,
    data.preview,
  );
  if (!loaded.ok)
    return {
      result: {
        ok: false,
        code: "unavailable",
        message: say(ui, "This lesson isn't available right now.", "هاد الدرس مش متاح هلأ."),
      } as const,
    };
  const { lesson, guide, preview } = loaded.data;
  const objectives = lesson.objectives.map((item) => item.text || item.text_ar).filter(Boolean);
  // Checked against the page this learner sees, built here again from the site's own texts.
  const pages = await seenPages(loaded.data, data.learner ?? "ar", context.userId);
  const resolved = resolveSeen(pages, data.selection, data.action, objectives);
  if (!resolved.ok)
    return {
      result: {
        ok: false,
        code: "selection",
        message: say(ui, REFUSAL_TEXT_EN[resolved.code], REFUSAL_TEXT[resolved.code]),
      } as const,
    };

  const course = lesson.language ? COURSE_LANGUAGES[lesson.language] : null;
  if (course) resolved.context = `${lessonNote(course.name)}\n${resolved.context}`;

  const wrongKind = WRONG_KIND[data.action];
  if (wrongKind && !availableActions(resolved.kind).includes(data.action)) {
    const written = say(ui, WRONG_KIND_EN[data.action] ?? wrongKind, wrongKind);
    const message = course
      ? written.replace("بالألماني", course.inArabic).replace("German", course.name)
      : written;
    return { result: { ok: false, code: "selection", message } as const };
  }

  // Previews by an admin save nothing and count nothing.
  if (!preview) {
    const refused = await takeQuota(ui, context, {
      requestId: data.requestId,
      lessonId: lesson.id,
      guideId: guide.id,
      action: data.action,
      blockIds: resolved.blockIds,
      selectionLen: resolved.quote.length,
      channel: data.channel,
      note: data.note ?? null,
    });
    if (refused) return { result: refused };
  }
  return { resolved, lesson };
}
