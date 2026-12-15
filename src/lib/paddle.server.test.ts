import assert from "node:assert/strict";
import { test } from "node:test";
import { gatewayFetch } from "./paddle.server.ts";

for (const [environment, origin, keyName] of [
  ["live", "https://api.paddle.com", "PADDLE_LIVE_API_KEY"],
  ["sandbox", "https://sandbox-api.paddle.com", "PADDLE_SANDBOX_API_KEY"],
] as const) {
  test(`${environment} uses the matching direct Paddle API`, async () => {
    const original = process.env[keyName];
    const originalFetch = globalThis.fetch;
    process.env[keyName] = "test-only-not-a-provider-credential";
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    globalThis.fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return Response.json({ data: [] });
    };
    try {
      await gatewayFetch(environment, "/prices?per_page=1", {
        headers: new Headers({ "X-Request-Id": "transport-test", Authorization: "invalid" }),
      });
      const call = calls[0];
      assert.ok(call, "Paddle request was made");
      assert.equal(call.url, `${origin}/prices?per_page=1`);
      const headers = new Headers(call.init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer test-only-not-a-provider-credential");
      assert.equal(headers.get("X-Request-Id"), "transport-test");
      assert.equal(headers.has("Lovable-API-Key"), false);
      assert.equal(headers.has("X-Connection-Api-Key"), false);
      assert.equal(call.init?.redirect, "error");
    } finally {
      globalThis.fetch = originalFetch;
      if (original === undefined) delete process.env[keyName];
      else process.env[keyName] = original;
    }
  });
}

test("rejects paths that could send account credentials to another host", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return Response.json({});
  };
  try {
    for (const path of [
      "https://example.com/prices",
      "//example.com/prices",
      "/\\example.com/prices",
    ]) {
      await assert.rejects(gatewayFetch("live", path), /Invalid Paddle API request/);
    }
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
