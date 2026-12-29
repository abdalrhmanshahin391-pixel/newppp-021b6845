import assert from "node:assert/strict";
import test from "node:test";
import { GROQ_REQUESTS_UNAVAILABLE_TEXT, GROQ_REQUESTS_USED_TEXT } from "./groq-requests.server.ts";
import { FREE_REQUESTS_USED_TEXT } from "./groq-requests.ts";
import { startEmithMeter, usageFromStreamText } from "./emith-meter.server.ts";

type Call = { name: string; args?: Record<string, unknown> };

const learner = (replies: { data?: unknown; error?: unknown }[], admin = false) => {
  const calls: Call[] = [];
  return {
    calls,
    supabase: {
      rpc: async (name: string, args?: Record<string, unknown>) => {
        calls.push({ name, args });
        const reply = replies.shift() ?? { data: null, error: null };
        return { data: reply.data ?? null, error: reply.error ?? null };
      },
      from: () => ({
        select: () => ({
          eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: admin ? {} : null }) }) }),
        }),
      }),
    },
  };
};

const usage = (input: number, output: number, cached = 0, reasoning = 0) => ({
  prompt_tokens: input,
  completion_tokens: output,
  prompt_tokens_details: { cached_tokens: cached },
  completion_tokens_details: { reasoning_tokens: reasoning },
});

const answer = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const HOLD = { data: { id: "11111111-1111-1111-1111-111111111111", unlimited: false, held: 1000 } };

function settleSpy() {
  const settled: Record<string, unknown>[] = [];
  return {
    settled,
    settle: async (args: Record<string, unknown>) => (settled.push(args), { error: null }),
  };
}

test("used up: the same message as before, nothing asked", async () => {
  const { supabase } = learner([{ error: { message: "groq_requests_used" } }]);
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach");
  assert.deepEqual(meter, { ok: false, reason: "used", message: GROQ_REQUESTS_USED_TEXT });
});

test("the free plan's requests used up: its own message, with the way to a plan", async () => {
  const { supabase } = learner([{ error: { message: "groq_requests_used", details: "lifetime" } }]);
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach");
  assert.deepEqual(meter, { ok: false, reason: "used", message: FREE_REQUESTS_USED_TEXT });
});

test("too many at once: wait the seconds the database says", async () => {
  const { supabase } = learner([{ error: { message: "groq_requests_slow_down", details: "42" } }]);
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach");
  assert.equal(meter.ok, false);
  assert.match((meter as { message: string }).message, /42/);
});

test("before the database file: the older fixed amount is taken (10 for a page)", async () => {
  const { supabase, calls } = learner([
    { error: { code: "PGRST202", message: "Could not find the function public.emith_hold" } },
    { error: null },
  ]);
  const meter = await startEmithMeter({ supabase, userId: "u" }, "page_translate");
  assert.equal(meter.ok, true);
  assert.deepEqual(calls[1], { name: "groq_request_take_many", args: { p_amount: 10 } });
});

test("counter down: learners wait, admins go ahead", async () => {
  const down = { error: { message: "connection reset" } };
  const a = learner([down, down]);
  const refused = await startEmithMeter({ supabase: a.supabase, userId: "u" }, "coach", {
    log: () => {},
  });
  assert.deepEqual(refused, {
    ok: false,
    reason: "unavailable",
    message: GROQ_REQUESTS_UNAVAILABLE_TEXT,
  });
  const b = learner([down, down], true);
  const admin = await startEmithMeter({ supabase: b.supabase, userId: "u" }, "coach", {
    log: () => {},
  });
  assert.equal(admin.ok, true);
});

test("a delivered answer is settled with its real tokens", async () => {
  const { supabase, calls } = learner([HOLD]);
  const spy = settleSpy();
  const meter = await startEmithMeter({ supabase, userId: "u" }, "page_translate", {
    settle: spy.settle,
    fetch: async () =>
      answer({ choices: [{ message: { content: "{}" } }], usage: usage(520, 430, 0, 121) }),
  });
  assert.equal(meter.ok, true);
  if (!meter.ok) return;
  assert.deepEqual(calls[0], { name: "emith_hold", args: { p_tool: "page_translate" } });
  const result = await meter.run(async (fetch) => {
    const response = await fetch("https://example.test", {});
    const json = await response.json();
    return { ok: true as const, text: json.choices[0].message.content };
  });
  assert.deepEqual(result, { ok: true, text: "{}" });
  assert.deepEqual(spy.settled, [
    {
      p_call: HOLD.data.id,
      p_user: "u",
      p_input: 520,
      p_cached: 0,
      p_output: 430,
      p_reasoning: 121,
      p_model_calls: 1,
      p_delivered: true,
    },
  ]);
});

test("a failed answer costs nothing; an error from the model is not charged", async () => {
  const { supabase } = learner([HOLD]);
  const spy = settleSpy();
  let n = 0;
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach", {
    settle: spy.settle,
    fetch: async () =>
      ++n === 1 ? answer({ error: "busy" }, 429) : answer({ usage: usage(400, 200) }),
  });
  if (!meter.ok) throw new Error("expected a meter");
  await meter.run(async (fetch) => {
    await fetch("x", {});
    await fetch("x", {});
    return { ok: false as const, message: "late" };
  });
  assert.equal(spy.settled[0].p_delivered, false);
  assert.equal(spy.settled[0].p_input, 400);
  assert.equal(spy.settled[0].p_model_calls, 2);
});

test("a thrown error still settles, as not delivered", async () => {
  const { supabase } = learner([HOLD]);
  const spy = settleSpy();
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach", { settle: spy.settle });
  if (!meter.ok) throw new Error("expected a meter");
  await assert.rejects(meter.run(async () => Promise.reject(new Error("boom"))));
  assert.equal(spy.settled.length, 1);
  assert.equal(spy.settled[0].p_delivered, false);
});

test("our own retry is not charged: only the answer that was used", async () => {
  const { supabase } = learner([HOLD]);
  const spy = settleSpy();
  let n = 0;
  const meter = await startEmithMeter({ supabase, userId: "u" }, "cards", {
    settle: spy.settle,
    fetch: async () => answer({ usage: ++n === 1 ? usage(800, 900) : usage(800, 300) }),
  });
  if (!meter.ok) throw new Error("expected a meter");
  await meter.run(async (fetch) => {
    await (await fetch("x", {})).json();
    meter.discardLast();
    await (await fetch("x", {})).json();
    return { ok: true as const };
  });
  assert.equal(spy.settled[0].p_output, 300);
  assert.equal(spy.settled[0].p_input, 800);
});

test("two answers that are both used are added up", async () => {
  const { supabase } = learner([HOLD]);
  const spy = settleSpy();
  const meter = await startEmithMeter({ supabase, userId: "u" }, "cards", {
    settle: spy.settle,
    fetch: async () => answer({ usage: usage(800, 300, 256, 100) }),
  });
  if (!meter.ok) throw new Error("expected a meter");
  await meter.run(async (fetch) => {
    await fetch("x", {});
    await fetch("x", {});
    return { ok: true as const };
  });
  assert.deepEqual(
    [
      spy.settled[0].p_input,
      spy.settled[0].p_cached,
      spy.settled[0].p_output,
      spy.settled[0].p_reasoning,
    ],
    [1600, 512, 600, 200],
  );
});

test("a streamed answer: the tokens from its last piece, the caller still reads the stream", async () => {
  const pieces = [
    `data: ${JSON.stringify({ choices: [{ delta: { content: "Hal" } }] })}`,
    `data: ${JSON.stringify({ choices: [{ delta: { content: "lo" }, finish_reason: "stop" }], x_groq: { usage: usage(700, 250, 0, 90) } })}`,
    "data: [DONE]",
    "",
  ].join("\n\n");
  const { supabase } = learner([HOLD]);
  const spy = settleSpy();
  const meter = await startEmithMeter({ supabase, userId: "u" }, "cards", {
    settle: spy.settle,
    fetch: async () => new Response(pieces, { headers: { "content-type": "text/event-stream" } }),
  });
  if (!meter.ok) throw new Error("expected a meter");
  const text = await meter.run(async (fetch) => {
    const response = await fetch("x", {});
    return { ok: true as const, text: await response.text() };
  });
  assert.match(text.text, /Hallo|Hal/);
  assert.equal(spy.settled[0].p_output, 250);
  assert.equal(spy.settled[0].p_reasoning, 90);
});

test("an answer with no tokens reported: settled without numbers (the hold is kept)", async () => {
  const { supabase } = learner([HOLD]);
  const spy = settleSpy();
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach", {
    settle: spy.settle,
    fetch: async () => answer({ choices: [] }),
  });
  if (!meter.ok) throw new Error("expected a meter");
  await meter.run(async (fetch) => (await fetch("x", {}), { ok: true as const }));
  assert.equal(spy.settled[0].p_input, null);
  assert.equal(spy.settled[0].p_delivered, true);
});

test("a settle that fails never breaks the learner's answer", async () => {
  const { supabase } = learner([HOLD]);
  const meter = await startEmithMeter({ supabase, userId: "u" }, "coach", {
    settle: async () => {
      throw new Error("no key");
    },
    fetch: async () => answer({ usage: usage(1, 1) }),
    log: () => {},
  });
  if (!meter.ok) throw new Error("expected a meter");
  const result = await meter.run(async (fetch) => (await fetch("x", {}), { ok: true as const }));
  assert.deepEqual(result, { ok: true });
});

test("usage in a stream: the last piece wins, broken pieces are skipped", () => {
  const text = [
    "data: {broken usage",
    `data: ${JSON.stringify({ usage: usage(1, 2) })}`,
    `data: ${JSON.stringify({ x_groq: { usage: usage(10, 20) } })}`,
  ].join("\n");
  assert.deepEqual(usageFromStreamText(text), { input: 10, cached: 0, output: 20, reasoning: 0 });
  assert.equal(usageFromStreamText("data: [DONE]"), null);
});
