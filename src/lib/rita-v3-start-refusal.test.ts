import assert from "node:assert/strict";
import test from "node:test";
import { withRefusalInfo } from "./rita-v3-start-refusal.ts";

test("a refusal carries its code where the voice client reads it", async () => {
  const refused = Response.json(
    { ok: false, code: "voice_not_available_for_language", message: "Not for German yet." },
    { status: 409 },
  );
  const out = await withRefusalInfo(refused);
  assert.equal(out.status, 409);
  assert.equal((await out.json()).info, "voice_not_available_for_language: Not for German yet.");
});

test("a plain-text 401 becomes JSON with the unauthorized code", async () => {
  const out = await withRefusalInfo(new Response("Unauthorized", { status: 401 }));
  assert.equal(out.status, 401);
  assert.equal((await out.json()).info, "unauthorized: Unauthorized");
});

test("a success and an info that already names its code pass unchanged", async () => {
  const ok = Response.json({ dailyRoom: "r" });
  assert.equal(await withRefusalInfo(ok), ok);
  const named = Response.json({ code: "x", info: "x: y" }, { status: 502 });
  assert.equal(await withRefusalInfo(named), named);
});

test("a refusal never names the services behind the voice", async () => {
  const refused = Response.json(
    {
      ok: false,
      code: "pipecat_start_failed",
      message: "Pipecat could not start Uzywa. Groq model openai/gpt-oss-120b unavailable",
      info: "Pipecat could not start Uzywa.",
      detail: "Pipecat could not start Uzywa.",
      requestId: "req-1",
      upstreamStatus: 502,
      fallbackUsed: false,
      models: { response: "Groq openai/gpt-oss-120b", speech: "Cartesia Sonic" },
    },
    { status: 502 },
  );
  const out = await withRefusalInfo(refused);
  assert.equal(out.status, 502);
  const body = await out.json();
  assert.equal(body.code, "voice_start_unavailable");
  assert.equal(body.models, undefined);
  assert.equal(body.requestId, undefined);
  assert.equal(body.upstreamStatus, undefined);
  assert.match(body.info, /^voice_start_unavailable: /);
  assert.doesNotMatch(JSON.stringify(body), /groq|cartesia|pipecat|modal|gpt|sonic/i);
});

test("internal start codes become plain public ones", async () => {
  const { publicVoiceCode } = await import("./rita-v3-start-refusal.ts");
  assert.equal(publicVoiceCode("modal_worker_auth_rejected"), "voice_auth_rejected");
  assert.equal(publicVoiceCode("modal_start_timeout"), "voice_start_timeout");
  assert.equal(publicVoiceCode("modal_network_error"), "voice_network_error");
  assert.equal(publicVoiceCode("modal_not_configured"), "voice_start_unavailable");
  assert.equal(publicVoiceCode("cold_start_timeout"), "voice_start_unavailable");
  assert.equal(publicVoiceCode("free_talk_worker_not_enforcing"), "voice_start_unavailable");
  assert.equal(publicVoiceCode("voice_not_available_for_language"), "voice_not_available_for_language");
  assert.equal(publicVoiceCode("lesson_unavailable"), "lesson_unavailable");
});

test("a refusal whose text names the voice worker keeps its code and loses the text", async () => {
  const refused = Response.json(
    { ok: false, code: "modal_not_configured", message: "Uzywa v3 needs MODAL_START_TOKEN in the Lovable server runtime." },
    { status: 503 },
  );
  const body = await (await withRefusalInfo(refused)).json();
  assert.equal(body.code, "voice_start_unavailable");
  assert.doesNotMatch(JSON.stringify(body), /modal|lovable|token/i);
});
