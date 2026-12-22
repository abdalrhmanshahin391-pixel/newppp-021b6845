import assert from "node:assert/strict";
import { test } from "node:test";
import { pathTitleFor } from "./path-titles-en.ts";
import { GERMAN_TITLES_EN } from "./path-titles-german.ts";

test("German path titles read in English only for a learner who learns through English", () => {
  for (const [arabic, english] of Object.entries(GERMAN_TITLES_EN)) {
    assert.equal(pathTitleFor(arabic, "en", "de"), english);
    assert.equal(pathTitleFor(arabic, "ar", "de"), arabic);
    assert.doesNotMatch(english, /[\u0600-\u06ff]/, arabic);
  }
  assert.equal(pathTitleFor("عنوان جديد", "en", "de"), "عنوان جديد");
});
