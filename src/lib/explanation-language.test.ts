import assert from "node:assert/strict";
import test from "node:test";
import {
  callExplanation,
  explanationChoices,
  parseExplanationLanguage,
  settingsMessage,
  spokenExplanation,
} from "./explanation-language.ts";

test("a call is told Arabic or English; the wheel offers the learner's own language and English", () => {
  assert.equal(parseExplanationLanguage("hi"), "hi");
  assert.equal(spokenExplanation("hi"), "en");
  assert.equal(spokenExplanation("ar"), "ar");
  assert.deepEqual(explanationChoices("ar"), ["automatic", "ar", "en"]);
  assert.deepEqual(explanationChoices("hi"), ["automatic", "hi", "en"]);
  assert.deepEqual(explanationChoices("en"), ["automatic", "ar", "en"]);
});

test("only the languages on the list are accepted, anything else means automatic", () => {
  for (const ok of ["automatic", "ar", "en"]) assert.equal(parseExplanationLanguage(ok), ok);
  for (const bad of ["xx", "", "AR", null, undefined, 3, "{}", '["ar"]'])
    assert.equal(parseExplanationLanguage(bad), "automatic", String(bad));
});

test("an Arabic speaker's lesson follows them; the wheel can hold it for a while", () => {
  assert.equal(callExplanation("automatic", "ar"), "automatic");
  assert.equal(callExplanation("en", "ar"), "en");
  assert.equal(callExplanation("ar", "ar"), "ar");
});

test("a learner who does not speak Arabic is never greeted in it", () => {
  for (const learner of ["en", "hi", "es-mx", "tr"]) {
    assert.equal(callExplanation("automatic", learner), "en", learner);
    assert.equal(callExplanation("automatic", learner, true), "en", learner);
  }
});

test("exercises are explained in the learner's own language, whatever language they answer in", () => {
  assert.equal(callExplanation("automatic", "ar", true), "ar");
});

test("the live message carries the choice for the worker", () => {
  assert.deepEqual(settingsMessage("ar"), {
    type: "rita-settings",
    data: { explanationLanguage: "ar" },
  });
});
