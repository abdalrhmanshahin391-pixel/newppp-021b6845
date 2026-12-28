import assert from "node:assert/strict";
import test from "node:test";
import { lessonForLearner, parseLessonContent } from "../../lib/rita-lesson-content.ts";
import { initialState, stepOf, type Feedback } from "../../lib/rita-lesson-engine.ts";
import { publicItem } from "../../lib/rita-lesson-grader.ts";
import { exerciseUnits } from "../../lib/translate/units.ts";
import {
  arrived,
  exerciseOptions,
  feedbackTexts,
  optionsShown,
  questionTexts,
  stillWaiting,
  textShown,
  waitedFor,
  wanted,
  wantedOptions,
} from "./seen-texts.ts";
import { textLanguage } from "./text-language.ts";

const RAW = {
  schema: 2,
  language: "de",
  sections: [
    {
      id: "s1",
      title: "Die Familie",
      title_ar: "العائلة",
      explain: { rule_ar: "قاعدة" },
      practice: [
        {
          id: "p1-1",
          template: "meaning_choice",
          skill_tag: "word.family",
          prompt: "Was bedeutet das?",
          instruction_ar: "اختر المعنى",
          word: "die Mutter",
          options: ["الأم", "الأب", "الأخت"],
          answer: "الأم",
          options_en: ["the mother", "the father", "the sister"],
          answer_en: "the mother",
          hint_ar: "تلميح",
          explain_ar: "شرح",
          explain_en: "why",
        },
        {
          id: "p1-2",
          template: "choice_fill",
          skill_tag: "prep",
          prompt: "Das Handy liegt ___ dem Tisch. (على)",
          options: ["auf", "unter"],
          answer: "auf",
        },
      ],
      mastery: { required: 1, min_correct: 1 },
    },
  ],
  wrap: {},
};

const content = parseLessonContent(RAW)!;
const steps = (learner: "ar" | "en") => {
  const lesson = lessonForLearner(content, learner);
  const base = stepOf(lesson, initialState(lesson, "seed"));
  const { id, title, title_ar, title_en = "" } = lesson.sections[0];
  const section = { id, title, title_ar, title_en, index: 0, count: 1 };
  return lesson.sections[0].practice.map((item) => ({
    ...base,
    section,
    item: publicItem(item, "seed"),
  }));
};

test("what a question asks for is what the server collects from the lesson", () => {
  const units = exerciseUnits(RAW).flat();
  const ids = new Set(units.map((unit) => unit.id));
  const arabic = new Set(units.map((unit) => unit.ar));
  const asked = steps("ar").flatMap((step) => questionTexts("hi", step));
  assert.equal(asked.length, 1 + 1 + 3 + 1 + 1);
  for (const text of asked) {
    assert.ok(ids.has(text.id), text.id);
    assert.ok(arabic.has(text.ask), text.ask);
  }
  // Words of the taught language are never asked for.
  assert.ok(!asked.some((text) => text.ask === "auf"));
});

test("an Arabic reader asks for nothing, an English one only for what has no English", () => {
  for (const step of steps("ar")) {
    assert.deepEqual(questionTexts("ar", step), []);
    assert.deepEqual(exerciseOptions("ar", step.item), []);
  }
  assert.deepEqual(
    questionTexts("en", steps("en")[0]).map((text) => text.ask),
    ["اختر المعنى"],
  );
  const feedback = {
    status: "correct",
    explain_ar: "شرح",
    explain_en: "why",
    hint_ar: "تلميح",
    hint_en: "",
  } as Feedback;
  assert.deepEqual(feedbackTexts("en", feedback), []);
  assert.equal(feedbackTexts("en", { ...feedback, status: "wrong" }).length, 1);
  assert.equal(feedbackTexts("hi", feedback)[0].ask, "شرح");
  assert.deepEqual(feedbackTexts("hi", { ...feedback, status: "unclear" }), []);
});

test("a text waits, then shows its translation; one shown in English while answered stays so", () => {
  const list = wanted("hi", "شرح", "why");
  assert.equal(stillWaiting({}, list), true);
  assert.equal(textShown(arrived({}, list, { شرح: "क्यों" }, true), "hi", "شرح", "why"), "क्यों");
  const late = waitedFor({}, list);
  assert.equal(stillWaiting(late, list), false);
  assert.equal(textShown(late, "hi", "شرح", "why"), "why");
  assert.equal(textShown(arrived(late, list, { شرح: "क्यों" }, true), "hi", "شرح", "why"), "why");
  assert.equal(
    textShown(arrived(late, list, { شرح: "क्यों" }, false), "hi", "شرح", "why"),
    "क्यों",
  );
  assert.equal(textShown({}, "ar", "شرح", "why"), "شرح");
  assert.equal(textShown({}, "hi", "شرح"), "شرح");
});

test("the answers are all translated or none, and never two the same", () => {
  const options = ["بيت", "منزل", "der Hund"];
  const asked = wantedOptions("hi", options);
  assert.equal(asked.length, 2);
  assert.deepEqual(optionsShown({ بيت: "घर", منزل: "मकान" }, options, asked), [
    "घर",
    "मकान",
    "der Hund",
  ]);
  assert.deepEqual(optionsShown({ بيت: "घर", منزل: "" }, options, asked), options);
  assert.deepEqual(optionsShown({ بيت: "घर", منزل: "घर" }, options, asked), options);
  assert.deepEqual(optionsShown({}, options, wantedOptions("ar", options)), options);
});

test("a text is marked with the language it is really in", () => {
  assert.deepEqual(textLanguage("كلب", "ar"), { lang: "ar", dir: "rtl" });
  assert.deepEqual(textLanguage("dog", "en"), { lang: "en", dir: "ltr" });
  assert.deepEqual(textLanguage("कुत्ता", "hi"), { lang: "hi", dir: "ltr" });
  assert.deepEqual(textLanguage("dog", "hi"), { lang: "en", dir: "ltr" });
  assert.deepEqual(textLanguage("كلب", "hi"), { lang: "ar", dir: "rtl" });
  assert.deepEqual(textLanguage("کتا", "ur"), { lang: "ur", dir: "rtl" });
  assert.deepEqual(textLanguage("dog", "ur"), { lang: "en", dir: "ltr" });
});
