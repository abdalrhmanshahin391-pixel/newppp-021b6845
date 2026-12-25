// The Spanish course (supabase/spanish-course): the shared course checks, and what is only Spanish.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as spanish from "../../scripts/build-spanish-course-sql.mjs";
import { checkCourse } from "./path-course-checks.ts";
import { sentenceTiles, spokenWord, cleanStopWord } from "./path-words.ts";

checkCourse("Spanish", "es", spanish);

const { LEVELS, buildLevel, buildSql } = spanish;
const levels = Object.keys(LEVELS).map((level) => buildLevel(level));

test("the Spanish course is whole: five levels, 80 units, 400 lessons, 160 words stops", () => {
  assert.equal(levels.length, 5);
  assert.equal(levels.flatMap((level) => level.lessons).length, 400);
  const stops = levels.flatMap((level) => level.layout);
  assert.equal(stops.filter((stop) => stop.type === "unit").length, 80);
  assert.equal(stops.filter((stop) => stop.type === "words").length, 160);
  assert.equal(stops.flatMap((stop) => stop.words ?? []).length, 1920);
  assert.equal(stops.flatMap((stop) => stop.sentences ?? []).length, 960);
});

test("no Spanish word is taught in two stops", () => {
  const seen = new Map<string, string>();
  for (const stop of levels.flatMap((level) => level.layout))
    for (const { word } of stop.words ?? []) {
      const key = word.toLowerCase();
      assert.equal(seen.get(key), undefined, `${word}: ${stop.title}`);
      seen.set(key, stop.title);
    }
});

test("Spanish questions and exclamations open and close", () => {
  const texts = levels.flatMap((level) =>
    level.layout.flatMap((stop) => [
      ...(stop.words ?? []).map((word) => word.example),
      ...(stop.sentences ?? []).map((sentence) => sentence.text),
      ...(stop.questions ?? []).map((question) => question.stem),
    ]),
  );
  const count = (text: string, sign: string) => text.split(sign).length;
  for (const text of texts) {
    assert.equal(count(text, "¿"), count(text, "?"), text);
    assert.equal(count(text, "¡"), count(text, "!"), text);
  }
});

test("A1 adds Spanish to the languages to learn; the other levels need it there", () => {
  const added =
    /insert into public\.learning_languages[\s\S]*'es'[\s\S]*on conflict \(code\) do nothing/;
  assert.match(buildSql("a1"), added);
  assert.match(
    readFileSync(new URL("../../supabase/spanish-course/language.sql", import.meta.url), "utf8"),
    added,
  );
  for (const level of ["a2", "b1", "b2", "c1"]) assert.doesNotMatch(buildSql(level), added);
});

test("a Spanish word keeps its article, and ¿ stays with its word", () => {
  const word = cleanStopWord({ word: "calle", article: "la", meaning: "شارع" }, "es");
  assert.equal(word?.article, "la");
  assert.equal(spokenWord({ word: "gafas", article: "las" }), "las gafas");
  assert.equal(
    cleanStopWord({ word: "zapatos", article: "unos", meaning: "حذاء" }, "es")?.article,
    "unos",
  );
  assert.equal(
    cleanStopWord({ word: "perro", article: "le", meaning: "كلب" }, "es")?.article,
    null,
  );
  assert.deepEqual(sentenceTiles("¿Qué hora es?")?.sort(), ["es?", "hora", "¿Qué"].sort());
});
