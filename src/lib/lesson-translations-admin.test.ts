import assert from "node:assert/strict";
import test from "node:test";
import { lessonTranslationsProblem, readLessonTranslations } from "./lesson-translations-admin.ts";

test("the database's answer is read, numbers as numbers and languages by name", () => {
  assert.deepEqual(
    readLessonTranslations({
      enabled: true,
      dailyUsd: "2.00",
      todayUsd: 0.0123,
      monthUsd: "1.5",
      languages: [
        { code: "es-mx", texts: 120 },
        { code: "xx", texts: 1 },
      ],
    }),
    {
      enabled: true,
      dailyUsd: 2,
      todayUsd: 0.0123,
      monthUsd: 1.5,
      languages: [
        { code: "es-mx", name: "Mexican Spanish", texts: 120 },
        { code: "xx", name: "xx", texts: 1 },
      ],
    },
  );
  assert.equal(readLessonTranslations(null), null);
  assert.equal(readLessonTranslations([]), null);
});

test("before the SQL file has run, the card names the file", () => {
  const missing = lessonTranslationsProblem({
    message:
      "Could not find the function public.translation_admin_read without parameters in the schema cache",
  });
  assert.match(missing, /20261228120000_translated_texts\.sql/);
  assert.match(lessonTranslationsProblem({ message: "Admin access required" }), /للإدارة بس/);
  assert.doesNotMatch(lessonTranslationsProblem({ message: "fetch failed" }), /\.sql/);
  assert.doesNotMatch(lessonTranslationsProblem(null), /\.sql/);
});
