// The French course (supabase/french-course): its lessons, words stops, exercise stops and study
// pages, in Arabic and English, and the migrations written from it.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  LEVELS,
  SOURCE,
  TITLES_FILE,
  buildLevel,
  buildSql,
  sqlFiles,
  titlesFile,
} from "../../scripts/build-french-course-sql.mjs";
import { GuideContentSchema } from "./guides/guide-content.ts";
import { explanationFor, pathTitleFor } from "./path-titles-en.ts";
import {
  blankSentence,
  buildWordSteps,
  cleanStopSentences,
  cleanStopWords,
  gapIn,
  spokenWord,
} from "./path-words.ts";
import { contentProblems, lessonForLearner, parseLessonContent } from "./rita-lesson-content.ts";
import { titleWords } from "./title-words.ts";

const ARABIC = /[\u0600-\u06ff]/;
const ready = Object.keys(LEVELS).filter((level) => existsSync(join(SOURCE, level)));
const journal = JSON.parse(
  readFileSync(new URL("../../drizzle/migrations/meta/_journal.json", import.meta.url), "utf8"),
) as { entries: { idx: number; tag: string }[] };

test("the course starts with A1", () => {
  assert.equal(ready[0], "a1");
});

for (const level of ready) {
  const course = buildLevel(level);
  const [first, last] = LEVELS[level].units;

  test(`French ${level}: the migrations match the source, in both folders and the journal`, () => {
    const sql = buildSql(level);
    for (const file of sqlFiles(level)) assert.equal(readFileSync(file, "utf8"), sql, file);
    const { drizzle } = LEVELS[level];
    const entry = journal.entries.find((item) => item.tag === drizzle);
    assert.equal(entry?.idx, Number(drizzle.slice(0, 4)));
    // Only French rows are written, and nothing is ever removed.
    assert.doesNotMatch(sql, /^\s*(delete|drop|truncate|alter)\b/im);
    assert.doesNotMatch(sql, /target_language = '(de|en)'|language = '(de|en)'/);
  });

  test(`French ${level}: every unit is whole`, () => {
    const units = last - first + 1;
    assert.equal(course.layout.filter((row) => row.type === "unit").length, units);
    assert.equal(course.layout.filter((row) => row.type === "words").length, units * 2);
    assert.equal(course.layout.filter((row) => row.type === "quiz").length, units * 2);
    assert.equal(course.lessons.length, units * 5);
    assert.equal(course.guides.length, units * 5);
    const titles = course.layout.map((row) => row.title);
    assert.equal(new Set(titles).size, titles.length, "no title twice");
  });

  test(`French ${level}: every lesson is valid and has its English copy`, () => {
    for (const { lesson, content } of course.lessons) {
      const parsed = parseLessonContent(content);
      assert.ok(parsed, lesson.title);
      assert.deepEqual(contentProblems(parsed), [], lesson.title);
      const english = lessonForLearner(parsed, "en");
      assert.deepEqual(contentProblems(english), [], `${lesson.title} (en)`);
      for (const section of english.sections)
        for (const item of [...section.guided, ...section.practice, ...section.remediation])
          if (item.template === "meaning_choice")
            assert.ok(!item.options.some((option) => ARABIC.test(option)), lesson.title);
    }
  });

  test(`French ${level}: every study page is valid in Arabic and in English`, () => {
    for (const guide of course.guides) {
      const arabic = GuideContentSchema.safeParse(guide.content);
      assert.ok(arabic.success, guide.title);
      const english = GuideContentSchema.safeParse(guide.content.en);
      assert.ok(english.success, `${guide.title} (en)`);
      assert.equal(english.data.sections.length, arabic.data.sections.length, guide.title);
    }
  });

  test(`French ${level}: the words pages keep every word, sentence and gap`, () => {
    for (const stop of course.layout) {
      if (!stop.words || !stop.sentences) continue;
      const words = cleanStopWords(stop.words, "fr");
      const sentences = cleanStopSentences(stop.sentences);
      assert.equal(words.length, stop.words.length, stop.title);
      assert.equal(sentences.length, stop.sentences.length, stop.title);
      stop.words.forEach((word, i) => {
        assert.equal(words[i].article, word.article, word.word);
        assert.equal(words[i].example, word.example);
        assert.ok(blankSentence(words[i]), `${stop.title}: ${word.word} is in its example`);
        assert.ok(word.meaning_en && word.example_en, word.word);
      });
      stop.sentences.forEach((sentence) =>
        assert.ok(gapIn(sentence.text, sentence.focus), sentence.text),
      );
      const steps = buildWordSteps(
        words,
        ["meaning", "listen", "reverse", "match", "letters", "blank", "sentence_order"],
        { sentences },
      );
      assert.ok(steps.length > words.length, stop.title);
    }
  });

  test(`French ${level}: every written question has one right answer and says why`, () => {
    for (const stop of course.layout) {
      for (const question of stop.questions ?? []) {
        const right = question.options.filter((option) => option.is_correct);
        assert.equal(right.length, 1, question.stem);
        const bodies = question.options.map((option) => option.body.toLowerCase());
        assert.equal(new Set(bodies).size, bodies.length, question.stem);
        assert.ok(question.stem.includes("……"), question.stem);
        const arabic = explanationFor(question.explanation, "ar");
        const english = explanationFor(question.explanation, "en");
        // A reason that is only French ("je suis.") reads the same for both.
        if (ARABIC.test(question.explanation)) assert.notEqual(arabic, english, question.stem);
        assert.doesNotMatch(english, ARABIC);
        assert.ok(!arabic.includes("\n") && !english.includes("\n"), question.stem);
      }
    }
  });

  test(`French ${level}: units and stops have an English name, only on the French path`, () => {
    for (const row of course.layout) {
      if (row.type === "lesson") continue;
      const english = pathTitleFor(row.title, "en", "fr");
      assert.doesNotMatch(english, ARABIC, row.title);
      assert.equal(pathTitleFor(row.title, "ar", "fr"), row.title);
      assert.equal(pathTitleFor(row.title, "en", "de"), row.title);
    }
  });
}

test("the English titles file is up to date", () => {
  assert.equal(readFileSync(TITLES_FILE, "utf8"), titlesFile());
});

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
