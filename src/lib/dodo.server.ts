// Dodo Payments on the server: the API key, the payment mode and the webhook key are read from
// server secrets only (Lovable Cloud / Supabase secrets), never from the browser or a VITE_ value.
//   DODO_PAYMENTS_API_KEY        the API key of the mode below (a test key while testing)
//   DODO_PAYMENTS_WEBHOOK_KEY    the signing key of the webhook endpoint registered in Dodo
//   DODO_PAYMENTS_ENVIRONMENT    "test_mode" (default) or "live_mode"
import { readServerRuntimeSecret } from "./config.server.ts";
import { payEnvFromSetting, verifyStandardWebhook, type PayEnv } from "./dodo-payments.ts";

export type { PayEnv };

const DODO_API_BASE_URLS: Record<PayEnv, string> = {
  sandbox: "https://test.dodopayments.com",
  live: "https://live.dodopayments.com",
};

// Lovable Cloud gives secrets to the Worker per request (config.server.ts), not in process.env,
// so read them the same way as every other server secret.
const getEnv = (key: string): string => {
  const value = readServerRuntimeSecret(key);
  if (!value) throw new Error(`${key} is not configured`);
  return value;
};

/** The payment mode every checkout runs in, from DODO_PAYMENTS_ENVIRONMENT (test by default). */
export function dodoEnvironment(): PayEnv {
  return payEnvFromSetting(readServerRuntimeSecret("DODO_PAYMENTS_ENVIRONMENT"));
}

/**
 * A request to Dodo's API in `env`. Only paths on Dodo's own host are allowed and redirects are
 * refused, so the API key can never be sent anywhere else.
 */
export async function dodoFetch(env: PayEnv, path: string, init?: RequestInit): Promise<Response> {
  const baseUrl = DODO_API_BASE_URLS[env];
  if (!baseUrl || !path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Invalid payment API request");
  }
  const url = new URL(path, baseUrl);
  if (url.origin !== baseUrl) throw new Error("Invalid payment API request");
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");
  headers.set("Authorization", `Bearer ${getEnv("DODO_PAYMENTS_API_KEY")}`);
  // Cloudflare Workers refuse redirect: "error" (it needs a compatibility flag), so redirects are
  // not followed ("manual") and any redirect answer is treated as a failure: the key never leaves
  // Dodo's own host.
  const response = await fetch(url, { ...init, headers, redirect: "manual" });
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw new Error("Payment API answered with a redirect");
  }
  return response;
}

/** A JSON request to Dodo that throws a short error (with Dodo's status) when it fails. */
export async function dodoJson<T = unknown>(
  env: PayEnv,
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  const { timeoutMs = 15_000, ...rest } = init ?? {};
  const response = await dodoFetch(env, path, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  const text = await response.text();
  if (!response.ok) {
    const err = new Error(
      `Dodo ${rest.method ?? "GET"} ${path.split("?")[0]} failed (${response.status})`,
    );
    (err as Error & { status?: number; detail?: string }).status = response.status;
    (err as Error & { status?: number; detail?: string }).detail = text.slice(0, 300);
    throw err;
  }
  return (text ? JSON.parse(text) : null) as T;
}

/** The HTTP status of a failed dodoJson call, if any. */
export function dodoStatus(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status;
}

/** Dodo's own words about a failed request (for server logs and admin messages only). */
export function dodoDetail(error: unknown): string {
  const detail = (error as { detail?: string } | null)?.detail;
  if (!detail) return error instanceof Error ? error.message : "Payment service error";
  try {
    const body = JSON.parse(detail);
    return String(body?.message ?? body?.error ?? detail).slice(0, 200);
  } catch {
    return detail.slice(0, 200);
  }
}

/** Checks a webhook from Dodo against DODO_PAYMENTS_WEBHOOK_KEY; returns the parsed event. */
export async function verifyDodoWebhook(req: Request): Promise<{
  id: string;
  type: string;
  data: Record<string, unknown>;
}> {
  const body = await req.text();
  const id = req.headers.get("webhook-id");
  const ok = await verifyStandardWebhook(
    {
      id,
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    body,
    getEnv("DODO_PAYMENTS_WEBHOOK_KEY"),
  );
  if (!ok || !id) throw new Error("Webhook signature did not match");
  const event = JSON.parse(body) as { type?: unknown; data?: unknown };
  if (typeof event?.type !== "string" || !event.data || typeof event.data !== "object")
    throw new Error("Webhook body is not a Dodo event");
  return { id, type: event.type, data: event.data as Record<string, unknown> };
}
