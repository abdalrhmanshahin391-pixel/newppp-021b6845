// The free conversation's study circle (Emith): «فهّمني» (every selected word taught in writing, as
// in the books), flashcards and four-option questions from what the learner selected on the grammar
// board or in the chat, counted by real tokens, as in the lessons. The words are the learner's own conversation (Uzywa wrote the board in their call), so the selection
// and the lines around it come from the page, capped in length (a whole table of the board fits,
// laid out in rows: free-talk-emith.ts); the checks on what comes back are the lessons'
// (study-practice.ts). Nothing is stored.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { EmithMeter, EmithTool } from "@/lib/emith-meter.server";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { wordLessonAnswer } from "@/lib/book-word-lesson";
import { MAX_PRACTICE_QUOTE } from "@/lib/free-talk-emith";
import { explainsInEnglish, MAX_TALK_CONTEXT, talkExplainRequest } from "@/lib/free-talk-explain";
import { MAX_CONTEXT_CHARS } from "@/lib/study/study-resolve";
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
} from "@/lib/study/study-practice";

const BoardInput = z.object({
  /** What was selected on the board or in the chat (a table's rows one per line). */
  quote: z.string().trim().min(1).max(MAX_PRACTICE_QUOTE),
  /** The lines around it (the board's title, section and row; the chat's line and the one before). */
  context: z.string().max(MAX_CONTEXT_CHARS).default(""),
  /** Flashcards only: the selection's important words, or its whole sentences. */
  style: z.enum(["terms", "sentences"]).optional(),
  /** The learner's own language (Settings): meanings and questions in English for "en". */
  learner: z.enum(["ar", "en"]).optional(),
});

type Failure = { ok: false; code: string; message: string };

/** The board's own card rule, with the meaning in the learner's language. */
function boardCardLine(learner: "ar" | "en" | undefined): string {
  const meaning = learner === "en" ? "its meaning in English" : "its Arabic meaning";
  return `\nFor this grammar board a rule itself can be a card, even without examples. Copy the selected rule or key term on the front and explain its use on the back. When the board pairs Arabic with the language being learned (a table with an Arabic column), the front is always the side in the language being learned and the back ${meaning}: never an Arabic phrase on the front.`;
}
export type BoardCardsResult = { ok: true; cards: StudyCard[] } | Failure;
export type BoardMcqResult = { ok: true; questions: StudyMcq[] } | Failure;

function parse(data: unknown) {
  const result = BoardInput.safeParse(data);
  if (!result.success) throw new Error("Bad request.");
  return result.data;
}

/** The model's key, looked up before anything is counted (no key: nothing is taken). */
async function practiceKey(): Promise<string | null> {
  const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
  const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
  return key || null;
}

const NO_KEY: Failure = { ok: false, code: "no_key", message: PRACTICE_FAILURE_TEXT.no_key };

/** Emith requests by the answer's real tokens (emith-meter.server.ts); the refusal when none is left. */
async function emithMeter(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: { supabase: any; userId?: string },
  tool: EmithTool,
): Promise<EmithMeter | Failure> {
  const { startEmithMeter } = await import("@/lib/emith-meter.server");
  const meter = await startEmithMeter(context, tool);
  if (meter.ok) return meter;
  return meter.reason === "used"
    ? { ok: false, code: "emith_requests_used", message: meter.message }
    : { ok: false, code: "failed", message: meter.message };
}

function ask(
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

const ExplainInput = BoardInput.pick({ quote: true, learner: true }).extend({
  /** Separate words from a table, not a text (free-talk-explain.ts). */
  list: z.boolean().default(false),
  context: z.string().max(MAX_TALK_CONTEXT).default(""),
  /** The language chosen on the wheel. */
  language: z.enum(["automatic", "ar", "en"]).default("automatic"),
});
export type BoardExplainResult = { ok: true; text: string } | Failure;

/** «فهّمني»: every selected word with its meaning, then what they say together, in writing. */
export const boardExplain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    const result = ExplainInput.safeParse(data);
    if (!result.success) throw new Error("Bad request.");
    return result.data;
  })
  .handler(async ({ data, context }): Promise<BoardExplainResult> => {
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const failed = (en: string, ar: string): Failure => ({
      ok: false,
      code: "failed",
      message: data.learner === "en" ? en : ar,
    });
    const key = await practiceKey();
    if (!key)
      return failed(
        "Uzywa isn't available right now. Try again in a bit.",
        "يوزيوا مش متاحة هلأ. جرّب كمان شوي.",
      );
    const meter = await emithMeter(context, "talk_board");
    if (!meter.ok) return meter;
    return meter.run(async (fetch): Promise<BoardExplainResult> => {
      const late = failed(
        "Uzywa took too long to answer. Try again.",
        "تأخرت يوزيوا بالرد. جرّب مرة ثانية.",
      );
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(talkExplainRequest(data)),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.status === 429)
          return failed(
            "Uzywa is a little busy. Try again in a moment.",
            "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
          );
        if (!response.ok) return late;
        const json = await response.json();
        const text = wordLessonAnswer(
          String(json?.choices?.[0]?.message?.content ?? "").trim(),
          data.quote,
          explainsInEnglish(data.language, data.learner),
          { list: data.list, mixed: data.learner === "en" },
        );
        return text ? { ok: true, text: text.slice(0, 8000) } : late;
      } catch {
        return late;
      }
    });
  });

/** Flashcards (a word or sentence from the board and its meaning). */
export const boardMakeCards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parse)
  .handler(async ({ data, context }): Promise<BoardCardsResult> => {
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const key = await practiceKey();
    if (!key) return NO_KEY;
    const meter = await emithMeter(context, "talk_board");
    if (!meter.ok) return meter;
    return meter.run(async (fetch) => {
      const metered = { fetch, wasted: meter.discardLast };
      const made = await makeCards({
        ask: (system, user, budgetMs) =>
          ask(
            key,
            // Dec 2026: "for Arabic selections copy the Arabic phrase" made a board's table of
            // Arabic | English give Arabic fronts with Arabic meanings. The front is always the
            // language being learned (cleanCards also drops an Arabic front).
            system + boardCardLine(data.learner),
            user,
            3500,
            budgetMs,
            metered,
          ),
        quote: data.quote,
        context: data.context,
        // Word cards come from the selection only; a sentence card may also be an example sentence
        // of a selected rule, from the lines around it.
        checkText: data.style === "terms" ? data.quote : `${data.quote}\n${data.context}`,
        style: data.style,
        learner: data.learner,
      });
      if (!made.ok)
        return { ok: false, code: made.reason, message: PRACTICE_FAILURE_TEXT[made.reason] };
      if (!made.cards.length) return { ok: false, code: "no_cards", message: NO_CARDS_TEXT };
      return { ok: true, cards: made.cards };
    });
  });

/** Questions with four options and one right answer, about the selection. */
export const boardMakeMcq = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parse)
  .handler(async ({ data, context }): Promise<BoardMcqResult> => {
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const key = await practiceKey();
    if (!key) return NO_KEY;
    const meter = await emithMeter(context, "talk_board");
    if (!meter.ok) return meter;
    return meter.run(async (fetch) => {
      const metered = { fetch, wasted: meter.discardLast };
      const count = mcqCount(data.quote);
      const asked = await ask(
        key,
        mcqSystemPrompt(count, data.learner),
        practiceUserMessage(data.quote, data.context),
        4000,
        undefined,
        metered,
      );
      if (!asked.ok)
        return { ok: false, code: asked.reason, message: PRACTICE_FAILURE_TEXT[asked.reason] };
      const questions = cleanMcqs(asked.reply, count);
      if (!questions.length) return { ok: false, code: "no_questions", message: NO_MCQ_TEXT };
      return { ok: true, questions };
    });
  });
