import assert from "node:assert/strict";
import test from "node:test";
import {
  helperSkeleton,
  replyHelperRequest,
  textRequest,
  tidyHelperAnswer,
} from "./study-text-prompt.ts";

test("the code picks each quick helper's shape from the selection", () => {
  // "Explain it to me" never has a table; a question gets its answer as the pattern.
  for (const kind of ["word", "phrase", "sentence", "rule", "arabic_only"])
    assert.doesNotMatch(helperSkeleton("gist", kind, "Woher kommst du?", false), /\|/, kind);
  assert.match(helperSkeleton("gist", "phrase", "Woher kommst du?", false), /usual answer/);
  assert.doesNotMatch(helperSkeleton("gist", "sentence", "Ich heiße Sara.", false), /usual answer/);
  assert.match(
    helperSkeleton("each_word", "sentence", "Ich heiße Sara.", false),
    /\| الكلمة \| المعنى \|/,
  );
  assert.equal(helperSkeleton("explain", "sentence", "x", false), "");
  const request = textRequest({
    action: "each_word",
    language: "automatic",
    quote: "Woher kommst du?",
    context: "C",
    kind: "phrase",
  });
  assert.match(
    request.messages[1].content,
    /ANSWER SKELETON:\n.*\n\[\[SHEET\]\]\n\| الكلمة \| المعنى \|/,
  );
  assert.doesNotMatch(
    textRequest({ action: "explain", language: "automatic", quote: "x", context: "C" }).messages[1]
      .content,
    /SKELETON/,
  );
});

test("a quick helper's table always has its head and clean cells", () => {
  const summary = tidyHelperAnswer(
    "summarize_section",
    "هاد القسم بعلّمك Sie.  \n[[SHEET]]\n\n| Guten Tag, Frau Kraft. — | مرحبا |\n| Herr Müller | السيد مولر |\n| مع شخص لا نعرفه نستعمل Sie. | مع شخص ما منعرفه |",
    false,
  );
  assert.equal(
    summary,
    "هاد القسم بعلّمك Sie.\n[[SHEET]]\n| الجملة | المعنى |\n| Guten Tag, Frau Kraft. | مرحبا |",
  );
  const words = tidyHelperAnswer(
    "each_word",
    "يعني: من وين إنت؟\n[[SHEET]]\n| الكلمة | المعنى |\n|---|---|\n| Woher — من وين | من وين |",
    false,
  );
  assert.equal(words, "يعني: من وين إنت؟\n[[SHEET]]\n| الكلمة | المعنى |\n| Woher | من وين |");
  assert.equal(tidyHelperAnswer("explain", "a\n\nb", false), "a\nb");
});

test("the quick helpers clear up the one thing a beginner would wonder about", () => {
  // Dec 2026: the du section's example says «Ich heiße Sara…» and a beginner could not see why.
  const request = textRequest({
    action: "gist",
    language: "automatic",
    quote: "Ich heiße Sara und ich komme aus Jordanien.",
    context: "C",
    kind: "multi_block",
  });
  assert.match(request.messages[0].content, /CLEAR THE PUZZLE/);
  assert.match(request.messages[0].content, /du is for asking the other person/);
  assert.match(request.messages[1].content, /\n! <the one thing a beginner would wonder about/);
  for (const action of ["gist", "summarize_section"] as const)
    for (const kind of ["word", "sentence", "rule"])
      assert.match(helperSkeleton(action, kind, "x", false), /^! </m, `${action} ${kind}`);
  assert.match(helperSkeleton("each_word", "sentence", "x", false), /"! "/);
  assert.match(helperSkeleton("summarize_section", "rule", "x", false), /Up to 4 rows/);
});

test("the quick helpers on Uzywa's own answer use the lesson's prompts with her answer", () => {
  const request = replyHelperRequest({
    action: "each_word",
    language: "automatic",
    quote: "Ich heiße Sara.",
    context: "يعني: اسمي سارة",
  });
  assert.match(request.messages[1].content, /From Uzywa's own written answer/);
  assert.match(request.messages[1].content, /\| الكلمة \| المعنى \|/);
  const lesson = textRequest({ action: "each_word", language: "automatic", quote: "x", context: "y" });
  assert.equal(request.messages[0].content, lesson.messages[0].content);
});
