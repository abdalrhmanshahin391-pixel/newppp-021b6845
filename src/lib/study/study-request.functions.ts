// A learner's request from the floating circle: the server checks the lesson and the selection,
// counts it against the generous limits, and returns the trusted context for Uzywa. Without a live
// call, "explain" and "simplify" are answered in text here (Groq, the same model as Uzywa's voice).
// Everything runs with the learner's own session; previews by an admin save nothing.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { RITA_ACTIONS, type StudyAction } from "./study-actions";
import { MAX_NOTE_CHARS } from "./study-limits";
import { MAX_REQUEST_SEGMENTS } from "./study-resolve";
import { cleanLearnerLanguage } from "@/lib/learner-language";
import { ExplanationCode, LearnerCode } from "@/lib/translate/answer-language";
import { taughtName } from "@/lib/translate/prompt";
import { checkReplyQuote } from "./reply-quote";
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
export type StudyRequestData = z.infer<typeof RequestInput>;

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

/** Checks a request and returns what Uzywa needs to answer it in the call. */
export const resolveStudyRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(RequestInput, data))
  .handler(async ({ data, context }): Promise<StudyRequestResult> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    const { resolveRequest } = await import("./study-request.server");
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
    const { resolveRequest } = await import("./study-request.server");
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
    const { takeQuota } = await import("./study-request.server");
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
        const { takeQuota } = await import("./study-request.server");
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
