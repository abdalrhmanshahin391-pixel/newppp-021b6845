// The French course (supabase/french-course): the shared course checks, and what is only French.
import assert from "node:assert/strict";
import test from "node:test";
import * as french from "../../scripts/build-french-course-sql.mjs";
import { checkCourse } from "./path-course-checks.ts";
import { explanationFor } from "./path-titles-en.ts";
import { spokenWord } from "./path-words.ts";
import { titleWords } from "./title-words.ts";

checkCourse("French", "fr", french);

test("an explanation written any other way shows whole", () => {
  assert.equal(explanationFor("Weil es Dativ ist.", "en"), "Weil es Dativ ist.");
  assert.equal(explanationFor("سطر\nسطر ثاني", "en"), "سطر\nسطر ثاني");
  assert.equal(explanationFor(null, "ar"), "");
});

test("a French word is said with its article", () => {
  assert.equal(spokenWord({ word: "école", article: "l'" }), "l'école");
  assert.equal(spokenWord({ word: "chien", article: "le" }), "le chien");
  assert.equal(spokenWord({ word: "Hund", article: "der" }), "der Hund");
});

test("a lesson's name shown word by word keeps French words together inside Arabic", () => {
  assert.deepEqual(titleWords("C1-U65-G1 · معانٍ خفية"), ["C1-U65-G1", "·", "معانٍ", "خفية"]);
  assert.deepEqual(titleWords("اسم الفاعل وصيغة en … -ant"), [
    "اسم",
    "الفاعل",
    "وصيغة",
    "en … -ant",
  ]);
  assert.deepEqual(titleWords("A1-U02-G1 · a / an"), ["A1-U02-G1", "·", "a", "/", "an"]);
});
