// The free conversation's sentence panel: one answer (the correction with the casual way on the
// first tap, or the slang / professional way when asked; for an Arabic line, the way to say it in
// the language being learned), counted by the answer's real tokens (emith-meter.server.ts). See src/lib/sentence-coach.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { LANGUAGE_CODE_PATTERN } from "@/lib/learning-language";
import {
  COACH_MARKS,
  COACH_MAX_CHARS,
  COACH_STYLES,
  coachPrompt,
  readCoachAnswer,
  type CoachAnswer,
} from "@/lib/sentence-coach";
import { answerTokens } from "@/lib/study/study-text-prompt";
import { LearnerCode } from "@/lib/translate/answer-language";

const Input = z.object({
  sentence: z.string().trim().min(1).max(COACH_MAX_CHARS),
  style: z.enum(COACH_STYLES as [string, ...string[]]),
  first: z.boolean(),
  mark: z.enum(COACH_MARKS).nullable(),
  explanation: LearnerCode,
  /** The language being learned ("en", "de"…); older pages do not send it. */
  learning: z.string().regex(LANGUAGE_CODE_PATTERN).nullable().optional(),
  /** The learner's own language (Settings); older pages do not send it: Arabic. */
  learner: LearnerCode.optional(),
});

export type CoachResult = { ok: true; answer: CoachAnswer } | { ok: false; message: string };

const LATE = "ما زبطت هلأ. جرّب مرة ثانية.";
const LATE_EN = "That didn't work just now. Try again.";

export const coachSentence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<CoachResult> => {
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const en = Boolean(data.learner && data.learner !== "ar");
    const late = en ? LATE_EN : LATE;
    if ((data.sentence.match(/\p{L}/gu)?.length ?? 0) < 2)
      return { ok: false, message: en ? "That sentence is too short." : "هاي الجملة قصيرة كتير." };
    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key)
      return {
        ok: false,
        message: en
          ? "Uzywa isn't available right now. Try again in a bit."
          : "يوزيوا مش متاحة هلأ. جرّب كمان شوي.",
      };
    const { startEmithMeter } = await import("@/lib/emith-meter.server");
    const meter = await startEmithMeter(context, "coach");
    if (!meter.ok) return { ok: false, message: meter.message };
    return meter.run(async (fetch): Promise<CoachResult> => {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "openai/gpt-oss-120b",
            temperature: 0.3,
            max_completion_tokens: answerTokens(data.explanation, 1500),
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: coachPrompt(
                  data.style as (typeof COACH_STYLES)[number],
                  data.first,
                  data.explanation,
                  data.mark,
                  data.learning ?? null,
                  data.learner ?? "ar",
                ),
              },
              { role: "user", content: `SENTENCE: ${data.sentence}` },
            ],
          }),
          signal: AbortSignal.timeout(20_000),
        });
        if (response.status === 429)
          return {
            ok: false,
            message: en
              ? "Uzywa is a bit busy. Try again in a moment."
              : "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
          };
        if (!response.ok) return { ok: false, message: late };
        const json = await response.json();
        const answer = readCoachAnswer(
          String(json?.choices?.[0]?.message?.content ?? ""),
          data.learning ?? "en",
          data.explanation,
        );
        return answer ? { ok: true, answer } : { ok: false, message: late };
      } catch {
        return { ok: false, message: late };
      }
    });
  });
