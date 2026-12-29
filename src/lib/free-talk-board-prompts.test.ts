import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { boardCardLine, boardExplainRequest, talkAnswerCode } from "./free-talk-board-prompts.ts";
import { talkExplainRequest } from "./free-talk-explain.ts";

const LESSON = {
  quote: "nach der Arbeit",
  context: "The line: Ich gehe nach der Arbeit ins Kino.",
  list: false,
};
const print = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

test("Arabic and English speakers' requests are what they were, byte for byte", () => {
  for (const language of ["automatic", "ar", "en"] as const)
    for (const learner of ["ar", "en"] as const)
      assert.deepEqual(
        boardExplainRequest({ ...LESSON, language, learner }),
        talkExplainRequest({ ...LESSON, language, learner }),
      );
  assert.equal(
    print(boardExplainRequest({ ...LESSON, language: "automatic" })),
    "768be18d5a8b3ce3",
  );
  assert.equal(
    print(boardExplainRequest({ ...LESSON, language: "automatic", learner: "en" })),
    "2c88b1a7e82d72aa",
  );
  assert.equal(print([boardCardLine("ar"), boardCardLine("en")]), "1ffb54a52ce1285e");
});

test("another speaker's words are explained in their own language", () => {
  for (const [learner, name] of [
    ["hi", "Hindi"],
    ["es-mx", "Mexican Spanish"],
  ]) {
    for (const quote of [LESSON.quote, "Arbeit"]) {
      const [system, user] = boardExplainRequest({
        ...LESSON,
        quote,
        language: "automatic",
        learner,
      }).messages;
      assert.match(system.content, new RegExp(`The explanation language is ${name}`));
      assert.match(system.content, new RegExp(`<meaning>.* in ${name}, also`));
      assert.doesNotMatch(system.content, /simple English|already English|Jordanian/);
      assert.match(user.content, /Arbeit \| <meaning>/);
    }
    assert.match(boardCardLine(learner), new RegExp(`the back its meaning in ${name}`));
    assert.doesNotMatch(boardCardLine(learner), /Arabic/);
  }
  assert.equal(talkAnswerCode("en", "hi"), "en");
  assert.equal(talkAnswerCode("automatic", "en"), "en");
});
