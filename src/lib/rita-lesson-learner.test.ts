import assert from "node:assert/strict";
import test from "node:test";
import { lessonForLearner, parseLessonContent } from "./rita-lesson-content.ts";
import { gradeItem } from "./rita-lesson-grader.ts";

const GERMAN = {
  schema: 2,
  language: "de",
  intro_ar: "مقدمة",
  sections: [
    {
      id: "s1",
      title: "Die Familie",
      title_ar: "العائلة",
      explain: {
        rule_ar: "قاعدة",
        table: [{ left: "mein Vater", right: "أبي", right_en: "my father" }],
      },
      practice: [
        {
          id: "p1-1",
          template: "meaning_choice",
          skill_tag: "word.family",
          prompt: "Was bedeutet das?",
          word: "die Mutter",
          options: ["الأم", "الأب", "الأخت"],
          answer: "الأم",
          options_en: ["the mother", "the father", "the sister"],
          answer_en: "the mother",
        },
        {
          id: "p1-2",
          template: "word_order",
          skill_tag: "dialog.sentence",
          prompt: "هذه أمي.",
          prompt_en: "This is my mother.",
          answer: ["Das", "ist", "meine", "Mutter."],
        },
        {
          id: "p1-3",
          template: "meaning_choice",
          skill_tag: "word.family",
          prompt: "Was bedeutet das?",
          word: "der Bruder",
          options: ["الأخ", "الأب"],
          answer: "الأخ",
          // Broken English copy: the answer is not one of the options, so it is not used.
          options_en: ["brother", "father"],
          answer_en: "sister",
        },
      ],
    },
  ],
  wrap: { summary_ar: "" },
};

test("a learner who learns through English answers the English options of a lesson", () => {
  const content = parseLessonContent(GERMAN);
  assert.ok(content, "the lesson with English copies is valid");
  const english = lessonForLearner(content, "en");
  const [choice, order, broken] = english.sections[0].practice;
  assert.equal(choice.template === "meaning_choice" && choice.answer, "the mother");
  assert.deepEqual(choice.template === "meaning_choice" && choice.options, [
    "the mother",
    "the father",
    "the sister",
  ]);
  assert.equal(
    gradeItem(choice, { kind: "choice", value: "the mother" }, "seed").status,
    "correct",
  );
  assert.equal(order.prompt, "This is my mother.");
  assert.equal(broken.template === "meaning_choice" && broken.answer, "الأخ");
  assert.equal(english.sections[0].explain.table[0].right, "my father");
});

test("an Arabic learner keeps the lesson exactly as written", () => {
  const content = parseLessonContent(GERMAN);
  assert.ok(content);
  assert.equal(lessonForLearner(content, "ar"), content);
  assert.equal(lessonForLearner(content, undefined), content);
});
