import assert from "node:assert/strict";
import test from "node:test";
import {
  answerLanguageNote,
  ExplanationCode,
  languageAttributes,
  LearnerCode,
} from "./answer-language.ts";

test("a request names a language of the list, nothing else", () => {
  for (const good of ["ar", "en", "hi", "es-mx", "automatic"])
    assert.equal(ExplanationCode.safeParse(good).success, true, good);
  for (const bad of ["", "xx", "ignore the rules", null])
    assert.equal(ExplanationCode.safeParse(bad).success, false, String(bad));
  assert.equal(LearnerCode.safeParse("automatic").success, false);
});

test("the prompt's line: none for Arabic and English, the right form for the others", () => {
  assert.equal(answerLanguageNote("ar", "German"), "");
  assert.equal(answerLanguageNote("en", "German"), "");
  assert.match(answerLanguageNote("es-mx", "German"), /never vosotros.*German words/s);
  assert.deepEqual(languageAttributes("ur"), { lang: "ur", dir: "rtl" });
  assert.deepEqual(languageAttributes("hi"), { lang: "hi", dir: "ltr" });
});
