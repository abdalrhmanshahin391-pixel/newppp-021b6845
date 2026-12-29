import assert from "node:assert/strict";
import test from "node:test";
import { skipsFiller } from "./short-turn.ts";

test("commands, thinking sounds and one-word answers get no filler", () => {
  for (const text of [
    "خلص",
    "خلص، خلص.",
    "وقفي",
    "أمم...",
    "إيه.",
    "نوب",
    "Stop!",
    "um",
    "مش",
    "",
  ]) {
    assert.equal(skipsFiller(text), true, text);
  }
});

test("a real question or sentence still gets one", () => {
  for (const text of [
    "شو بتعرفي عن الثورة الفرنسية؟",
    "كيف بنحكيها بالإنجليزي؟",
    "What does Guten Morgen mean?",
    "بدي أتعلم الألماني",
  ]) {
    assert.equal(skipsFiller(text), false, text);
  }
});

test("a short real question is not mistaken for a command", () => {
  assert.equal(skipsFiller("شو يعني هاي"), false);
  assert.equal(skipsFiller("Was ist das?"), false);
});

test("a Japanese or Korean line is long by its words, not by its spaces", () => {
  assert.equal(skipsFiller("昨日、友達と映画を見ました。"), false);
  assert.equal(skipsFiller("はい"), true);
  assert.equal(skipsFiller("네"), true);
  assert.equal(skipsFiller("어제 친구하고 영화를 봤어요"), false);
});
