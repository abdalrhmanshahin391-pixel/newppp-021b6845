import assert from "node:assert/strict";
import test from "node:test";
import { readModelUsage, usageCostUsd } from "./emith-usage.ts";
import { EMITH_COMPARE_CASES } from "./emith-compare-cases.ts";
import {
  COMPARE_MODELS,
  compareRequest,
  runCompareCase,
} from "./emith-compare.server.ts";
import { pageTranslationPrompt } from "./book-page-translation.ts";
import { WHITEBOARD_DIRECTION } from "./study/whiteboard-prompt.ts";

test("usage is read from a plain answer and from a streamed answer's last piece", () => {
  const plain = {
    usage: {
      prompt_tokens: 1200,
      completion_tokens: 800,
      prompt_tokens_details: { cached_tokens: 1000 },
      completion_tokens_details: { reasoning_tokens: 300 },
    },
  };
  assert.deepEqual(readModelUsage(plain), { input: 1200, cached: 1000, output: 800, reasoning: 300 });
  assert.deepEqual(readModelUsage({ x_groq: { usage: { prompt_tokens: 10, completion_tokens: 5 } } }), {
    input: 10,
    cached: 0,
    output: 5,
    reasoning: 0,
  });
  assert.equal(readModelUsage({ choices: [] }), null);
  assert.equal(readModelUsage(null), null);
});

test("cost: uncached input, cached input and output each at their price", () => {
  const price = { input: 0.33, cached: 0.17, output: 0.71 };
  const usage = { input: 1_000_000, cached: 400_000, output: 1_000_000, reasoning: 200_000 };
  assert.equal(usageCostUsd(usage, price).toFixed(6), (0.6 * 0.33 + 0.4 * 0.17 + 0.71).toFixed(6));
});

test("every ready question builds a real request, the same for both models", () => {
  for (const c of EMITH_COMPARE_CASES) {
    const { body, asked } = compareRequest(c.id);
    assert.ok(asked.length > 3, c.id);
    assert.equal("model" in body, false, `${c.id}: the model is added per model`);
    assert.ok(body.messages.length === 2, c.id);
    assert.ok(body.messages.every((m) => m.content.length > 20), c.id);
    assert.ok(Number(body.max_completion_tokens) > 0, c.id);
  }
  assert.equal(compareRequest("page_translate_de").body.messages[0].content, pageTranslationPrompt());
  assert.ok(compareRequest("board_de").body.messages[0].content.endsWith(WHITEBOARD_DIRECTION));
});

test("both models get the same request and the answers carry tokens and cost", async () => {
  const sent: Record<string, unknown>[] = [];
  const fake = async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sent.push(body);
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"a":1}' }, finish_reason: "stop" }],
        usage: { prompt_tokens: 1000, completion_tokens: 500 },
      }),
      { status: 200 },
    );
  };
  const result = await runCompareCase(fake, "key", "coach_de");
  assert.equal(sent.length, 2);
  const { model: m1, ...a } = sent[0];
  const { model: m2, ...b } = sent[1];
  assert.deepEqual(a, b);
  assert.deepEqual([m1, m2].sort(), COMPARE_MODELS.map((m) => m.id).sort());
  for (const answer of result.answers) {
    assert.equal(answer.ok, true);
    assert.equal(answer.text, '{\n  "a": 1\n}');
    assert.equal(answer.input, 1000);
    const model = COMPARE_MODELS.find((m) => m.slot === answer.slot)!;
    assert.equal(answer.costUsd, (1000 * model.price.input + 500 * model.price.output) / 1e6);
  }
});

test("a refusal from the provider shows only its status", async () => {
  const fake = async () => new Response("secret provider detail", { status: 500 });
  const result = await runCompareCase(fake, "key", "mcq_en");
  for (const answer of result.answers) {
    assert.equal(answer.ok, false);
    assert.equal(answer.text.includes("secret"), false);
  }
});
