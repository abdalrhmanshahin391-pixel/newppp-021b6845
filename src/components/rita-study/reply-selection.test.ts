import assert from "node:assert/strict";
import test from "node:test";
import { replyPracticeLines } from "./reply-selection.ts";

test("a word-by-word table in Uzywa's answer becomes one line per row for practice", () => {
  // Dec 2026: the learner split a sentence word by word, then selected the answer for flashcards.
  const text = replyPracticeLines([
    { text: "يعني: أنا اسمي سارة", row: null, cell: null, head: false },
    { text: "الكلمة", row: 0, cell: 0, head: true },
    { text: "المعنى", row: 0, cell: 1, head: true },
    { text: "Ich", row: 1, cell: 2, head: false },
    { text: "أنا", row: 1, cell: 3, head: false },
    { text: "heiße", row: 2, cell: 4, head: false },
    { text: "اسمي", row: 2, cell: 5, head: false },
    { text: "(مع ich)", row: 2, cell: 5, head: false },
  ]);
  assert.equal(text, "يعني: أنا اسمي سارة\nIch – أنا\nheiße – اسمي (مع ich)");
  assert.equal(replyPracticeLines([]), "");
});
