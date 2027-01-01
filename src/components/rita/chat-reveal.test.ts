import assert from "node:assert/strict";
import test from "node:test";
import {
  heardTokenCount,
  LEARNER_PACE,
  REPLY_PACE,
  revealLength,
  revealTokens,
  SpokenTrail,
  speechWords,
  spokenSoFar,
  stepWords,
  wordCap,
  type WordPace,
} from "./chat-reveal.ts";

const pace = (over: Partial<WordPace>): WordPace => ({
  heard: null,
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
  assert.equal(tokens[5].start + tokens[5].value.length, revealLength(tokens));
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

test("before any word is said, nothing shows and the line waits", () => {
  const tokens = revealTokens("Hallo, wie geht es dir?");
  assert.equal(wordCap(tokens.length, pace({ running: false })), 0);
  assert.equal(stepWords(tokens, 0, pace({ running: false }), 10_000), 0);
});

test("the words never go past what her voice has said", () => {
  const tokens = revealTokens("Hallo, wie geht es dir?");
  const heard = pace({ heard: 2 });
  assert.equal(stepWords(tokens, 0, heard, 1000), 1);
  assert.equal(stepWords(tokens, 1, heard, 1000), 2);
  // At the last word she said: wait, however long it takes.
  assert.equal(stepWords(tokens, 2, heard, 60_000), 2);
  // She says the next word: it shows at once (after the short gap between words).
  assert.equal(stepWords(tokens, 2, pace({ heard: 3 }), REPLY_PACE.stepMs), 3);
  assert.equal(stepWords(tokens, 2, pace({ heard: 3 }), 10), 2);
});

test("words she said together still come in one after another, quickly", () => {
  const tokens = revealTokens("eins zwei drei vier");
  const all = pace({ heard: tokens.length });
  let shown = 0;
  let time = 0;
  while (shown < tokens.length && time < 2000) {
    time += REPLY_PACE.stepMs;
    shown = stepWords(tokens, shown, all, REPLY_PACE.stepMs);
  }
  assert.equal(shown, tokens.length);
  assert.ok(time <= tokens.length * REPLY_PACE.stepMs);
});

test("with no word reports, the words come at about her pace while her voice plays", () => {
  const tokens = revealTokens("Natürlich kann ich das erklären");
  // The next word waits for the time it takes to say the one before it.
  const first = tokens[0].value.trim().length * REPLY_PACE.msPerChar;
  assert.equal(stepWords(tokens, 1, pace({}), first - 1), 1);
  assert.equal(stepWords(tokens, 1, pace({}), first), 2);
  assert.equal(stepWords(tokens, 0, pace({}), REPLY_PACE.stepMs), 1);
});

test("when she has finished, the last words always come in, quickly", () => {
  const tokens = revealTokens("Ich kann das gern erklären.");
  const done = pace({ done: true, heard: 2, running: false });
  assert.equal(wordCap(tokens.length, done), tokens.length);
  let shown = 2;
  for (let step = 0; step < tokens.length; step += 1)
    shown = stepWords(tokens, shown, done, REPLY_PACE.stepMs);
  assert.equal(shown, tokens.length);
  assert.equal(stepWords(tokens, tokens.length, done, 0), tokens.length);
});

test("the learner's words come in faster than Uzywa's", () => {
  assert.ok(LEARNER_PACE.stepMs <= REPLY_PACE.stepMs);
  assert.equal(LEARNER_PACE.msPerChar, 0);
  const tokens = revealTokens("ich habe heute gelernt");
  assert.equal(stepWords(tokens, 1, pace({ ...LEARNER_PACE }), LEARNER_PACE.stepMs), 2);
});

test("each word the worker plays adds to what she has said", () => {
  let said = "";
  for (const word of ["Hallo,", "wie", "geht's?"]) {
    said = spokenSoFar({ text: word, spoken: true }, said) ?? said;
  }
  assert.equal(said, "Hallo, wie geht's?");
  // The model's text before it is spoken is not her voice.
  assert.equal(spokenSoFar({ text: "Hallo, wie geht's?", spoken: false }, ""), null);
  assert.equal(spokenSoFar({ text: "nicht", spoken: true, will_be_spoken: false }, ""), null);
  assert.equal(spokenSoFar({ text: "  ", spoken: true }, "Hallo"), null);
  // The newer protocol sends the whole answer so far.
  assert.equal(
    spokenSoFar({ text: "wie", spoken_progress: { accumulated_text: " Hallo, wie " } }, "x"),
    "Hallo, wie",
  );
  assert.equal(spokenSoFar({ text: "wie", spoken_status: "new" }, ""), null);
});

test("Japanese comes in word by word, as the voice reports it in pieces of any length", () => {
  const text = "いいですね！どんな仕事をしていますか？";
  const tokens = revealTokens(text);
  assert.equal(tokens.map((t) => t.value).join(""), text);
  assert.ok(tokens.length >= 5, "not one block");
  assert.ok(
    tokens.every((t) => /\p{L}/u.test(t.value)),
    "a mark stays with its word",
  );
  tokens.forEach((token, i) => {
    if (i > 0) assert.equal(token.start, tokens[i - 1].start + tokens[i - 1].value.length);
  });
  let said = "";
  const counts = ["いいです", "ね！", "どんな", "仕事を", "していますか？"].map((piece) => {
    said = spokenSoFar({ text: piece, spoken: true }, said) ?? said;
    return heardTokenCount(tokens, speechWords(said));
  });
  assert.equal(said, text, "no spaces between the pieces");
  assert.deepEqual(
    counts,
    [...counts].sort((a, b) => a - b),
  );
  assert.ok(counts[0] > 0 && counts[2] < tokens.length);
  assert.equal(counts.at(-1), tokens.length);
});

test("Korean keeps its spaces and comes in word by word", () => {
  const tokens = revealTokens("와, 대단하네요! 거기서 일해요?");
  assert.equal(tokens.length, 4);
  assert.equal(spokenSoFar({ text: "대단하네요!", spoken: true }, "와,"), "와, 대단하네요!");
  assert.equal(heardTokenCount(tokens, speechWords("와, 대단하네요!")), 2);
});

test("an example on its own line comes in word by word; a phrase in the sentence comes whole", () => {
  const text = "قول Good morning. مثال: Hello, I'm Ahmed. Nice to meet you.";
  const tokens = revealTokens(text);
  assert.deepEqual(
    tokens.map((t) => [t.kind, t.value.trim()]),
    [
      ["text", "قول"],
      ["foreign", "Good morning"],
      ["text", "مثال:"],
      ...["Hello,", "I'm", "Ahmed.", "Nice", "to", "meet", "you."].map((w) => ["example", w]),
    ],
  );
  assert.equal(tokens[1].tail, ".", "the full stop comes with the phrase");
  assert.equal(heardTokenCount(tokens, speechWords("قول Good morning. مثال: Hello, I'm")), 5);
  // The learner's own words never leave their sentence.
  assert.ok(revealTokens(text, true).every((t) => t.kind !== "example"));
});
