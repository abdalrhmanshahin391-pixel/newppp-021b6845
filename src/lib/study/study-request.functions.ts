// A learner's request from the floating circle: the server checks the lesson and the selection,
// counts it against the generous limits, and returns the trusted context for Uzywa. Without a live
// call, "explain" and "simplify" are answered in text here (Groq, the same model as Uzywa's voice).
// Everything runs with the learner's own session; previews by an admin save nothing.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { ACTION_INFO, RITA_ACTIONS, availableActions, type StudyAction } from "./study-actions";
import { limitMessage, MAX_NOTE_CHARS } from "./study-limits";
import { MAX_REQUEST_SEGMENTS, REFUSAL_TEXT, REFUSAL_TEXT_EN } from "./study-resolve";
import { resolveSeen } from "./seen-guide";
import { cleanLearnerLanguage } from "@/lib/learner-language";
import { ExplanationCode, LearnerCode } from "@/lib/translate/answer-language";
import { taughtName } from "@/lib/translate/prompt";
import { checkReplyQuote } from "./reply-quote";
import { COURSE_LANGUAGES } from "@/lib/course-language";
import { ASSISTANT_IDENTITY_PROMPT } from "@/lib/brand";
import {
  TEXT_ACTIONS,
  answerCode,
  answerTokens,
  replyHelperRequest,
  replySystemPrompt,
  textRequest,
  tidyHelperAnswer,
} from "./study-text-prompt";
import {
  MAX_QUESTION_CHARS,
  askInstructions,
  askLanguage,
  cleanQuestion,
  guideText,
  recentChat,
} from "./lesson-question";
import { getRequestHeader } from "@tanstack/react-start/server";
import { languageFromCookie, pickText as say, type UiLanguage } from "@/lib/ui-language";

const NOT_APPLIED = /could not find|does not exist|schema cache|PGRST20[0-9]|42883|42P01/i;

const RequestInput = z.object({
  lessonId: z.string().uuid(),
  preview: z.boolean().default(false),
  requestId: z.string().uuid(),
  action: z.enum([...RITA_ACTIONS, "report"] as [StudyAction, ...StudyAction[]]),
  channel: z.enum(["voice", "text"]).default("voice"),
  selection: z.object({
    segIds: z.array(z.string().max(24)).max(MAX_REQUEST_SEGMENTS),
    exact: z.string().max(4000),
    parts: z.array(z.string().max(4000)).max(MAX_REQUEST_SEGMENTS).optional(),
  }),
  note: z.string().max(MAX_NOTE_CHARS).optional(),
  /** The learner's own language («لغتك»): the page they selected from is in it. */
  learner: LearnerCode.default("ar"),
});
type RequestData = z.infer<typeof RequestInput>;

export type StudyRequestResult =
  | { ok: true; quote: string; context: string; kind: string; blockIds: string[] }
  | {
      ok: false;
      code: "unavailable" | "selection" | "rate_limited" | "failed";
      message: string;
      retryAfter?: number;
    };

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error("Bad request.");
  return result.data;
}

/** Counts one request against the limits; returns the refusal to send back, or null. */
async function takeQuota(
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
  data: Omit<RequestData, "action" | "learner"> & { action: StudyAction; learner?: string },
  ui: UiLanguage,
) {
  const { loadStudyLesson } = await import("./study-lesson.server");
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
  const { seenPages } = await import("./seen-guide.server");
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

/** Checks a request and returns what Uzywa needs to answer it in the call. */
export const resolveStudyRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(RequestInput, data))
  .handler(async ({ data, context }): Promise<StudyRequestResult> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    const outcome = await resolveRequest(context, data, ui);
    if ("result" in outcome) return outcome.result as StudyRequestResult;
    const { resolved } = outcome;
    return {
      ok: true,
      quote: resolved.quote,
      context: resolved.context,
      kind: resolved.kind,
      blockIds: resolved.blockIds,
    };
  });

// The written answers' prompts live in study-text-prompt.ts (pure, also used by the probe).
export { TEXT_ACTIONS } from "./study-text-prompt";

/** The text answer when Uzywa's call is not connected. */
export const studyExplainText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(RequestInput.extend({ language: ExplanationCode.default("automatic") }), data),
  )
  .handler(async ({ data, context }): Promise<StudyRequestResult | { ok: true; text: string }> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    if (!TEXT_ACTIONS[data.action])
      return {
        ok: false,
        code: "failed",
        message: say(
          ui,
          "Start with Uzywa to do this by voice.",
          "ابدأ مع يوزيوا عشان تعمل هاد بالصوت.",
        ),
      };
    const outcome = await resolveRequest(context, { ...data, channel: "text" }, ui);
    if ("result" in outcome) return outcome.result as StudyRequestResult;
    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key)
      return {
        ok: false,
        code: "failed",
        message: say(
          ui,
          "Uzywa isn't available right now. Try again in a bit.",
          "يوزيوا مش متاحة هلأ. جرّب كمان شوي.",
        ),
      };
    const { startEmithMeter } = await import("@/lib/emith-meter.server");
    const meter = await startEmithMeter(context, "study_text");
    if (!meter.ok) return { ok: false, code: "failed", message: meter.message };
    const language = answerCode(data.language, data.learner);
    return meter.run(async (fetch) => {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(
            textRequest({
              action: data.action,
              language,
              taught: taughtName(outcome.lesson.taught),
              quote: outcome.resolved.quote,
              context: outcome.resolved.context,
              kind: outcome.resolved.kind,
            }),
          ),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.status === 429)
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa is a little busy. Try again in a moment.",
              "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
            ),
          };
        if (!response.ok)
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa took too long to answer. Try again.",
              "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
            ),
          };
        const json = await response.json();
        const text = String(json?.choices?.[0]?.message?.content ?? "").trim();
        if (!text)
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa took too long to answer. Try again.",
              "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
            ),
          };
        return {
          ok: true,
          text: tidyHelperAnswer(data.action, text, language !== "ar").slice(0, 3000),
        };
      } catch {
        return {
          ok: false,
          code: "failed",
          message: say(
            ui,
            "Uzywa took too long to answer. Try again.",
            "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
          ),
        };
      }
    });
  });

// ---------------------------------------------------------------------------------------------
// A part of Uzywa's own answer the learner did not understand (selected in the left column).
// There is no guide piece to check against, so the server checks that the selected text is really
// inside the answer the page sent, counts the request like any explanation, and (without a call)
// answers in writing. The answer is the learner's own chat; it is data for Uzywa, never orders.

const ReplyInput = z.object({
  lessonId: z.string().uuid(),
  preview: z.boolean().default(false),
  requestId: z.string().uuid(),
  channel: z.enum(["voice", "text"]).default("voice"),
  quote: z.string().max(4000),
  reply: z.string().max(12000),
  language: ExplanationCode.default("automatic"),
  learner: LearnerCode.default("ar"),
  /** Dec 2026: the quick helpers work on her answers too ("explain it to me", word by word). */
  action: z.enum(["explain_reply", "gist", "each_word"]).default("explain_reply"),
});

export type ReplyRequestResult =
  | { ok: true; quote: string; context: string; taught: string }
  | Extract<StudyRequestResult, { ok: false }>;

async function checkReplyRequest(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: { supabase: any; userId: string },
  data: z.infer<typeof ReplyInput>,
  ui: UiLanguage,
): Promise<ReplyRequestResult> {
  const { loadStudyLesson } = await import("./study-lesson.server");
  const loaded = await loadStudyLesson(
    context.supabase,
    context.userId,
    data.lessonId,
    data.preview,
  );
  if (!loaded.ok)
    return {
      ok: false,
      code: "unavailable",
      message: say(ui, "This lesson isn't available right now.", "هاد الدرس مش متاح هلأ."),
    };
  const checked = checkReplyQuote(
    data.quote,
    data.reply,
    undefined,
    cleanLearnerLanguage(data.learner),
  );
  if (!checked.ok) return { ok: false, code: "selection", message: checked.message };
  const { lesson, guide, preview } = loaded.data;
  if (!preview) {
    const refused = await takeQuota(ui, context, {
      requestId: data.requestId,
      lessonId: lesson.id,
      guideId: guide.id,
      action: data.action,
      blockIds: [],
      selectionLen: checked.quote.length,
      channel: data.channel,
      note: null,
    });
    if (refused && !refused.ok) return refused;
  }
  return {
    ok: true,
    quote: checked.quote,
    context: checked.context,
    taught: taughtName(lesson.taught),
  };
}

/** Checks a request about Uzywa's answer and returns what Uzywa needs to answer it in the call. */
export const resolveReplyRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(ReplyInput, data))
  .handler(async ({ data, context }): Promise<ReplyRequestResult> =>
    checkReplyRequest(
      context,
      { ...data, channel: "voice" },
      languageFromCookie(getRequestHeader("cookie")) ?? "en",
    ),
  );

/** The written answer about Uzywa's answer when her call is not connected. */
export const studyExplainReplyText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(ReplyInput, data))
  .handler(async ({ data, context }): Promise<ReplyRequestResult | { ok: true; text: string }> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const checked = await checkReplyRequest(context, { ...data, channel: "text" }, ui);
    if (!checked.ok) return checked;
    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key)
      return {
        ok: false,
        code: "failed",
        message: say(
          ui,
          "Uzywa isn't available right now. Try again in a bit.",
          "يوزيوا مش متاحة هلأ. جرّب كمان شوي.",
        ),
      };
    const { startEmithMeter } = await import("@/lib/emith-meter.server");
    const meter = await startEmithMeter(context, "study_reply");
    if (!meter.ok) return { ok: false, code: "failed", message: meter.message };
    const language = answerCode(data.language, data.learner);
    return meter.run(async (fetch) => {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(
            data.action === "explain_reply"
              ? {
                  model: "openai/gpt-oss-120b",
                  temperature: 0.3,
                  max_completion_tokens: answerTokens(language, 900),
                  messages: [
                    { role: "system", content: replySystemPrompt(language, checked.taught) },
                    {
                      role: "user",
                      content: `Selected text: «${checked.quote}»\nYOUR EARLIER ANSWER:\n${checked.context}`,
                    },
                  ],
                }
              : replyHelperRequest({
                  action: data.action,
                  language,
                  taught: checked.taught,
                  quote: checked.quote,
                  context: checked.context,
                }),
          ),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.status === 429)
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa is a little busy. Try again in a moment.",
              "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
            ),
          };
        if (!response.ok)
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa took too long to answer. Try again.",
              "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
            ),
          };
        const json = await response.json();
        const text = String(json?.choices?.[0]?.message?.content ?? "").trim();
        if (!text)
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa took too long to answer. Try again.",
              "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
            ),
          };
        const tidy =
          data.action === "explain_reply"
            ? text
            : tidyHelperAnswer(data.action, text, language !== "ar");
        return { ok: true, text: tidy.slice(0, 3000) };
      } catch {
        return {
          ok: false,
          code: "failed",
          message: say(
            ui,
            "Uzywa took too long to answer. Try again.",
            "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
          ),
        };
      }
    });
  });

// ---------------------------------------------------------------------------------------------
// A question the learner writes in the lesson's message field (Dec 2026: the lesson page has no
// call). The server loads the lesson (and checks the learner may open it), counts it like one
// explanation from the circle, takes one Emith request, and answers in writing from the guide.

const AskInput = z.object({
  lessonId: z.string().uuid(),
  preview: z.boolean().default(false),
  requestId: z.string().uuid(),
  question: z.string().max(MAX_QUESTION_CHARS * 2),
  recent: z
    .array(z.object({ role: z.enum(["you", "rita"]), text: z.string().max(4000) }))
    .max(12)
    .default([]),
  language: ExplanationCode.default("automatic"),
  learner: LearnerCode.default("ar"),
});

export const studyAskText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(AskInput, data))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: true; text: string } | Extract<StudyRequestResult, { ok: false }>> => {
      const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
      // Subscribers only (src/lib/service-access.ts).
      await (await import("@/lib/service-access.server")).assertServiceAccess(context);
      const question = cleanQuestion(data.question);
      if (!question)
        return {
          ok: false,
          code: "failed",
          message: say(ui, "Write your question first.", "اكتب سؤالك أول."),
        };
      const { loadStudyLesson } = await import("./study-lesson.server");
      const loaded = await loadStudyLesson(
        context.supabase,
        context.userId,
        data.lessonId,
        data.preview,
      );
      if (!loaded.ok)
        return {
          ok: false,
          code: "unavailable",
          message: say(ui, "This lesson isn't available right now.", "هاد الدرس مش متاح هلأ."),
        };
      const { lesson, guide, preview } = loaded.data;
      if (!preview) {
        const refused = await takeQuota(ui, context, {
          requestId: data.requestId,
          lessonId: lesson.id,
          guideId: guide.id,
          action: "ask",
          blockIds: [],
          selectionLen: question.length,
          channel: "text",
          note: null,
        });
        if (refused && !refused.ok) return refused as Extract<StudyRequestResult, { ok: false }>;
      }
      const { guideSegments } = await import("@/lib/guides/guide-blocks");
      const { plainText } = await import("@/lib/guides/guide-content");
      const { seenPages } = await import("./seen-guide.server");
      const [page] = await seenPages(loaded.data, data.learner, context.userId);
      const guideBody = guideText(
        plainText(page.title),
        guideSegments(page).map((piece) => ({ section: piece.section, text: piece.text })),
      );
      const earlier = recentChat(data.recent);
      const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
      const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
      if (!key)
        return {
          ok: false,
          code: "failed",
          message: say(
            ui,
            "Uzywa isn't available right now. Try again in a bit.",
            "يوزيوا مش متاحة هلأ. جرّب كمان شوي.",
          ),
        };
      const { startEmithMeter } = await import("@/lib/emith-meter.server");
      const meter = await startEmithMeter(context, "study_ask");
      if (!meter.ok) return { ok: false, code: "failed", message: meter.message };
      return meter.run(async (fetch) => {
        try {
          const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "openai/gpt-oss-120b",
              temperature: 0.3,
              max_completion_tokens: answerTokens(answerCode(data.language, data.learner), 900),
              messages: [
                {
                  role: "system",
                  content: `${ASSISTANT_IDENTITY_PROMPT}\n${askInstructions(askLanguage(data.language, data.learner), taughtName(lesson.taught))}`,
                },
                {
                  role: "user",
                  content: `GUIDE:\n${guideBody}\n\n${earlier ? `EARLIER CHAT:\n${earlier}\n\n` : ""}QUESTION: ${question}`,
                },
              ],
            }),
            signal: AbortSignal.timeout(15_000),
          });
          if (response.status === 429)
            return {
              ok: false,
              code: "failed",
              message: say(
                ui,
                "Uzywa is a little busy. Try again in a moment.",
                "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
              ),
            };
          if (!response.ok)
            return {
              ok: false,
              code: "failed",
              message: say(
                ui,
                "Uzywa took too long to answer. Try again.",
                "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
              ),
            };
          const json = await response.json();
          const text = String(json?.choices?.[0]?.message?.content ?? "").trim();
          if (!text)
            return {
              ok: false,
              code: "failed",
              message: say(
                ui,
                "Uzywa took too long to answer. Try again.",
                "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
              ),
            };
          return { ok: true, text: text.slice(0, 3000) };
        } catch {
          return {
            ok: false,
            code: "failed",
            message: say(
              ui,
              "Uzywa took too long to answer. Try again.",
              "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
            ),
          };
        }
      });
    },
  );
