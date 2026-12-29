import assert from "node:assert/strict";
import test from "node:test";
import { cardSpeech } from "./card-speech.ts";

const says = (front: string, back: string, language: string) =>
  cardSpeech({ front, back }, language)?.text ?? null;

test("lesson, book and sample cards say their front", () => {
  assert.equal(says("Guten Morgen!", "صباح الخير!\nGood morning!", "de"), "Guten Morgen!");
  assert.equal(says("der Freund", "صاحب\nDer Freund ist da.", "de"), "der Freund");
  assert.equal(says("Tisch", "der Tisch", "de"), "Tisch");
  assert.equal(says("callado", "silent", "es"), "callado");
  assert.equal(says("me voy", "leaving", "es"), "me voy");
  assert.equal(says("on y va", "let's go", "fr"), "on y va");
  assert.equal(says("I am a student", "أنا طالب", "en"), "I am a student");
});

test("a card written the other way round says the learned side, never the meaning", () => {
  assert.equal(says("بيت", "das Haus", "de"), "das Haus");
  assert.equal(says("بيت", "house\ndas Haus", "de"), "das Haus");
  assert.equal(says("the house", "das Haus", "de"), "das Haus");
  assert.equal(says("house", "das Haus", "de"), "das Haus");
  assert.equal(says("good morning", "Guten Morgen", "de"), "Guten Morgen");
  assert.equal(says("the house", "la casa", "es"), "la casa");
  assert.equal(says("the station", "la gare", "fr"), "la gare");
});

test("only the learned language is said when a side mixes two", () => {
  assert.equal(says("Haus = بيت", "", "de"), "Haus");
  assert.equal(says("كيف بنقول Haus؟", "", "de"), "Haus");
  assert.equal(says("das Haus\nthe house", "بيت", "de"), "das Haus");
  assert.equal(says("das Haus (plural: Häuser)", "بيت", "de"), "das Haus");
});

test("nothing to say: no button", () => {
  assert.equal(says("", "", "de"), null);
  assert.equal(says("بيت", "منزل", "de"), null);
  assert.equal(says("رقم 5", "خمسة", "de"), null);
  assert.equal(says("…", "", "es"), null);
});

test("a number is said, and an English card in a German deck is said in English", () => {
  assert.equal(says("42", "zweiundvierzig", "de"), "42");
  assert.deepEqual(cardSpeech({ front: "Keep the change.", back: "خلّي الباقي." }, "de"), {
    text: "Keep the change.",
    language: "en",
  });
  assert.equal(cardSpeech({ front: "Bahnhof", back: "محطة" }, "de")?.language, "de");
  assert.equal(cardSpeech({ front: "la gare", back: "المحطة" }, "fr")?.language, "fr");
});

test("an Armenian card says its Armenian side, also beside the meaning", () => {
  assert.deepEqual(cardSpeech({ front: "տուն", back: "بيت" }, "hy"), {
    text: "տուն",
    language: "hy",
  });
  assert.equal(cardSpeech({ front: "տուն = بيت", back: "بيت" }, "hy")?.text, "տուն");
  assert.equal(cardSpeech({ front: "the house", back: "տունը" }, "hy")?.text, "տունը");
});

test("a Japanese card says its Japanese side, also beside the meaning", () => {
  assert.deepEqual(cardSpeech({ front: "図書館", back: "مكتبة" }, "ja"), {
    text: "図書館",
    language: "ja",
  });
  assert.equal(cardSpeech({ front: "いけ = بركة", back: "بركة" }, "ja")?.text, "いけ");
  assert.equal(cardSpeech({ front: "the station", back: "駅" }, "ja")?.text, "駅");
});

test("a Korean card says its Korean side, also beside the meaning", () => {
  assert.deepEqual(cardSpeech({ front: "도서관", back: "مكتبة" }, "ko"), {
    text: "도서관",
    language: "ko",
  });
  assert.equal(cardSpeech({ front: "나무 = شجرة", back: "شجرة" }, "ko")?.text, "나무");
  assert.equal(cardSpeech({ front: "the station", back: "역" }, "ko")?.text, "역");
});
