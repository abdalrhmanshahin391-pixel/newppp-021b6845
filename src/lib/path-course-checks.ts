// What every course written from supabase/<name>-course must be (french-course.test.ts,
// spanish-course.test.ts): its lessons, words stops, exercise stops and study pages, in Arabic and
// English, and the migrations written from it.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import type { PathCourse } from "../../scripts/path-course.mjs";
import { GuideContentSchema } from "./guides/guide-content.ts";
import { explanationFor, pathTitleFor } from "./path-titles-en.ts";
import {
  blankSentence,
  buildWordSteps,
  cleanStopSentences,
  cleanStopWords,
  gapIn,
} from "./path-words.ts";
import { contentProblems, lessonForLearner, parseLessonContent } from "./rita-lesson-content.ts";

const ARABIC = /[\u0600-\u06ff]/;
const journal = JSON.parse(
  readFileSync(new URL("../../drizzle/migrations/meta/_journal.json", import.meta.url), "utf8"),
) as { entries: { idx: number; tag: string }[] };

export function checkCourse(name: string, lang: string, course: PathCourse) {
  const { LEVELS, SOURCE, TITLES_FILE, buildLevel, buildSql, sqlFiles, titlesFile } = course;
  const ready = Object.keys(LEVELS).filter((level) => existsSync(join(SOURCE, level)));

  test(`${name}: the course starts with A1`, () => {
    assert.equal(ready[0], "a1");
  });

  for (const level of ready) {
    const built = buildLevel(level);
    const [first, last] = LEVELS[level].units;

    test(`${name} ${level}: the migrations match the source, in both folders and the journal`, () => {
      const sql = buildSql(level);
      for (const file of sqlFiles(level)) assert.equal(readFileSync(file, "utf8"), sql, file);
      const { drizzle } = LEVELS[level];
      const entry = journal.entries.find((item) => item.tag === drizzle);
      assert.equal(entry?.idx, Number(drizzle.slice(0, 4)));
      // Only this language's rows are written, and nothing is ever removed.
      assert.doesNotMatch(sql, /^\s*(delete|drop|truncate|alter)\b/im);
      for (const [, other] of sql.matchAll(/language = '(\w+)'/g)) assert.equal(other, lang);
    });

    test(`${name} ${level}: every unit is whole`, () => {
      const units = last - first + 1;
      assert.equal(built.layout.filter((row) => row.type === "unit").length, units);
      assert.equal(built.layout.filter((row) => row.type === "words").length, units * 2);
      assert.equal(built.layout.filter((row) => row.type === "quiz").length, units * 2);
      assert.equal(built.lessons.length, units * 5);
      assert.equal(built.guides.length, units * 5);
      const titles = built.layout.map((row) => row.title);
      assert.equal(new Set(titles).size, titles.length, "no title twice");
    });

    test(`${name} ${level}: every lesson is valid and has its English copy`, () => {
      for (const { lesson, content } of built.lessons) {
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

    test(`${name} ${level}: every study page is valid in Arabic and in English`, () => {
      for (const guide of built.guides) {
        const arabic = GuideContentSchema.safeParse(guide.content);
        assert.ok(arabic.success, guide.title);
        const english = GuideContentSchema.safeParse(guide.content.en);
        assert.ok(english.success, `${guide.title} (en)`);
        assert.equal(english.data.sections.length, arabic.data.sections.length, guide.title);
      }
    });

    test(`${name} ${level}: the words pages keep every word, sentence and gap`, () => {
      for (const stop of built.layout) {
        if (!stop.words || !stop.sentences) continue;
        const words = cleanStopWords(stop.words, lang);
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

    test(`${name} ${level}: every written question has one right answer and says why`, () => {
      for (const stop of built.layout) {
        for (const question of stop.questions ?? []) {
          const right = question.options.filter((option) => option.is_correct);
          assert.equal(right.length, 1, question.stem);
          const bodies = question.options.map((option) => option.body.toLowerCase());
          assert.equal(new Set(bodies).size, bodies.length, question.stem);
          assert.ok(question.stem.includes("……"), question.stem);
          const arabic = explanationFor(question.explanation, "ar");
          const english = explanationFor(question.explanation, "en");
          // A reason that is only in the language ("je suis.") reads the same for both.
          if (ARABIC.test(question.explanation)) assert.notEqual(arabic, english, question.stem);
          assert.doesNotMatch(english, ARABIC);
          assert.ok(!arabic.includes("\n") && !english.includes("\n"), question.stem);
        }
      }
    });

    test(`${name} ${level}: units and stops have an English name, only on its own path`, () => {
      for (const row of built.layout) {
        if (row.type === "lesson") continue;
        const english = pathTitleFor(row.title, "en", lang);
        assert.doesNotMatch(english, ARABIC, row.title);
        assert.equal(pathTitleFor(row.title, "ar", lang), row.title);
        // The English course has no English names for its titles.
        assert.equal(pathTitleFor(row.title, "en", "en"), row.title);
      }
    });
  }

  test(`${name}: the English titles file is up to date`, () => {
    assert.equal(readFileSync(TITLES_FILE, "utf8"), titlesFile());
  });
}
