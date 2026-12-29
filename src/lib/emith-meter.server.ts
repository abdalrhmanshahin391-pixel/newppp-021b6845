/**
 * Emith requests by what each answer really cost (Dec 19 2026;
 * 20261219140000_emith_token_metering.sql). One request is worth a fixed amount of the model's
 * real price ($0.001 by default, set on the admin page), counted in thousandths.
 *
 *   const meter = await startEmithMeter(context, "page_translate");
 *   if (!meter.ok) return { ok: false, message: meter.message };
 *   return meter.run(async (fetch) => { …ask the model with this fetch…; return result; });
 *
 * Before the model is asked, a little is kept aside with the learner's own client (emith_hold, so
 * a learner can only ever take from their own account). The `fetch` handed to `run` reads the
 * tokens every answer reports. When `run` ends, the server settles with the real tokens
 * (emith_settle, the server's own key only): what was kept aside and not used goes back; an answer
 * that failed (its result is not `{ ok: true }`) costs the learner nothing. A retry because our
 * own check refused an answer (`discardLast`) is not charged either.
 *
 * Until the database file is applied, the older fixed amounts are taken instead, so publishing the
 * site first changes nothing.
 */

import { readModelUsage, type EmithUsage } from "./emith-usage.ts";
import { usedUpText } from "./groq-requests.ts";
import {
  GROQ_REQUESTS_UNAVAILABLE_TEXT,
  groqSlowDownText,
  isAdminLearner,
  takeGroqRequestFor,
} from "./groq-requests.server.ts";

/** Every tool that asks Emith's model, as the admin page names them. */
export const EMITH_TOOLS = [
  "page_translate",
  "page_explain",
  "book_text",
  "book_cards",
  "book_mcq",
  "study_text",
  "study_reply",
  "study_ask",
  "cards",
  "mcq",
  "coach",
  "word_game",
  "whiteboard",
  "talk_board",
  "call_board",
  // Tools that ask a model outside Emith's own: counted only without a plan (startPlanlessMeter).
  "phrase",
  "speech_check",
  "lecture",
  "card_import",
] as const;
export type EmithTool = (typeof EMITH_TOOLS)[number];

/** What each tool took before (whole requests): used only until the database file is applied. */
export const EMITH_LEGACY_AMOUNT: Record<EmithTool, number> = {
  page_translate: 10,
  page_explain: 3,
  book_text: 1,
  book_cards: 1,
  book_mcq: 1,
  study_text: 1,
  study_reply: 1,
  study_ask: 1,
  cards: 1,
  mcq: 1,
  coach: 1,
  word_game: 1,
  whiteboard: 1,
  talk_board: 1,
  call_board: 5,
  phrase: 1,
  speech_check: 1,
  lecture: 5,
  card_import: 2,
};

type Fetch = typeof globalThis.fetch;

type Rpc = (
  name: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data?: unknown; error: unknown }>;

export type EmithMeterContext = {
  supabase: {
    rpc: Rpc;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    from?: (table: string) => any;
  };
  userId?: string;
};

/** The server's own call to settle (the learner cannot call emith_settle). */
export type SettleRpc = (args: Record<string, unknown>) => Promise<{ error: unknown }>;

export type EmithMeterRefusal = {
  ok: false;
  reason: "used" | "slow" | "unavailable";
  message: string;
};

export type EmithMeter = {
  ok: true;
  /** The answers' tokens so far (charged ones only), for the logs and tests. */
  usage(): EmithUsage | null;
  /** Our own check refused the last answer and asks again: that answer is not charged. */
  discardLast(): void;
  /**
   * Ask the model with the metered fetch, then settle. The learner pays only when the result was
   * delivered: `{ ok: true }`, or what `delivered` says for results of another shape.
   */
  run<T>(work: (fetch: Fetch) => Promise<T>, delivered?: (result: T) => boolean): Promise<T>;
};

const errorText = (error: unknown) => String((error as { message?: unknown })?.message ?? error);

/** The database file is not applied yet (the function is missing). */
const missingFunction = (text: string, code: unknown) =>
  code === "PGRST202" || code === "42883" || /emith_hold|could not find the function/i.test(text);

function refusal(error: unknown): EmithMeterRefusal | null {
  const text = errorText(error);
  if (/groq_requests_used/.test(text))
    return { ok: false, reason: "used", message: usedUpText(error) };
  if (/groq_requests_slow_down/.test(text))
    return {
      ok: false,
      reason: "slow",
      message: groqSlowDownText(Number((error as { details?: unknown })?.details)),
    };
  return null;
}

/** Add several answers' tokens. */
export function addUsage(all: (EmithUsage | null)[]): EmithUsage | null {
  const known = all.filter((u): u is EmithUsage => !!u);
  if (!known.length) return null;
  return known.reduce((sum, u) => ({
    input: sum.input + u.input,
    cached: sum.cached + u.cached,
    output: sum.output + u.output,
    reasoning: sum.reasoning + u.reasoning,
  }));
}

/** The tokens of a streamed answer: the last piece that reports usage. */
export function usageFromStreamText(text: string): EmithUsage | null {
  let found: EmithUsage | null = null;
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]" || !/usage/.test(data)) continue;
    try {
      found = readModelUsage(JSON.parse(data)) ?? found;
    } catch {
      // A broken piece says nothing about the tokens.
    }
  }
  return found;
}

/** The tokens a response reports, read from a copy so the caller still reads the answer itself. */
async function responseUsage(response: Response): Promise<EmithUsage | null> {
  try {
    const copy = response.clone();
    const type = response.headers.get("content-type") ?? "";
    if (type.includes("text/event-stream")) return usageFromStreamText(await copy.text());
    return readModelUsage(await copy.json());
  } catch {
    return null;
  }
}

async function defaultSettle(args: Record<string, unknown>): Promise<{ error: unknown }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await (supabaseAdmin as any).rpc("emith_settle", args)) as { error: unknown };
}

/** A meter that only runs the work (admins when the counter is down, or the older fixed take). */
function plainMeter(): EmithMeter {
  return {
    ok: true,
    usage: () => null,
    discardLast: () => {},
    run: (work) => work((input, init) => fetch(input, init)),
  };
}

/**
 * Keep a little aside for one answer of `tool`, or say why not (the same messages as before:
 * used up, too many at once, the counter unreachable). Admins are never held back.
 */
export async function startEmithMeter(
  context: EmithMeterContext,
  tool: EmithTool,
  deps: {
    settle?: SettleRpc;
    fetch?: Fetch;
    log?: (message: string, detail?: unknown) => void;
  } = {},
): Promise<EmithMeter | EmithMeterRefusal> {
  const log = deps.log ?? ((message, detail) => console.error(message, detail ?? ""));
  let hold: { id?: unknown; unlimited?: unknown } | null = null;
  let last: unknown = null;
  for (let attempt = 0; attempt < 2 && !hold; attempt++) {
    const { data, error } = await context.supabase.rpc("emith_hold", { p_tool: tool });
    if (!error && data && typeof data === "object") {
      hold = data as { id?: unknown };
      break;
    }
    last = error;
    const refused = refusal(error);
    if (refused) return refused;
    const text = errorText(error);
    if (missingFunction(text, (error as { code?: unknown })?.code)) {
      // The database file is not applied yet: the older fixed amount, exactly as before.
      const taken = await takeGroqRequestFor(context, EMITH_LEGACY_AMOUNT[tool]);
      return taken.ok ? plainMeter() : taken;
    }
  }
  if (!hold) {
    log("Emith meter: hold unavailable", errorText(last).slice(0, 200));
    // Admins are never held back, even then (as takeGroqRequestFor does).
    if (context.userId && (await isAdminLearner(context.supabase, context.userId)))
      return plainMeter();
    return { ok: false, reason: "unavailable", message: GROQ_REQUESTS_UNAVAILABLE_TEXT };
  }

  const callId = typeof hold.id === "string" ? hold.id : null;
  const settle = deps.settle ?? defaultSettle;
  const baseFetch: Fetch = deps.fetch ?? ((input, init) => fetch(input, init));
  // Every answer the model gave: its tokens (read in the background) and whether it is charged.
  const answers: {
    usage: Promise<EmithUsage | null>;
    charged: boolean;
    read?: EmithUsage | null;
  }[] = [];
  let calls = 0;

  const meteredFetch: Fetch = async (input, init) => {
    calls += 1;
    const response = await baseFetch(input, init);
    // A refused or failed call is not charged (the provider does not bill it either).
    if (response.ok) answers.push({ usage: responseUsage(response), charged: true });
    return response;
  };

  let settled = false;
  const meter: EmithMeter = {
    ok: true,
    usage: () => addUsage(answers.filter((a) => a.charged).map((a) => a.read ?? null)),
    discardLast: () => {
      const lastAnswer = answers[answers.length - 1];
      if (lastAnswer) lastAnswer.charged = false;
    },
    async run(work, isDelivered) {
      let result: unknown = null;
      let finished = false;
      try {
        result = await work(meteredFetch);
        finished = true;
        return result as Awaited<ReturnType<typeof work>>;
      } finally {
        if (!settled && callId && context.userId) {
          settled = true;
          for (const answer of answers) answer.read = await answer.usage;
          const delivered =
            finished &&
            (isDelivered
              ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
                isDelivered(result as any)
              : !!result && (result as { ok?: unknown }).ok === true);
          const charged = answers.filter((a) => a.charged);
          // A delivered answer whose tokens could not be read: the database keeps what was set aside.
          const usage = charged.some((a) => !a.read) ? null : addUsage(charged.map((a) => a.read!));
          const args = {
            p_call: callId,
            p_user: context.userId,
            p_input: usage?.input ?? null,
            p_cached: usage?.cached ?? null,
            p_output: usage?.output ?? null,
            p_reasoning: usage?.reasoning ?? null,
            p_model_calls: calls,
            p_delivered: delivered,
          };
          try {
            const { error } = await settle(args);
            if (error) log("Emith meter: settle failed", errorText(error).slice(0, 200));
          } catch (cause) {
            log("Emith meter: settle failed", errorText(cause).slice(0, 200));
          }
        }
      }
    },
  };
  return meter;
}

/**
 * For the tools that ask a model outside Emith's own (the meaning of a tapped word, a lecture's
 * questions, cards from a file, a recorded sentence): a subscriber uses them as before, uncounted;
 * without a plan each answer takes Emith requests by its length, so the site stays open to everyone
 * and still stops when the requests are used up.
 */
export async function startPlanlessMeter(
  context: EmithMeterContext & { userId: string },
  tool: EmithTool,
): Promise<EmithMeter | EmithMeterRefusal> {
  const { isSubscriber } = await import("./service-access.server.ts");
  if (await isSubscriber(context.supabase, context.userId)) return plainMeter();
  return startEmithMeter(context, tool);
}
