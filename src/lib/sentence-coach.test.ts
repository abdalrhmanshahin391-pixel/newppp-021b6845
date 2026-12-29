import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  COACH_STYLES,
  coachExplanation,
  coachKey,
  coachLanguageName,
  coachPrompt,
  readCoachAnswer,
} from "./sentence-coach.ts";

test("the first answer asks for the correction, later ones only for the style", () => {
  assert.match(coachPrompt("casual", true, "ar", "fix"), /corrected sentence/);
  assert.match(coachPrompt("casual", true, "ar", "fix"), /Jordanian Arabic/);
  assert.match(coachPrompt("casual", true, "en", "ok"), /judged correct/);
  assert.match(coachPrompt("slang", false, "ar", "fix"), /"corrected" and "why" to null/);
  assert.match(coachPrompt("professional", false, "ar", null), /professional and polite/);
});

test("an Arabic line is said in the language being learned, never corrected", () => {
  const prompt = coachPrompt("casual", true, "ar", "say", "de");
  assert.match(prompt, /A learner of German said the line below in Arabic/);
  assert.match(prompt, /said fully in German/);
  assert.match(prompt, /"corrected" and "why" to null/);
  assert.match(coachPrompt("slang", false, "ar", "say", null), /fully in English/);
});

test("the sentence is judged in the language being learned, and an unfinished one is finished", () => {
  assert.match(coachPrompt("casual", true, "ar", null, "en"), /in English, the language they are/);
  assert.match(coachPrompt("casual", true, "ar", "fix", "en"), /stops before it is finished/);
  assert.equal(coachLanguageName("de"), "German");
  assert.equal(coachLanguageName(null), null);
});

test("the answer is read and checked", () => {
  assert.deepEqual(
    readCoachAnswer(
      '{"corrected":"I have worked here for two years.","why":"لأنه بلش بالماضي.","version":"I\'ve been working here for two years.","note":"مع صحابك"}',
    ),
    {
      corrected: "I have worked here for two years.",
      why: "لأنه بلش بالماضي.",
      version: "I've been working here for two years.",
      note: "مع صحابك",
    },
  );
  // No correction: no reason either; no version: not usable.
  assert.deepEqual(
    readCoachAnswer('{"corrected":null,"why":"x","version":" Hi there ","note":3}'),
    {
      corrected: null,
      why: null,
      version: "Hi there",
      note: "",
    },
  );
  assert.equal(readCoachAnswer('{"corrected":"x","version":""}'), null);
  assert.equal(readCoachAnswer("not json"), null);
  assert.equal(readCoachAnswer('{"version": broken'), null);
});

test("each answer has its own place on the device", () => {
  assert.notEqual(coachKey("m1", "slang", "en", "Hi"), coachKey("m1", "slang", "de", "Hi"));
  assert.equal(readCoachAnswer('{"version":"مرحبا"}', "en"), null);
});

test("the Arabic and English prompts are what they were, byte for byte", () => {
  for (const [learner, print] of [
    ["ar", "9ca7975ad0ba907e"],
    ["en", "70298976e27a3430"],
  ]) {
    const all = COACH_STYLES.flatMap((style) =>
      [true, false].flatMap((first) =>
        (["ok", "fix", "say", null] as const).flatMap((mark) =>
          ["de", "fr", null].flatMap((learning) =>
            ["ar", "en"].map((explains) =>
              coachPrompt(style, first, explains, mark, learning, learner),
            ),
          ),
        ),
      ),
    );
    const now = createHash("sha256").update(JSON.stringify(all)).digest("hex").slice(0, 16);
    assert.equal(now, print, learner);
  }
});

test("another speaker is corrected in their own language", () => {
  const hindi = coachPrompt("casual", true, "hi", "fix", "de", "hi");
  assert.match(hindi, /"why" to one or two short sentences in simple, everyday Hindi/);
  assert.match(hindi, /Devanagari\S*, .*German words and sentences stay in German\./);
  const mexican = coachPrompt("casual", true, "es-mx", "say", "de", "es-mx");
  assert.match(mexican, /said the line below in Mexican Spanish or English, or mixing/);
  assert.match(mexican, /never vosotros/);
  assert.match(coachPrompt("casual", true, "ur", "say", "en", "ur"), /below in Urdu, or mixing/);
});

test("which language the panel explains in", () => {
  assert.equal(coachExplanation("hi", "automatic", "en"), "hi");
  assert.equal(coachExplanation("hi", "hi", "de"), "hi");
  assert.equal(coachExplanation("hi", "en", "de"), "en");
  // As before for the two languages of the calls.
  assert.equal(coachExplanation("ar", "automatic", "de"), "ar");
  assert.equal(coachExplanation("ar", "automatic", "en"), "en");
  assert.equal(coachExplanation("en", "automatic", "de"), "en");
});

test("an explanation that came in Arabic is not shown to a Hindi speaker", () => {
  const raw =
    '{"corrected":"Ich bin da.","why":"لأنه","version":"Ich bin da.","note":"दोस्तों के साथ"}';
  assert.deepEqual(readCoachAnswer(raw, "de", "hi"), {
    corrected: "Ich bin da.",
    why: null,
    version: "Ich bin da.",
    note: "दोस्तों के साथ",
  });
  assert.notEqual(
    coachKey("m", "slang", "de", "Hi", "hi"),
    coachKey("m", "slang", "de", "Hi", "en"),
  );
  assert.equal(coachKey("m", "slang", "de", "Hi", "en"), "uzyra-coach:v2:m:slang:de:Hi");
});
