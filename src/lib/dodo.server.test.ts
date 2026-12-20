import assert from "node:assert/strict";
import { test } from "node:test";
import { dodoEnvironment, dodoFetch } from "./dodo.server.ts";

const KEY = "DODO_PAYMENTS_API_KEY";

for (const [environment, origin] of [
  ["live", "https://live.dodopayments.com"],
  ["sandbox", "https://test.dodopayments.com"],
] as const) {
  test(`${environment} uses Dodo's matching API host with the server key`, async () => {
    const original = process.env[KEY];
    const originalFetch = globalThis.fetch;
    process.env[KEY] = "test-only-not-a-provider-credential";
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    globalThis.fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return Response.json({ items: [] });
    };
    try {
      await dodoFetch(environment, "/products?page_size=1", {
        headers: new Headers({ "X-Request-Id": "transport-test", Authorization: "invalid" }),
      });
      const call = calls[0];
      assert.ok(call, "Dodo request was made");
      assert.equal(call.url, `${origin}/products?page_size=1`);
      const headers = new Headers(call.init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer test-only-not-a-provider-credential");
      assert.equal(headers.get("X-Request-Id"), "transport-test");
      assert.equal(call.init?.redirect, "manual");
    } finally {
      globalThis.fetch = originalFetch;
      if (original === undefined) delete process.env[KEY];
      else process.env[KEY] = original;
    }
  });
}

test("rejects paths that could send the API key to another host", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return Response.json({});
  };
  try {
    for (const path of [
      "https://example.com/products",
      "//example.com/products",
      "/\\example.com/products",
    ]) {
      await assert.rejects(dodoFetch("live", path), /Invalid payment API request/);
    }
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("without an API key nothing is sent", async () => {
  const original = process.env[KEY];
  const originalFetch = globalThis.fetch;
  delete process.env[KEY];
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return Response.json({});
  };
  try {
    await assert.rejects(
      dodoFetch("sandbox", "/products"),
      /DODO_PAYMENTS_API_KEY is not configured/,
    );
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (original !== undefined) process.env[KEY] = original;
  }
});

test("payments stay in test mode unless the server is set to live_mode", () => {
  const original = process.env["DODO_PAYMENTS_ENVIRONMENT"];
  try {
    delete process.env["DODO_PAYMENTS_ENVIRONMENT"];
    assert.equal(dodoEnvironment(), "sandbox");
    process.env["DODO_PAYMENTS_ENVIRONMENT"] = "live_mode";
    assert.equal(dodoEnvironment(), "live");
  } finally {
    if (original === undefined) delete process.env["DODO_PAYMENTS_ENVIRONMENT"];
    else process.env["DODO_PAYMENTS_ENVIRONMENT"] = original;
  }
});

test("a redirect from the payment API is refused, never followed", async () => {
  const original = process.env[KEY];
  const originalFetch = globalThis.fetch;
  process.env[KEY] = "test-only-not-a-provider-credential";
  globalThis.fetch = async () =>
    new Response(null, { status: 302, headers: { Location: "https://example.com/" } });
  try {
    await assert.rejects(dodoFetch("sandbox", "/products"), /redirect/);
  } finally {
    globalThis.fetch = originalFetch;
    if (original === undefined) delete process.env[KEY];
    else process.env[KEY] = original;
  }
});
