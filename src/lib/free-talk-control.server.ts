import { getServerRuntimeSecret } from "@/lib/config.server";
import { voiceRpc } from "@/lib/free-talk.server";
import { EMITH_BOARD_REQUESTS } from "@/lib/groq-requests";
import { supabaseAdmin } from "@/integrations/supabase/legacy-client.server";
import { timingSafeEqual } from "node:crypto";

/** A board's name from the worker: the call's own words, once per board. */
const BOARD_REF = /^[A-Za-z0-9:_-]{8,120}$/;

/**
 * A board's tokens from its length (Dec 19 2026). The call's model reports tokens for a whole
 * spoken turn, not for the board inside it, so the board's own text is counted: about 3 characters
 * a token for these boards (measured on German, English and Arabic boards with the model's own
 * tokenizer: 2.96 to 3.53), rounded up. An older worker sends no length: a usual board's 120.
 */
export function boardTokens(chars: unknown): number {
  const n = Number(chars);
  if (!Number.isFinite(n) || n <= 0) return BOARD_TOKENS_UNKNOWN;
  return Math.min(20000, Math.ceil(Math.min(n, 60000) / BOARD_CHARS_PER_TOKEN));
}
export const BOARD_CHARS_PER_TOKEN = 3;
export const BOARD_TOKENS_UNKNOWN = 120;

/** Charge one board; before the database file is applied, the older 5 requests. */
async function chargeBoard(sessionId: string, ref: string, chars: unknown): Promise<unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabaseAdmin as any).rpc("emith_board_charge", {
    p_session: sessionId,
    p_ref: ref,
    p_tokens: boardTokens(chars),
  });
  if (!error) return data;
  const missing =
    error.code === "PGRST202" || /could not find the function/i.test(String(error.message));
  if (!missing) {
    console.error("Uzywa board charge failed", { code: error.code, message: error.message });
    throw new Error("free_talk_unavailable");
  }
  return voiceRpc("emith_board_take", {
    p_session: sessionId,
    p_ref: ref,
    p_amount: EMITH_BOARD_REQUESTS,
  });
}

/** Trusted worker lifecycle, shared endpoint; a learner JWT never authorizes this branch. */
export async function handleFreeTalkControl(request: Request): Promise<Response> {
  const expected = Buffer.from((await getServerRuntimeSecret("MODAL_START_TOKEN")) || "");
  const supplied = Buffer.from(
    (request.headers.get("authorization") ?? "").replace(/^Bearer /, ""),
  );
  if (
    !expected.length ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return new Response("Unauthorized", { status: 401 });
  const body = await request.json().catch(() => null);
  if (
    !body ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(body.sessionId))
  )
    return new Response("Bad request", { status: 400 });
  try {
    const args = { p_session: body.sessionId };
    const reply = (data: object) =>
      Response.json({ quotaProtocol: 1, ...data }, { headers: { "Cache-Control": "no-store" } });
    if (body.action === "claim") return reply({ grant: await voiceRpc("free_talk_claim", args) });
    if (
      body.action === "bind" &&
      typeof body.callId === "string" &&
      body.callId.length > 0 &&
      body.callId.length < 200
    )
      return reply({ bound: await voiceRpc("free_talk_bind", { ...args, p_call: body.callId }) });
    if (body.action === "settle")
      return reply({ settled: await voiceRpc("free_talk_settle", args) });
    // A board written in a free conversation: its Emith requests by its own tokens, taken once
    // (the worker names it and sends its length).
    if (body.action === "board" && typeof body.ref === "string" && BOARD_REF.test(body.ref))
      return reply({ board: await chargeBoard(body.sessionId, body.ref, body.chars) });
    return new Response("Bad request", { status: 400 });
  } catch {
    return Response.json({ code: "free_talk_control_rejected" }, { status: 409 });
  }
}
