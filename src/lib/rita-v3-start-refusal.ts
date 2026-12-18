/**
 * The voice client shows only a refusal's `info` (or `detail`), so every refusal carries its code
 * there ("voice_not_available_for_language: …"); the page then names the real reason instead of a
 * generic "the connection stopped". A plain-text refusal (401) becomes JSON for the same reason.
 *
 * A refusal leaves the website for the browser, so it never names the services behind the voice:
 * the codes and texts that do (they stay in the server's logs and diagnostics) become a few plain
 * public ones, and the server-side fields (models, upstream status, request ids) are dropped.
 */

/** Server-side fields that never go to the browser. */
const INTERNAL_FIELDS = ["models", "requestId", "upstreamStatus", "fallbackUsed", "providerSessionId"];

/** Words that name a service behind the voice; a text that holds one is replaced. */
const SERVICE_WORDS =
  /groq|cartesia|soniox|pipecat|modal|gemini|openai|daily|gpt|llama|whisper|sonic|stt-rt|lovable|secret|token|api[ _-]?key/i;

const PUBLIC_TEXT: Record<string, string> = {
  voice_auth_rejected: "The voice service rejected the connection.",
  voice_start_timeout: "The voice service did not answer in time. Try again.",
  voice_network_error: "The voice connection could not be made. Try again.",
  voice_start_unavailable: "The voice service is not ready right now. Try again shortly.",
};

/** The code the browser sees for an internal start-failure code. */
export function publicVoiceCode(code: string): string {
  if (/^(modal_worker_auth_rejected|pipecat_public_key_rejected|provider_auth_failed)$/.test(code))
    return "voice_auth_rejected";
  if (code === "modal_start_timeout") return "voice_start_timeout";
  if (code === "modal_network_error") return "voice_network_error";
  if (
    /^(modal_|pipecat_|provider_|agent_|secrets_|capacity_|cold_start)/.test(code) ||
    code === "free_talk_worker_not_enforcing"
  )
    return "voice_start_unavailable";
  return code;
}

export async function withRefusalInfo(response: Response): Promise<Response> {
  if (response.ok) return response;
  const text = await response.clone().text();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = {
      ok: false,
      code: response.status === 401 ? "unauthorized" : "start_refused",
      message: text,
    };
  }
  const internalCode = typeof body.code === "string" ? body.code : "";
  const code = internalCode ? publicVoiceCode(internalCode) : "";
  const fields = INTERNAL_FIELDS.filter((field) => field in body);
  const texts = ["message", "info", "detail"].filter((field) => typeof body[field] === "string");
  const named = texts.some((field) => SERVICE_WORDS.test(String(body[field])));
  const said = String(body.info ?? body.message ?? body.detail ?? "");
  // Nothing to hide and the code already leads the text: the refusal goes out as it is.
  if (!fields.length && !named && code === internalCode && (!code || said.startsWith(code)))
    return response;

  const clean: Record<string, unknown> = { ...body };
  for (const field of fields) delete clean[field];
  if (code) clean.code = code;
  if (code !== internalCode || named) {
    const plain = PUBLIC_TEXT[code] ?? "Could not start voice.";
    for (const field of texts) clean[field] = plain;
    if (!texts.length) clean.message = plain;
  }
  if (code) {
    const now = String(clean.info ?? clean.message ?? clean.detail ?? "");
    if (!now.startsWith(code)) clean.info = `${code}: ${now}`;
  }
  return Response.json(clean, { status: response.status });
}
