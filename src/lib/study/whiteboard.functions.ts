import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { ASSISTANT_IDENTITY_PROMPT } from "@/lib/brand";
import { askPracticeModel, practiceFailureText } from "./study-practice";
import { plainBoardReply, readBoardReply, readFirstBoardRow } from "./board-reply";
import type { BoardStep } from "./whiteboard";
import { MAX_REQUEST_SEGMENTS } from "./study-resolve";
import { boardDirection, boardLanguage } from "./whiteboard-prompt";
import { cleanLearnerLanguage } from "@/lib/learner-language";
import { ExplanationCode, languageName, LearnerCode } from "@/lib/translate/answer-language";
import { taughtName } from "@/lib/translate/prompt";
import { getRequestHeader } from "@tanstack/react-start/server";
import { languageFromCookie, pickText as say, type UiLanguage } from "@/lib/ui-language";

const input = z.object({
  lessonId: z.string().uuid(),
  preview: z.boolean(),
  selection: z.object({
    segIds: z.array(z.string().max(24)).min(1).max(MAX_REQUEST_SEGMENTS),
    exact: z.string().max(4000),
    parts: z.array(z.string().max(4000)).max(MAX_REQUEST_SEGMENTS).optional(),
  }),
  language: ExplanationCode,
  /** The learner's own language («لغتك»). */
  learner: LearnerCode.default("ar"),
  index: z.number().int().min(0).max(2),
  previous: z.array(z.string().max(1200)).max(5),
  question: z.string().trim().max(300),
});

/**
 * What happened to the step's voice: "on" spoken (and charged), "call" silent because an open call
 * holds the time, "none" silent because the plan has no voice time, "over" the time ran out (the
 * board stops), "off" silent because the voice or the time could not be read.
 */
export type BoardVoiceNote = "on" | "call" | "none" | "over" | "off";

export const BOARD_TIME_OVER_TEXT = "خلص وقتك ولا يمكنك الإكمال.";

/** Said when the plan has no whiteboard (the Uzywa Lite plans): kind, and points to the plans. */
export const BOARD_NOT_IN_PLAN_TEXT =
  "شرح السبورة مش ضمن باقتك. باقي الدروس والكتب وإيمث معك، وإذا حابب السبورة بتلاقيها بباقات الصوت.";

type Completion =
  | {
      ok: true;
      step: BoardStep;
      audio: Promise<string | null> | null;
      voice: Promise<BoardVoiceNote>;
    }
  | { ok: false; message: string };

type Result =
  | { ok: false; message: string; timeOver?: boolean; notInPlan?: boolean }
  | {
      ok: true;
      previewStep: Promise<BoardStep | null>;
      completion: Promise<Completion>;
    };

// Only server-generated narration from an authorized, quota-counted lesson request is synthesized.
// Returns the MP3 as base64, not yet playable: it reaches the learner only once it is charged.
async function narrate(text: string, language: string) {
  try {
    // The production voice credential lives on the voice worker. This action creates no call.
    const { modalControl } = await import("@/lib/free-talk.server");
    const result = await modalControl("whiteboard-narration", { text, language });
    return typeof result.audio === "string" &&
      result.audio.length > 0 &&
      result.audio.length <= 1_400_000
      ? result.audio
      : null;
  } catch {
    return null;
  }
}

/**
 * The clip goes to the learner only after its exact length (read from the MP3's own frames) has
 * been taken from their voice time, once (`ref`). Anything unclear means no sound, never free sound.
 */
async function charged(
  userId: string,
  ref: string,
  audio: Promise<string | null>,
): Promise<{ src: string | null; voice: BoardVoiceNote }> {
  try {
    const base64 = await audio;
    if (!base64) return { src: null, voice: "off" };
    const [{ mp3DurationMs }, { chargeBoardVoice }] = await Promise.all([
      import("@/lib/free-talk-audio"),
      import("@/lib/free-talk.server"),
    ]);
    const milliseconds = mp3DurationMs(Buffer.from(base64, "base64"));
    if (!milliseconds) return { src: null, voice: "off" };
    const result = await chargeBoardVoice(userId, milliseconds, ref);
    if (result.charged) return { src: "data:audio/mpeg;base64," + base64, voice: "on" };
    return {
      src: null,
      voice: result.reason === "call" ? "call" : result.reason === "none" ? "none" : "over",
    };
  } catch {
    return { src: null, voice: "off" };
  }
}

export const studyBoardStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data, context }): Promise<Result> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    // The Uzywa Lite plans leave the whiteboard out: refuse before anything is read or counted.
    const { planIncludes } = await import("@/lib/quota.server");
    if (!(await planIncludes(context.userId, "feature_whiteboard")))
      return { ok: false, message: BOARD_NOT_IN_PLAN_TEXT, notInPlan: true };
    const { resolveRitaV3Key } = await import("@/lib/rita-provider-key.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key)
      return {
        ok: false,
        message: say(
          ui,
          "The whiteboard explanation isn't available right now.",
          "خدمة شرح السبورة غير متاحة حاليًا.",
        ),
      };
    const requestId = crypto.randomUUID();
    const { resolveRequest } = await import("./study-request.server");
    const checked = await resolveRequest(
      context,
      { ...data, requestId, action: "explain", channel: "text" },
      ui,
    );
    if ("result" in checked)
      return {
        ok: false,
        message:
          checked.result && !checked.result.ok
            ? checked.result.message
            : say(ui, "Couldn't open the passage.", "تعذّر فتح الفقرة."),
      };
    const { quote, context: surrounding } = checked.resolved;
    const language = boardLanguage(data.language, data.learner, data.question);
    const spokenHere = language === "ar" || language === "en";
    // The board's voice takes from the same time as calls. Used up: stop before spending anything.
    // It speaks Arabic and English: in another language the board is read, and takes no time.
    const { boardVoice } = await import("@/lib/free-talk.server");
    const voice = spokenHere ? await boardVoice(context.userId) : "off";
    if (voice === "over") return { ok: false, message: BOARD_TIME_OVER_TEXT, timeOver: true };
    const speaks = voice === "on";
    // Emith requests by the step's real tokens (emith-meter.server.ts), settled when it is done.
    const { startEmithMeter } = await import("@/lib/emith-meter.server");
    const meter = await startEmithMeter(context, "whiteboard");
    if (!meter.ok) return { ok: false, message: meter.message };
    const discardLast = meter.discardLast;
    let meteredFetch: typeof fetch = (url, init) => fetch(url, init);
    const failure = (reason: Parameters<typeof practiceFailureText>[0]) =>
      practiceFailureText(reason, cleanLearnerLanguage(data.learner));
    const request = {
      key,
      fetch: (url: RequestInfo | URL, init?: RequestInit) => meteredFetch(url, init),
      onWasted: discardLast,
      system:
        ASSISTANT_IDENTITY_PROMPT +
        "\n" +
        boardDirection(language, taughtName(checked.lesson.taught)),
      maxTokens: spokenHere ? 2400 : 3600,
      plainReply: plainBoardReply,
      user: JSON.stringify({
        quote,
        surrounding,
        language: spokenHere ? language : languageName(language),
        goal: data.question
          ? "Answer the exact question about this section"
          : [
              "Notice the pattern in the quote",
              "Explain how the quoted example works",
              "Apply the same idea to one new example",
            ][data.index],
        previous: data.previous,
        question: data.question,
      }),
    };
    const heading = language === "ar" ? "شرح الفقرة" : "Passage explanation";
    let showFirst!: (step: BoardStep | null) => void;
    const previewStep = new Promise<BoardStep | null>((resolve) => {
      showFirst = resolve;
    });
    let sent = false;
    let spoken: { text: string; audio: Promise<string | null> } | undefined;
    function onPartial(text: string) {
      if (sent || text.length > 6000) return;
      const first = readFirstBoardRow(text, heading);
      if (!first) return;
      sent = true;
      showFirst(first);
      if (speaks && first.narration.length <= 440)
        spoken = { text: first.narration, audio: narrate(first.narration, language) };
    }
    async function complete(): Promise<Completion> {
      const asked = await askPracticeModel({ ...request, onPartial });
      if (!asked.ok) return { ok: false, message: failure(asked.reason) };
      let step = readBoardReply(asked.reply, heading);
      if (!step) {
        // The first answer could not be used: the learner pays only for the one that is.
        discardLast();
        const retry = await askPracticeModel({
          ...request,
          budgetMs: 10000,
          system:
            request.system +
            '\nSimplify the answer. Return {"title":"...","narration":"a direct answer","rows":["short example"]}.',
        });
        if (!retry.ok) return { ok: false, message: failure(retry.reason) };
        step = readBoardReply(retry.reply, heading);
      }
      if (!step)
        return {
          ok: false,
          message: say(
            ui,
            "Couldn't read the explanation. Try again.",
            "تعذّر قراءة الشرح. جرّب مرة ثانية.",
          ),
        };
      if (!speaks) return { ok: true, step, audio: null, voice: Promise.resolve(voice) };
      if (step.narration.length > 440)
        return { ok: true, step, audio: null, voice: Promise.resolve<BoardVoiceNote>("off") };
      // Only the clip the learner gets is charged (an early clip for a changed sentence is not).
      const clip = charged(
        context.userId,
        `board:${requestId}`,
        spoken?.text === step.narration ? spoken.audio : narrate(step.narration, language),
      );
      return {
        ok: true,
        step,
        audio: clip.then((result) => result.src),
        voice: clip.then((result) => result.voice),
      };
    }
    const completion = meter
      .run((fetch) => {
        meteredFetch = fetch;
        return complete();
      })
      .catch((): Completion => ({ ok: false, message: failure("failed") }))
      .finally(() => showFirst(null));
    return { ok: true, previewStep, completion };
  });
