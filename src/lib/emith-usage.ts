/**
 * What one answer from Emith's model really used and cost (Dec 2026). The provider reports the
 * tokens with every answer: `usage` on a plain answer, and on the last piece of a streamed one
 * (`usage`, or `x_groq.usage`). Output tokens include the hidden thinking, which is paid as output.
 * Pure, so the admin model comparison and the metering read tokens and cost the same way.
 */

export type EmithUsage = {
  /** Every input token, cached ones included. */
  input: number;
  /** The part of the input the provider read from its cache (cheaper). */
  cached: number;
  /** Every output token, the hidden thinking included. */
  output: number;
  /** The hidden thinking (already counted in output). */
  reasoning: number;
};

/** Dollars per million tokens. */
export type ModelPrice = { input: number; cached: number; output: number };

const count = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/** The tokens an answer reports, or null when it reports none. */
export function readModelUsage(answer: unknown): EmithUsage | null {
  if (!answer || typeof answer !== "object") return null;
  const body = answer as { usage?: unknown; x_groq?: { usage?: unknown } };
  const usage = (body.usage ?? body.x_groq?.usage) as
    | {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        prompt_tokens_details?: { cached_tokens?: unknown } | null;
        completion_tokens_details?: { reasoning_tokens?: unknown } | null;
      }
    | null
    | undefined;
  if (!usage || typeof usage !== "object") return null;
  const input = count(usage.prompt_tokens);
  const output = count(usage.completion_tokens);
  if (!input && !output) return null;
  return {
    input,
    cached: Math.min(input, count(usage.prompt_tokens_details?.cached_tokens)),
    output,
    reasoning: Math.min(output, count(usage.completion_tokens_details?.reasoning_tokens)),
  };
}

/** The answer's real cost in dollars: uncached input, cached input and output at their prices. */
export function usageCostUsd(usage: EmithUsage, price: ModelPrice): number {
  const fresh = Math.max(0, usage.input - usage.cached);
  return (fresh * price.input + usage.cached * price.cached + usage.output * price.output) / 1e6;
}
