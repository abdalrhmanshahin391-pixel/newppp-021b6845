// Flashcards and four-option questions from what the learner selected in a study guide. The server
// checks the lesson and the selection and counts the request (resolveRequest), asks the model, and
// returns only what passes the checks in study-practice.ts. The study page displays the results
// for the current visit; nothing is stored. Previews by an admin count nothing.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { EmithMeter, EmithTool } from "@/lib/emith-meter.server";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { MAX_REQUEST_SEGMENTS } from "./study-resolve";
import {
  askPracticeModel,
  cleanMcqs,
  makeCards,
  mcqCount,
  mcqSystemPrompt,
  NO_CARDS_TEXT,
  NO_MCQ_TEXT,
  PRACTICE_FAILURE_TEXT,
  practiceUserMessage,
  type StudyCard,
  type StudyMcq,
} from "./study-practice";
import { LearnerCode } from "@/lib/translate/answer-language";
import { taughtName } from "@/lib/translate/prompt";
import { getRequestHeader } from "@tanstack/react-start/server";
import { languageFromCookie, type UiLanguage } from "@/lib/ui-language";

const PracticeInput = z.object({
  lessonId: z.string().uuid(),
  preview: z.boolean().default(false),
  requestId: z.string().uuid(),
  selection: z.object({
    segIds: z.array(z.string().max(24)).max(MAX_REQUEST_SEGMENTS),
    exact: z.string().max(4000),
    parts: z.array(z.string().max(4000)).max(MAX_REQUEST_SEGMENTS).optional(),
  }),
  /** Flashcards only: the selection's important words, or its whole sentences. */
  style: z.enum(["terms", "sentences"]).optional(),
  /** The learner's own language (Settings, «لغتك»): what meanings and questions are in. */
  learner: LearnerCode.optional(),
});

type Failure = { ok: false; code: string; message: string; retryAfter?: number };

/**
 * Emith requests for one answer, by its real tokens (emith-meter.server.ts); or why not: used up
 * (the practice window says so, with no retry), too many at once, or the counter unreachable.
 */
async function emithMeter(
  context: Parameters<typeof import("@/lib/emith-meter.server").startEmithMeter>[0],
  tool: EmithTool,
): Promise<EmithMeter | Failure> {
  const { startEmithMeter } = await import("@/lib/emith-meter.server");
  const meter = await startEmithMeter(context, tool);
  if (meter.ok) return meter;
  return meter.reason === "used"
    ? { ok: false, code: "emith_requests_used", message: meter.message }
    : { ok: false, code: "failed", message: meter.message };
}
export type CardsResult = { ok: true; cards: StudyCard[] } | Failure;
export type McqResult = { ok: true; questions: StudyMcq[] } | Failure;

function parse(data: unknown) {
  const result = PracticeInput.safeParse(data);
  if (!result.success) throw new Error("Bad request.");
  return result.data;
}

/**
 * The model's key, looked up before anything is counted: with no key the learner is told so and
 * the request does not use up their allowance. Keys saved only in the admin AI page are not
 * readable by the published site (it has no service-role key); the GROQ_API_KEY secret is.
 */
async function practiceKey(): Promise<string | null> {
  const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
  const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
  if (!key)
    console.warn(
      "Practice: no Groq key reachable from the website. Set the GROQ_API_KEY secret (a key saved only in the admin AI page cannot be read here).",
    );
  return key || null;
}

const NO_KEY: Failure = { ok: false, code: "no_key", message: PRACTICE_FAILURE_TEXT.no_key };

/** One JSON answer from the same model as Uzywa's written answers (see askPracticeModel). */
async function askModel(
  key: string,
  system: string,
  user: string,
  maxTokens: number,
  budgetMs: number | undefined,
  meter: { fetch: typeof fetch; wasted: () => void },
) {
  return askPracticeModel({
    fetch: meter.fetch,
    onWasted: meter.wasted,
    key,
    system,
    user,
    maxTokens,
    ...(budgetMs ? { budgetMs } : {}),
  });
}

/** Flashcards (a word or sentence and its meaning) from the selection. */
export const studyMakeCards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parse)
  .handler(async ({ data, context }): Promise<CardsResult> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const key = await practiceKey();
    if (!key) return NO_KEY;
    const { resolveRequest } = await import("./study-request.server");
    const outcome = await resolveRequest(
      context,
      { ...data, action: "make_cards", channel: "text" },
      ui,
    );
    if ("result" in outcome) return outcome.result as Failure;
    const meter = await emithMeter(context, "cards");
    if (!meter.ok) return meter;
    return meter.run(async (fetch) => {
      const ask = { fetch, wasted: meter.discardLast };
      const { quote, context: lessonContext } = outcome.resolved;
      const style = data.style;
      const made = await makeCards({
        ask: (system, user, budgetMs) => askModel(key, system, user, 3500, budgetMs, ask),
        quote,
        context: lessonContext,
        // Word cards come from the selection only; a sentence card may also be an example sentence
        // of a selected rule, from the lines around it.
        checkText: style === "terms" ? quote : `${quote}\n${lessonContext}`,
        style,
        learner: data.learner,
        taught: taughtName(outcome.lesson.taught),
      });
      if (!made.ok)
        return { ok: false, code: made.reason, message: PRACTICE_FAILURE_TEXT[made.reason] };
      if (!made.cards.length) return { ok: false, code: "no_cards", message: NO_CARDS_TEXT };
      return { ok: true, cards: made.cards };
    });
  });

/** Questions with four options and one right answer, from the selection. */
export const studyMakeMcq = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parse)
  .handler(async ({ data, context }): Promise<McqResult> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const key = await practiceKey();
    if (!key) return NO_KEY;
    const { resolveRequest } = await import("./study-request.server");
    const outcome = await resolveRequest(
      context,
      { ...data, action: "make_mcq", channel: "text" },
      ui,
    );
    if ("result" in outcome) return outcome.result as Failure;
    const meter = await emithMeter(context, "mcq");
    if (!meter.ok) return meter;
    return meter.run(async (fetch) => {
      const ask = { fetch, wasted: meter.discardLast };
      const { quote, context: lessonContext } = outcome.resolved;
      const count = mcqCount(quote);
      const asked = await askModel(
        key,
        mcqSystemPrompt(count, data.learner, taughtName(outcome.lesson.taught)),
        practiceUserMessage(quote, lessonContext),
        4000,
        undefined,
        ask,
      );
      if (!asked.ok)
        return { ok: false, code: asked.reason, message: PRACTICE_FAILURE_TEXT[asked.reason] };
      const questions = cleanMcqs(asked.reply, count);
      if (!questions.length) return { ok: false, code: "no_questions", message: NO_MCQ_TEXT };
      return { ok: true, questions };
    });
  });
