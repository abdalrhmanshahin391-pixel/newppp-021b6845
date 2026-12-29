// The learner's own language (Settings, «لغتك»). Pure: run with node --test.
import assert from "node:assert/strict";
import test from "node:test";
import {
  byLearner,
  cleanLearnerLanguage,
  hasLearnerChoice,
  learnableLanguages,
  learnerLanguageLabel,
  learnerText,
  learningAfterLearnerChange,
  lessonText,
  parseLearnerLanguage,
  parseSpokenLanguage,
  readLearnerLanguage,
  writeLearnerLanguage,
  LEARNER_STORAGE_KEY,
} from "./learner-language.ts";
import { looksEnglish, shownMark } from "./rita-grammar-mark.ts";

const LANGUAGES = [
  { code: "en", enabled: true },
  { code: "de", enabled: true },
];

test("a missing or unknown choice is Arabic, so older learners keep what they had", () => {
  assert.equal(parseLearnerLanguage(null), "ar");
  assert.equal(parseLearnerLanguage("klingon"), "ar");
  assert.equal(parseLearnerLanguage('"en"'), "en");
  assert.equal(parseLearnerLanguage("en"), "en");
  assert.equal(hasLearnerChoice(null), false);
  assert.equal(hasLearnerChoice('"ar"'), true);
});

test("the choice is stored as JSON for the cloud sync and read back", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  writeLearnerLanguage(storage, "en");
  assert.equal(store.get(LEARNER_STORAGE_KEY), '"en"');
  assert.equal(readLearnerLanguage(storage), "en");
  assert.equal(readLearnerLanguage(null), "ar");
});

test("any language on the list can be the learner's: it starts from the English copy", () => {
  assert.equal(parseSpokenLanguage('"hi"'), "hi");
  assert.equal(parseLearnerLanguage('"hi"'), "en");
  assert.equal(parseSpokenLanguage("es-mx"), "es-mx");
  assert.equal(parseSpokenLanguage("klingon"), "ar");
  assert.equal(hasLearnerChoice('"es-mx"'), true);
  assert.equal(hasLearnerChoice('"klingon"'), false);
  assert.equal(learnerLanguageLabel("es-mx", "en"), "Mexican Spanish");
});

test("nobody is taught their own language, whichever form of it they speak", () => {
  const languages = [{ code: "es" }, { code: "de" }];
  assert.deepEqual(learnableLanguages("es-mx", languages), [{ code: "de" }]);
  assert.equal(learningAfterLearnerChange("es-mx", "es", languages), "de");
  assert.equal(learningAfterLearnerChange("hi", "es", languages), null);
});

test("an English speaker cannot pick English as the language to learn", () => {
  assert.deepEqual(
    learnableLanguages("en", LANGUAGES).map((language) => language.code),
    ["de"],
  );
  assert.deepEqual(
    learnableLanguages("ar", LANGUAGES).map((language) => language.code),
    ["en", "de"],
  );
});

test("saying you speak English while learning English moves you to German", () => {
  assert.equal(learningAfterLearnerChange("en", "en", LANGUAGES), "de");
  assert.equal(learningAfterLearnerChange("en", "de", LANGUAGES), null);
  assert.equal(learningAfterLearnerChange("ar", "en", LANGUAGES), null);
});

test("text is picked for the learner, and the start request only takes ar or en", () => {
  assert.equal(byLearner("en", "عربي", "English"), "English");
  assert.equal(byLearner("ar", "عربي", "English"), "عربي");
  // Outside a browser there is no stored choice: Arabic.
  assert.equal(learnerText("عربي", "English"), "عربي");
  assert.equal(cleanLearnerLanguage("en"), "en");
  assert.equal(cleanLearnerLanguage("hi"), "en");
  assert.equal(cleanLearnerLanguage("klingon"), "ar");
  assert.equal(cleanLearnerLanguage(undefined), "ar");
});

test("an English learner's English line is shown in German, a German line is checked", () => {
  assert.equal(looksEnglish("I want to go to the cinema with my friends"), true);
  assert.equal(looksEnglish("Ich will mit meinen Freunden ins Kino gehen"), false);
  assert.equal(looksEnglish("Kino"), false);
  assert.equal(shownMark(null, "I want to go to the cinema", "de", false, "en"), "say");
  assert.equal(shownMark(null, "Ich gehe ins Kino", "de", false, "en"), "check");
  // An Arabic speaker's English line while learning German stays a line to check.
  assert.equal(shownMark(null, "I want to go to the cinema", "de", false), "check");
});

test("a lesson's text: English for an English learner when it has some, Arabic otherwise", () => {
  assert.equal(lessonText("en", "اختر", "Pick"), "Pick");
  assert.equal(lessonText("en", "اختر", "  "), "اختر");
  assert.equal(lessonText("en", "اختر", undefined), "اختر");
  assert.equal(lessonText("ar", "اختر", "Pick"), "اختر");
  assert.equal(lessonText("ar", null, "Pick"), "");
});
