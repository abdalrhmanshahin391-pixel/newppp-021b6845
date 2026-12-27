import assert from "node:assert/strict";
import test from "node:test";
import { fillerLanguage } from "./filler-language.ts";
import { looksEnglish, shownMark } from "./rita-grammar-mark.ts";
import { coachPrompt } from "./sentence-coach.ts";

const call = (learning: string | null, explains = "automatic") => ({
  learning,
  explains,
  dialect: "ar-JO",
});

test("the listening sound follows the language just spoken", () => {
  assert.equal(fillerLanguage("Je m'appelle Sami, et du coup…", call("fr")), "fr");
  assert.equal(fillerLanguage("Hoy he ido a la playa", call("es")), "es");
  assert.equal(fillerLanguage("What does this word mean, and how do you say it?", call("fr")), "en");
  assert.equal(fillerLanguage("شو يعني dommage؟", call("fr")), "ar");
});

test("German and English calls keep their sounds", () => {
  assert.equal(fillerLanguage("Ich komme aus Jordanien", call("de")), "de");
  assert.equal(fillerLanguage("I live in Amman", call("en")), "ar");
  assert.equal(fillerLanguage("I live in Amman", call("en", "en")), "en");
  assert.equal(fillerLanguage("", call("fr")), "ar");
});

test("a French or Spanish line is not taken for English", () => {
  for (const line of [
    "On a mangé une pizza hier soir",
    "J'ai une question",
    "He ido a la playa con mi hermana",
    "Me gusta el café",
  ])
    assert.equal(looksEnglish(line), false, line);
  assert.equal(looksEnglish("I want to go to the cinema with my friends"), true);
  assert.equal(shownMark(null, "I want to go to the beach", "es", false, "en"), "say");
  assert.equal(shownMark(null, "Quiero ir a la playa", "es", false, "en"), "check");
});

test("the sentence panel does not correct what only the recogniser spelled", () => {
  const prompt = (learning: string) => coachPrompt("casual", true, "ar", null, learning);
  assert.match(prompt("fr"), /mangé \/ manger/);
  assert.match(prompt("es"), /esta \/ está/);
  assert.doesNotMatch(prompt("de"), /nobody can hear/);
});
