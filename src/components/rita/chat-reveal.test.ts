import assert from "node:assert/strict";
import test from "node:test";
import {
  heardCursor,
  heardTokenCount,
  LEARNER_PACE,
  REPLY_PACE,
  revealLength,
  revealTokens,
  SpokenTrail,
  speechWords,
  stepReveal,
  visibleTokenCount,
  type RevealPace,
} from "./chat-reveal.ts";

const pace = (over: Partial<RevealPace>): RevealPace => ({
  total: 100,
  target: null,
  running: true,
  done: false,
  ...REPLY_PACE,
  ...over,
});

test("a line is cut into whole words that end to end give back its text", () => {
  const text = "تصارع الأفكار، زي لما يكون مخك ما بسكت.";
  const tokens = revealTokens(text);
  assert.equal(tokens.map((t) => t.value).join(""), text);
  assert.deepEqual(
    tokens.map((t) => t.value.trim()),
    ["تصارع", "الأفكار،", "زي", "لما", "يكون", "مخك", "ما", "بسكت."],
  );
  assert.equal(revealLength(tokens), text.length);
  // Starts follow one another with no gap.
  tokens.forEach((token, i) => {
    if (i > 0) assert.equal(token.start, tokens[i - 1].start + tokens[i - 1].value.length);
  });
});

test("a foreign phrase and a bold phrase in a left-to-right line come whole", () => {
  const tokens = revealTokens("بالألماني بتقول **Guten Morgen** يا صاحبي");
  const chip = tokens.find((t) => t.kind === "foreign");
  assert.equal(chip?.value, "Guten Morgen");
  assert.deepEqual(chip?.words, ["guten", "morgen"]);
  assert.ok(!tokens.some((t) => t.value.includes("**")), "asterisks never show");

  const ltr = revealTokens("Say **good morning** to Anna");
  assert.deepEqual(
    ltr.map((t) => [t.kind, t.value]),
    [
      ["text", "Say "],
      ["phrase", "good morning"],
      ["text", " to "],
      ["text", "Anna"],
    ],
  );
});

test("paragraphs keep their own direction and index", () => {
  const tokens = revealTokens("مرحبا يا صاحبي\nGood morning everybody");
  assert.deepEqual([...new Set(tokens.map((t) => t.paragraph))], [0, 1]);
  assert.equal(tokens[0].direction, "rtl");
  assert.equal(tokens[tokens.length - 1].direction, "ltr");
});

test("spoken words ignore marks, letter variants and punctuation", () => {
  assert.deepEqual(speechWords("إِنّه، أحلى!"), ["انه", "احلي"]);
  assert.deepEqual(speechWords("مدرسة"), speechWords("مدرسه"));
  assert.deepEqual(speechWords("I'm fine."), ["i", "m", "fine"]);
});

test("the voice's words are found in the line, one piece per word", () => {
  const tokens = revealTokens("تمام، ساعتها خلينا نعيد ترتيب الأولويات.");
  assert.equal(heardTokenCount(tokens, []), 0);
  assert.equal(heardTokenCount(tokens, speechWords("تمام")), 1);
  assert.equal(heardTokenCount(tokens, speechWords("تمام ساعتها خلينا")), 3);
  assert.equal(heardTokenCount(tokens, speechWords("تمام ساعتها خلينا نعيد ترتيب الاولويات")), 6);
  // A word said differently moves on by one; the rest still lines up.
  assert.equal(heardTokenCount(tokens, ["تمام", "x", "خلينا"]), 3);
  // More words than the line: all of it.
  assert.equal(
    heardTokenCount(tokens, speechWords("تمام ساعتها خلينا نعيد ترتيب الاولويات بس")),
    6,
  );
  assert.equal(heardCursor(tokens, 6), revealLength(tokens));
  assert.equal(heardCursor(tokens, 1), tokens[1].start);
});

test("the spoken trail reads both per-sentence and whole-answer reports", () => {
  const perSentence = new SpokenTrail();
  perSentence.reset("a");
  perSentence.report("أهلا");
  perSentence.report("أهلا وسهلا.");
  assert.deepEqual(perSentence.report("كيف"), ["اهلا", "وسهلا", "كيف"]);
  assert.deepEqual(perSentence.report("كيف حالك؟"), ["اهلا", "وسهلا", "كيف", "حالك"]);
  // The same report twice does not add words.
  assert.deepEqual(perSentence.report("كيف حالك؟"), ["اهلا", "وسهلا", "كيف", "حالك"]);

  const whole = new SpokenTrail();
  whole.reset("b");
  whole.report("أهلا");
  whole.report("أهلا وسهلا.");
  whole.report("أهلا وسهلا. كيف");
  assert.deepEqual(whole.report("أهلا وسهلا. كيف حالك؟"), ["اهلا", "وسهلا", "كيف", "حالك"]);

  whole.reset("c");
  assert.deepEqual(whole.report("مرحبا"), ["مرحبا"]);
});

test("the writing waits for the voice, then follows it without going past it", () => {
  // Not playing yet and no word heard: nothing moves.
  assert.equal(stepReveal(0, pace({ running: false }), 16), 0);
  // Playing with no report: about the pace of speech.
  const free = stepReveal(0, pace({}), 100);
  assert.ok(free > 1 && free <= 2, `${free}`);
  // A heard word far ahead: the first new word shows at once, all of them within a second,
  // and the writing never passes it.
  let cursor = stepReveal(0, pace({ target: 40 }), 16);
  assert.ok(cursor > 1.5, `${cursor}`);
  for (let i = 0; i < 62; i += 1) cursor = stepReveal(cursor, pace({ target: 40 }), 16);
  assert.equal(cursor, 40);
  assert.equal(stepReveal(40, pace({ target: 40 }), 16), 40);
  // It never goes back when the voice reports less.
  assert.equal(stepReveal(50, pace({ target: 40 }), 16), 50);
});

test("a finished line is written out quickly and a long pause is not a jump", () => {
  let cursor = 0;
  let elapsed = 0;
  while (cursor < 100 && elapsed < 2000) {
    cursor = stepReveal(cursor, pace({ done: true }), 16);
    elapsed += 16;
  }
  assert.equal(cursor, 100);
  assert.ok(elapsed <= REPLY_PACE.settleMs + 50, `${elapsed}`);
  // A hidden tab for 5s counts as at most 100ms.
  assert.equal(
    stepReveal(0, pace({ target: 100 }), 5000),
    stepReveal(0, pace({ target: 100 }), 100),
  );
  assert.ok(stepReveal(0, pace({ target: 100 }), 5000) < 100);
  // A line that got shorter is never shown past its end.
  assert.equal(stepReveal(120, pace({}), 16), 100);
});

test("the learner's words come in faster than Uzywa's", () => {
  const learner = stepReveal(0, { ...pace({ total: 30 }), ...LEARNER_PACE }, 100);
  const reply = stepReveal(0, pace({ total: 30 }), 100);
  assert.ok(learner > reply);
});

test("pieces show once the writing reaches their start", () => {
  const tokens = revealTokens("واحد اثنين ثلاثة");
  assert.equal(visibleTokenCount(tokens, 0), 0);
  assert.equal(visibleTokenCount(tokens, 0.5), 1);
  assert.equal(visibleTokenCount(tokens, tokens[1].start), 1);
  assert.equal(visibleTokenCount(tokens, tokens[1].start + 0.1), 2);
  assert.equal(visibleTokenCount(tokens, revealLength(tokens)), 3);
});
