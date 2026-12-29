import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_STOP_WORDS,
  WORD_EXERCISES,
  MAX_STOP_SENTENCES,
  blankSentence,
  buildWordSteps,
  cleanStopSentence,
  cleanStopSentences,
  cleanStopWord,
  cleanStopWords,
  gapChoices,
  lacksEnglish,
  stepForLearner,
  stepUntranslated,
  stopForLearner,
  wordsForLearner,
  sameSentence,
  sentenceOptions,
  sentencePool,
  exercisesHeard,
  gapIn,
  sentenceTiles,
  stepSentences,
  letterTiles,
  matchGroups,
  owedAfter,
  roundHistory,
  roundStars,
  sameWord,
  spokenWord,
  stepWords,
  wordExerciseList,
  wordOptions,
  wordRoundResult,
  wordStageOf,
  type StopWord,
  type WordStep,
} from "./path-words.ts";

/** A repeatable random for the tests. */
function seeded(seed = 7) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const ITEM = "0b6c1f7e-6f0a-4c39-9a64-5f3f3c1e2a10";

function words(): StopWord[] {
  return cleanStopWords(
    [
      {
        word: "Hund",
        article: "der",
        plural: "Hunde",
        meaning: "كلب",
        example: "Der Hund schläft.",
        example_ar: "الكلب نايم.",
        emoji: "🐶",
      },
      { word: "die Katze", meaning: "قطة", example: "Die Katze trinkt Milch.", emoji: "🐱" },
      { word: "Haus", article: "das", meaning: "بيت", example: "Das Haus ist groß." },
      { word: "Buch", article: "das", meaning: "كتاب", example: "Ich lese ein Buch." },
      { word: "laufen", meaning: "يركض", example: "Wir laufen schnell." },
      { word: "Apfel", article: "der", meaning: "تفاحة", example: "Der Apfel ist rot." },
    ],
    "de",
  );
}

test("a word is cleaned: article moved out of the word, limits, only a real emoji", () => {
  const cat = cleanStopWord({ word: "  die   Katze ", meaning: " قطة ", emoji: "cat" }, "de");
  assert.ok(cat);
  assert.equal(cat.word, "Katze");
  assert.equal(cat.article, "die");
  assert.equal(cat.emoji, "");
  assert.equal(cat.meaning, "قطة");
  // English keeps no article or plural.
  const apple = cleanStopWord(
    { word: "apple", article: "der", plural: "apples", meaning: "تفاحة", emoji: "🍎" },
    "en",
  );
  assert.equal(apple?.article, null);
  assert.equal(apple?.plural, "");
  assert.equal(apple?.emoji, "🍎");
  // A word or a meaning missing: not a word.
  assert.equal(cleanStopWord({ word: "Hund" }, "de"), null);
  assert.equal(cleanStopWord({ meaning: "كلب" }, "de"), null);
  assert.equal(cleanStopWord("Hund", "de"), null);
  // A voice path from elsewhere is dropped.
  const odd = cleanStopWord({ word: "Hund", meaning: "كلب", audio: "../secret.mp3" }, "de");
  assert.equal(odd?.audio, "");
  // An unknown article is ignored.
  assert.equal(cleanStopWord({ word: "Hund", article: "le", meaning: "كلب" }, "de")?.article, null);
});

test("a list keeps one entry per word, fresh ids, and at most the limit", () => {
  const list = cleanStopWords(
    [
      { id: "same-id", word: "Hund", article: "der", meaning: "كلب" },
      { id: "same-id", word: "der hund", meaning: "كلب" },
      { id: "same-id", word: "Katze", article: "die", meaning: "قطة" },
    ],
    "de",
  );
  assert.equal(list.length, 2);
  assert.notEqual(list[0].id, list[1].id);
  const many = Array.from({ length: 40 }, (_, i) => ({ word: `Wort${i}`, meaning: `كلمة ${i}` }));
  assert.equal(cleanStopWords(many, "de").length, MAX_STOP_WORDS);
  assert.deepEqual(cleanStopWords("nope", "de"), []);
});

test("the voice says a noun with its article; an older recording's path is kept", () => {
  const [dog] = words();
  assert.equal(spokenWord(dog), "der Hund");
  // An older stop's recordings stay in its row; anything else is dropped.
  const audio = `words/${ITEM}/w-1-w-abc123.mp3`;
  assert.equal(cleanStopWord({ ...dog, audio }, "de")?.audio, audio);
  assert.equal(cleanStopWord({ ...dog, audio: "https://x.y/z.mp3" }, "de")?.audio, "");
});

test("the exercises saved: empty means all", () => {
  assert.deepEqual(wordExerciseList(null), WORD_EXERCISES);
  assert.deepEqual(wordExerciseList([]), WORD_EXERCISES);
  assert.deepEqual(wordExerciseList(["speak", "meaning", "nope"]), ["meaning", "speak"]);
});

test("choices hold the right word once, and never two words with one meaning", () => {
  const list = [
    ...words(),
    ...cleanStopWords([{ word: "Köter", article: "der", meaning: "كلب" }], "de"),
  ];
  const random = seeded(3);
  for (let round = 0; round < 50; round++) {
    const right = round % list.length;
    const options = wordOptions(list, right, random);
    assert.equal(options.length, 4);
    assert.equal(options.filter((i) => i === right).length, 1);
    const meanings = options.map((i) => list[i].meaning);
    assert.equal(new Set(meanings).size, meanings.length);
  }
  // Two words: two choices.
  assert.equal(wordOptions(list.slice(0, 2), 0, random).length, 2);
});

test("letter tiles are the word's letters, never in the right order", () => {
  const random = seeded(11);
  for (const word of ["Hund", "Katze", "laufen", "Apfel"]) {
    for (let i = 0; i < 30; i++) {
      const tiles = letterTiles(word, random);
      assert.ok(tiles);
      assert.notEqual(tiles.join(""), word.toLowerCase());
      assert.deepEqual([...tiles].sort(), [...word.toLowerCase()].sort());
    }
  }
  assert.equal(letterTiles("ab"), null);
  assert.equal(letterTiles("to run"), null);
  assert.equal(letterTiles("Donaudampfschiff"), null);
  assert.equal(letterTiles("aaa"), null);
});

test("a gap only when the sentence holds the word as written", () => {
  const [dog, , , book, run] = words();
  assert.deepEqual(blankSentence(dog), { before: "Der ", after: " schläft." });
  assert.deepEqual(blankSentence(book), { before: "Ich lese ein ", after: "." });
  assert.deepEqual(blankSentence(run), { before: "Wir ", after: " schnell." });
  // Part of a longer word does not count.
  assert.equal(blankSentence({ ...dog, example: "Die Hundehütte ist alt." }), null);
  assert.equal(blankSentence({ ...dog, example: "" }), null);
  // Letters outside English count as letters.
  assert.equal(blankSentence({ ...dog, word: "groß", example: "Er ist großartig." }), null);
});

test("match groups hold three to five words", () => {
  assert.deepEqual(matchGroups([1, 2]), []);
  for (let n = 3; n <= 20; n++) {
    const groups = matchGroups(Array.from({ length: n }, (_, i) => i));
    assert.equal(groups.flat().length, n);
    for (const group of groups) assert.ok(group.length >= 3 && group.length <= 5, `${n}`);
  }
});

test("a round meets every word, asks one understand question each, then practises", () => {
  const list = words();
  const steps = buildWordSteps(list, WORD_EXERCISES, { random: seeded(5) });
  const learn = steps.filter((step) => step.type === "learn");
  assert.equal(learn.length, list.length);
  const understand = steps.filter((step) => ["meaning", "listen", "reverse"].includes(step.type));
  assert.equal(understand.length, list.length);
  assert.deepEqual(
    understand.map((step) => stepWords(step)[0]).sort(),
    list.map((_, i) => i),
  );
  // The three understand kinds take turns.
  assert.deepEqual([...new Set(understand.map((step) => step.type))].sort(), [
    "listen",
    "meaning",
    "reverse",
  ]);
  // Stages never go back.
  const order = { learn: 0, understand: 1, practise: 2 };
  for (let i = 1; i < steps.length; i++)
    assert.ok(order[wordStageOf(steps[i])] >= order[wordStageOf(steps[i - 1])]);
  const kinds = new Set(steps.map((step) => step.type));
  for (const kind of ["match", "letters", "blank", "speak"])
    assert.ok(kinds.has(kind as never), kind);
  assert.ok(steps.filter((step) => step.type === "speak").length <= 3);
});

test("a round follows the exercises chosen, and repeating mistakes keeps to those words", () => {
  const list = words();
  const onlyMeaning = buildWordSteps(list, ["meaning"], { random: seeded(2) });
  assert.ok(onlyMeaning.every((step) => step.type === "learn" || step.type === "meaning"));
  const retry = buildWordSteps(list, WORD_EXERCISES, {
    only: { words: [1, 4], sentences: [] },
    random: seeded(9),
  });
  for (const step of retry) {
    if (step.type === "match") assert.equal(step.words.length, 3);
    else if ("word" in step) assert.ok([1, 4].includes(step.word));
    else assert.fail(`a sentence step in a words-only retry: ${step.type}`);
  }
  // Retry still finds wrong choices among all the words.
  const ask = retry.find((step) => step.type === "meaning" || step.type === "reverse");
  assert.ok(ask && "options" in ask && ask.options.length === 4);
  assert.deepEqual(buildWordSteps([], WORD_EXERCISES), []);
});

test("the result counts graded steps and names the words to review", () => {
  const list = words();
  const steps = buildWordSteps(list, ["meaning", "match", "speak"], { random: seeded(4) });
  const results: Record<number, { right: boolean; missed?: number[] }> = {};
  let firstWrong = -1;
  steps.forEach((step, index) => {
    if (step.type === "meaning") {
      const wrong = firstWrong === -1;
      if (wrong) firstWrong = step.word;
      results[index] = { right: !wrong };
    }
    if (step.type === "match") results[index] = { right: false, missed: [step.words[0]] };
  });
  const summary = wordRoundResult(steps, results);
  const matches = steps.filter((step) => step.type === "match");
  assert.equal(summary.graded, list.length + matches.length);
  assert.equal(summary.right, list.length - 1);
  const review = new Set([
    firstWrong,
    ...matches.map((step) => (step as { words: number[] }).words[0]),
  ]);
  assert.deepEqual(
    summary.review,
    [...review].sort((a, b) => a - b),
  );
  assert.equal(summary.learnt.length + summary.review.length, list.length);
});

test("the stop is finished only once every mistake came right, however many rounds it takes", () => {
  const ask = (word: number): WordStep => ({ type: "meaning", word, options: [0, 1, 2] });
  const steps = [ask(0), ask(1), ask(2)];
  const right = { right: true };
  const wrong = { right: false };
  // The whole stop: words 0 and 2 went wrong.
  const first = owedAfter(null, steps, { 0: wrong, 1: right, 2: wrong });
  assert.deepEqual(first, { words: [0, 2], sentences: [] });
  // A round over the mistakes: 0 came right, 2 again wrong.
  const second = owedAfter(first, [ask(0), ask(2)], { 0: right, 1: wrong });
  assert.deepEqual(second.words, [2]);
  // A word that was fine before is owed again when it goes wrong in the retry.
  const board: WordStep = { type: "match", words: [2, 1, 0] };
  const third = owedAfter(second, [ask(2), board], { 0: right, 1: { right: false, missed: [1] } });
  assert.deepEqual(third.words, [1]);
  assert.deepEqual(owedAfter(third, [ask(1)], { 0: right }), { words: [], sentences: [] });
  // What the retry did not ask is still owed.
  assert.deepEqual(owedAfter({ words: [0, 2], sentences: [1] }, [ask(0)], { 0: right }), {
    words: [2],
    sentences: [1],
  });
});

test("answers compare without case, spacing or ß/ss", () => {
  assert.ok(sameWord(" hund ", "Hund"));
  assert.ok(sameWord("strasse", "Straße"));
  assert.ok(!sameWord("schon", "schön"));
});

const SENTENCES = cleanStopSentences([
  { text: "Wie heißt du?", meaning: "شو اسمك؟", focus: "heißt" },
  { text: "Ich wohne in Berlin.", meaning: "أنا ساكن ببرلين.", focus: "wohne" },
  { text: "Das ist mein Hund.", meaning: "هاد كلبي.", focus: "Katze" },
  { text: "wie  heißt du?", meaning: "مكرّرة" },
  { text: "Ohne Bedeutung." },
]);

test("sentences are cleaned: each once, a focus only when it is in the sentence", () => {
  assert.equal(SENTENCES.length, 3);
  assert.equal(SENTENCES[0].focus, "heißt");
  assert.equal(SENTENCES[2].focus, "");
  assert.equal(cleanStopSentence({ text: "Hallo!" }), null);
  const many = Array.from({ length: 30 }, (_, i) => ({ text: `Satz ${i}`, meaning: `جملة ${i}` }));
  assert.equal(cleanStopSentences(many).length, MAX_STOP_SENTENCES);
});

test("the sentence pool holds the stop's sentences, then the examples, each once", () => {
  const list = words();
  const pool = sentencePool(list, SENTENCES);
  assert.deepEqual(
    pool.slice(0, 3).map((item) => item.sentence),
    [0, 1, 2],
  );
  // Examples need a translation: «die Katze» has one, a word without example_ar does not count.
  const examples = pool.filter((item) => item.word !== undefined);
  assert.ok(examples.every((item) => list[item.word!].example_ar));
  assert.equal(new Set(pool.map((item) => item.text.toLowerCase())).size, pool.length);
  // An example's focus is its word when the example holds it.
  const dog = pool.find((item) => item.word === 0)!;
  assert.equal(dog.focus, "Hund");
});

test("sentence choices, tiles, gaps and the built sentence", () => {
  const list = words();
  const pool = sentencePool(list, SENTENCES);
  const random = seeded(13);
  for (let right = 0; right < pool.length; right++) {
    const options = sentenceOptions(pool, right, random);
    assert.equal(options.filter((i) => i === right).length, 1);
    assert.equal(new Set(options.map((i) => pool[i].meaning)).size, options.length);
  }
  for (let i = 0; i < 20; i++) {
    const tiles = sentenceTiles("Ich wohne in Berlin.", random);
    assert.ok(tiles);
    assert.notEqual(tiles.join(" "), "Ich wohne in Berlin.");
    assert.deepEqual([...tiles].sort(), ["Berlin.", "Ich", "in", "wohne"]);
  }
  assert.equal(sentenceTiles("Hallo du"), null);
  assert.ok(sameSentence(["Ich", "wohne", "in", "Berlin."], " Ich  wohne in Berlin. "));
  assert.ok(!sameSentence(["wohne", "Ich", "in", "Berlin."], "Ich wohne in Berlin."));
  const choices = gapChoices(pool, list, 1, random);
  assert.ok(choices.includes("wohne"));
  assert.equal(new Set(choices.map((c) => c.toLowerCase())).size, choices.length);
  assert.ok(choices.every((c) => !/\s/.test(c)));
});

test("a round with sentences meets them, asks their meaning, orders them and fills their gaps", () => {
  const list = words();
  const steps = buildWordSteps(list, WORD_EXERCISES, { sentences: SENTENCES, random: seeded(21) });
  const met = steps.filter((step) => step.type === "learn_sentence");
  assert.equal(met.length, SENTENCES.length);
  const kinds = steps.map((step) => step.type);
  for (const kind of ["sentence_meaning", "sentence_order", "sentence_gap"])
    assert.ok(kinds.includes(kind as never), kind);
  // Own sentences come first for meaning and order.
  const firstMeaning = steps.find((step) => step.type === "sentence_meaning");
  const pool = sentencePool(list, SENTENCES);
  assert.ok(
    firstMeaning && pool[(firstMeaning as { sentence: number }).sentence].sentence !== undefined,
  );
  // A gap only in an own sentence with a focus word, and the focus is a choice.
  for (const step of steps)
    if (step.type === "sentence_gap") {
      const item = pool[step.sentence];
      assert.ok(item.sentence !== undefined && item.focus);
      assert.ok(step.options.includes(item.focus));
      assert.equal(step.before + item.focus + step.after, item.text);
    }
  // Stages still never go back.
  const order = { learn: 0, understand: 1, practise: 2 };
  for (let i = 1; i < steps.length; i++)
    assert.ok(order[wordStageOf(steps[i])] >= order[wordStageOf(steps[i - 1])], steps[i].type);
  // Without the sentence exercises: no sentence questions (the sentences are still met).
  const plain = buildWordSteps(list, ["meaning"], { sentences: SENTENCES, random: seeded(2) });
  assert.ok(plain.every((step) => ["learn", "learn_sentence", "meaning"].includes(step.type)));
});

test("missed sentences are reviewed and retried on their own", () => {
  const list = words();
  const steps = buildWordSteps(list, ["sentence_meaning", "sentence_order"], {
    sentences: SENTENCES,
    random: seeded(8),
  });
  const results: Record<number, { right: boolean }> = {};
  let missed = -1;
  steps.forEach((step, index) => {
    if (step.type === "sentence_meaning" || step.type === "sentence_order") {
      const wrong = missed === -1;
      if (wrong) missed = step.sentence;
      results[index] = { right: !wrong };
    }
  });
  const summary = wordRoundResult(steps, results);
  assert.deepEqual(summary.reviewSentences, [missed]);
  assert.deepEqual(summary.review, []);
  const retry = buildWordSteps(list, ["sentence_meaning", "sentence_order"], {
    sentences: SENTENCES,
    only: { words: summary.review, sentences: summary.reviewSentences },
    random: seeded(3),
  });
  assert.ok(retry.length > 0);
  for (const step of retry) assert.deepEqual(stepSentences(step), [missed]);
});

test("the round's history follows each word and sentence; stars follow the share", () => {
  const steps: WordStep[] = [
    { type: "learn", word: 0 },
    { type: "meaning", word: 0, options: [0, 1] },
    { type: "match", words: [0, 1, 2] },
    { type: "sentence_meaning", sentence: 0, options: [0, 1] },
    { type: "speak", word: 1 },
  ];
  const history = roundHistory(steps, {
    1: { right: true },
    2: { right: false, missed: [1] },
    3: { right: false },
    4: { right: true },
  });
  assert.deepEqual(history.words.get(0), [true, true]);
  assert.deepEqual(history.words.get(1), [false]);
  assert.deepEqual(history.words.get(2), [true]);
  assert.deepEqual(history.sentences.get(0), [false]);
  assert.equal(roundStars(0, 0), 3);
  assert.equal(roundStars(9, 10), 3);
  assert.equal(roundStars(7, 10), 2);
  assert.equal(roundStars(3, 10), 1);
});

test("a learner who learns through English reads the English meanings, Arabic where none", async () => {
  const { cleanStopWord, cleanStopSentence, wordsForLearner } = await import("./path-words.ts");
  const hund = cleanStopWord(
    {
      word: "Hund",
      article: "der",
      meaning: "كلب",
      meaning_en: "dog",
      example: "Der Hund schläft.",
      example_ar: "الكلب نايم.",
      example_en: "The dog is asleep.",
    },
    "de",
  );
  const katze = cleanStopWord({ word: "Katze", article: "die", meaning: "قطة" }, "de");
  const sentence = cleanStopSentence({
    text: "Wie geht's?",
    meaning: "كيفك؟",
    meaning_en: "How are you?",
  });
  assert.ok(hund && katze && sentence);
  const arabic = wordsForLearner([hund, katze], [sentence], "ar");
  assert.equal(arabic.words[0].meaning, "كلب");
  const english = wordsForLearner([hund, katze], [sentence], "en");
  assert.equal(english.words[0].meaning, "dog");
  assert.equal(english.words[0].example_ar, "The dog is asleep.");
  assert.equal(english.words[1].meaning, "قطة");
  assert.equal(english.sentences[0].meaning, "How are you?");
  // The stored stop is untouched.
  assert.equal(hund.meaning, "كلب");
});

test("French: articles stay French, and a sign that stands apart stays with its word", () => {
  const word = cleanStopWord(
    { word: "école", article: "l'", meaning: "مدرسة", example: "Où est l'école\u00a0?" },
    "fr",
  );
  assert.equal(word?.article, "l'");
  assert.equal(word?.example, "Où est l'école\u00a0?");
  assert.equal(cleanStopWord({ word: "Hund", article: "le", meaning: "كلب" }, "de")?.article, null);
  assert.equal(
    cleanStopWord({ word: "chien", article: "der", meaning: "كلب" }, "fr")?.article,
    null,
  );
  const sentence = "Comment ça va ?";
  const tiles = sentenceTiles(sentence, seeded()) ?? [];
  assert.equal(tiles.length, 3);
  assert.ok(tiles.includes("va\u00a0?"));
  assert.ok(sameSentence(["Comment", "ça", "va\u00a0?"], sentence));
  // German and English sentences are cut as before.
  assert.deepEqual([...(sentenceTiles("Wie geht es dir?", seeded()) ?? [])].sort(), [
    "Wie",
    "dir?",
    "es",
    "geht",
  ]);
});

test("Armenian: a mark over a vowel does not hide the word, and ու is one letter", () => {
  assert.deepEqual(gapIn("Ինչպե՞ս ես։", "ինչպես"), { before: "", after: " ես։", found: "Ինչպե՞ս" });
  assert.equal(gapIn("Ինչպե՞ս ես։", "ս"), null, "a piece after the mark is not a word");
  assert.equal(gapIn("Սա տունն է։", "տուն"), null);
  assert.equal(gapIn("Դո՞ւ էլ ես գալիս։", "դու")?.found, "Դո՞ւ");
  assert.equal(gapIn("Երևանը մեծ քաղաք է։", "երևանը")?.found, "Երևանը");
  assert.ok(
    sameWord("Ինչո՞ւ", "ինչու") && sameWord("երեւան", "Երևան") && sameWord("Բարև։", "բարև"),
  );
  assert.ok(!sameWord("տուն", "տունը"));
  const tiles = letterTiles("անուն", seeded()) ?? [];
  assert.deepEqual([...tiles].sort(), ["ա", "ն", "ն", "ու"].sort());
  assert.ok(sameWord(["ա", "ն", "ու", "ն"].join(""), "անուն"));
  assert.deepEqual(
    sentenceTiles("Որտե՞ղ ես դու։", seeded())?.sort(),
    ["Որտե՞ղ", "ես", "դու։"].sort(),
  );
});

test("without a voice for the language no question is only heard", () => {
  assert.deepEqual(exercisesHeard(["meaning", "listen", "speak"], false), ["meaning", "speak"]);
  assert.deepEqual(exercisesHeard(["meaning", "listen"], true), ["meaning", "listen"]);
});

test("Japanese: words and phrases are where the course's unseen signs are", () => {
  const kept = (text: string) => text.replaceAll("|", "\u200b");
  const sentence = kept("毎日||学校|へ||行きます。");
  assert.deepEqual(gapIn(sentence, "学校"), {
    before: kept("毎日||"),
    after: kept("|へ||行きます。"),
    found: "学校",
  });
  assert.equal(gapIn(kept("これ|は 学生|です。"), "学"), null, "a piece of a word is not a word");
  // A learner types without the signs; が is not か.
  assert.ok(sameWord("学校へ", kept("学校|へ")) && !sameWord("かく", "がく"));
  // Small kana stay with the sign they belong to.
  assert.deepEqual(
    [...(letterTiles("きょうしつ", seeded()) ?? [])].sort(),
    ["きょ", "う", "し", "つ"].sort(),
  );
  const tiles = sentenceTiles(kept("わたし|は||図書館|で||本|を||読みます。"), seeded()) ?? [];
  assert.deepEqual(
    [...tiles].sort(),
    [kept("わたし|は"), kept("図書館|で"), kept("本|を"), "読みます。"].sort(),
  );
  const whole = kept("わたし|は||図書館|で||本|を||読みます。");
  // Another order that is just as right counts; a verb in the middle does not.
  assert.ok(
    sameSentence([kept("図書館|で"), kept("わたし|は"), kept("本|を"), "読みます。"], whole),
  );
  assert.ok(
    !sameSentence([kept("わたし|は"), "読みます。", kept("図書館|で"), kept("本|を")], whole),
  );
});

test("Korean: a noun is itself with its particle on it, and a word is cut by syllables", () => {
  assert.deepEqual(gapIn("제 친구가 와요.", "친구"), {
    before: "제 ",
    after: "가 와요.",
    found: "친구",
  });
  assert.equal(gapIn("학생증을 주세요.", "학생"), null, "another word that begins alike");
  assert.ok(sameWord("안녕하세요.", "안녕하세요") && !sameWord("가요", "가유"));
  // The same letters as a phone or a Mac may type them, taken apart.
  assert.ok(sameWord("친구".normalize("NFD"), "친구"));
  assert.deepEqual([...(letterTiles("도서관", seeded()) ?? [])].sort(), ["관", "도", "서"]);
  assert.equal(letterTiles("친구", seeded()), null, "two syllables are no puzzle");
  const sentence = "저는 아침에 커피를 마셔요.";
  assert.deepEqual(sentenceTiles(sentence, seeded())?.sort(), sentence.split(" ").sort());
  assert.ok(sameSentence(["저는", "커피를", "아침에", "마셔요."], sentence));
  assert.ok(!sameSentence(["저는", "마셔요.", "아침에", "커피를"], sentence));
});

// ---- a stop in the learner's own language ----

const TRANSLATED: Record<string, string> = {
  كلب: "कुत्ता",
  قطة: "बिल्ली",
  بيت: "घर",
  منزل: "घर",
  شجرة: "पेड़",
  ماء: "पानी",
  "الكلب نايم.": "कुत्ता सो रहा है।",
};
/** The translations there are, as useSiteTranslation gives them. */
const reads = (texts: Record<string, string>) => (ar: string, en: string | undefined) =>
  texts[ar] ?? en ?? ar;

function sixWords(): StopWord[] {
  return cleanStopWords(
    [
      {
        word: "Hund",
        article: "der",
        meaning: "كلب",
        meaning_en: "dog",
        example: "Der Hund schläft.",
        example_ar: "الكلب نايم.",
        example_en: "The dog is asleep.",
      },
      { word: "Katze", article: "die", meaning: "قطة", meaning_en: "cat" },
      { word: "Haus", article: "das", meaning: "بيت", meaning_en: "house" },
      { word: "Heim", article: "das", meaning: "منزل", meaning_en: "home" },
      { word: "Baum", article: "der", meaning: "شجرة", meaning_en: "tree" },
      { word: "Wasser", article: "das", meaning: "ماء", meaning_en: "water" },
    ],
    "de",
  );
}

test("an Arabic or English reader keeps the stop and its steps as they were", () => {
  const list = sixWords();
  for (const code of ["ar", "en"]) {
    const stop = stopForLearner(list, [], code, null);
    assert.equal(stop.own, null);
    assert.deepEqual(stop.words, wordsForLearner(list, [], code as "ar" | "en").words);
    const step: WordStep = { type: "match", words: [0, 2, 3] };
    assert.equal(stepForLearner(step, stop).step, step);
    assert.equal(stepUntranslated(step, stop), false);
  }
  assert.equal(lacksEnglish(list, []), false);
  assert.equal(lacksEnglish([{ ...list[1], meaning_en: "" }], []), true);
});

test("an English reader gets a translation only where the stop has no English", () => {
  const list = sixWords();
  list[1].meaning_en = "";
  const stop = stopForLearner(list, [], "en", reads({ قطة: "cat (translated)", كلب: "never" }));
  assert.deepEqual(
    stop.words.map((word) => word.meaning),
    ["dog", "cat (translated)", "house", "home", "tree", "water"],
  );
});

test("a stop shows its translations, and English until they are there", () => {
  const { كلب: dog, قطة: cat } = TRANSLATED;
  const stop = stopForLearner(sixWords(), [], "hi", reads({ كلب: dog, قطة: cat }));
  assert.deepEqual(
    stop.words.map((word) => word.meaning),
    [dog, cat, "house", "home", "tree", "water"],
  );
  assert.equal(stop.words[0].example_ar, "The dog is asleep.");
  assert.equal(stop.pool.length, 1);
  assert.equal(stop.pool[0].meaning, "The dog is asleep.");
  // The card of the first word still waits for its example, the second word's has everything.
  assert.equal(stepUntranslated({ type: "learn", word: 0 }, stop), true);
  assert.equal(stepUntranslated({ type: "learn", word: 1 }, stop), false);
  assert.equal(stepUntranslated({ type: "match", words: [0, 1, 4] }, stop), true);
});

test("choices are in one language and never read the same", () => {
  const all = stopForLearner(sixWords(), [], "hi", reads(TRANSLATED));
  for (let seed = 1; seed < 30; seed += 1) {
    const step: WordStep = { type: "meaning", word: 2, options: [0, 2, 3, 5] };
    const view = stepForLearner(step, all, seeded(seed));
    assert.ok(view.step.type === "meaning");
    const shown = view.step.options.map((i) => view.words[i].meaning);
    assert.ok(view.step.options.includes(2));
    assert.equal(new Set(shown).size, 4);
    assert.ok(shown.every((text) => /\p{Script=Devanagari}/u.test(text)));
  }
  // The word that means the same is not offered beside the right one either.
  const reverse = stepForLearner({ type: "reverse", word: 2, options: [2, 3, 0, 1] }, all);
  assert.ok(reverse.step.type === "reverse" && !reverse.step.options.includes(3));

  // One text without a translation is left out; a right answer without one takes all to English.
  const some = { ...TRANSLATED };
  delete some["ماء"];
  const most = stopForLearner(sixWords(), [], "hi", reads(some));
  const left = stepForLearner({ type: "meaning", word: 0, options: [0, 1, 4, 5] }, most);
  assert.ok(left.step.type === "meaning" && !left.step.options.includes(5));
  assert.equal(left.words[0].meaning, TRANSLATED["كلب"]);
  const english = stepForLearner({ type: "meaning", word: 5, options: [0, 1, 4, 5] }, most);
  assert.ok(english.step.type === "meaning");
  assert.deepEqual(
    english.step.options.map((i) => english.words[i].meaning),
    ["dog", "cat", "tree", "water"],
  );
});

test("a match leaves out the tile that would read like another", () => {
  const all = stopForLearner(sixWords(), [], "hi", reads(TRANSLATED));
  const view = stepForLearner({ type: "match", words: [0, 2, 3, 4] }, all);
  assert.deepEqual(view.step, { type: "match", words: [0, 2, 4] });
  // Nothing translated: the match is in English, whole.
  const none = stopForLearner(sixWords(), [], "hi", reads({}));
  const same = stepForLearner({ type: "match", words: [0, 2, 3, 4] }, none);
  assert.deepEqual(same.step, { type: "match", words: [0, 2, 3, 4] });
  assert.equal(same.words[2].meaning, "house");
});

test("the choices of a sentence's meaning are in one language too", () => {
  const sentences = cleanStopSentences(
    ["Das Haus ist alt.", "Ich trinke Wasser.", "Der Baum ist groß."].map((text, i) => ({
      text,
      meaning: `جملة ${i}`,
      meaning_en: `sentence ${i}`,
    })),
  );
  const stop = stopForLearner(sixWords(), sentences, "hi", reads({ "جملة 0": "वाक्य" }));
  const view = stepForLearner({ type: "sentence_meaning", sentence: 0, options: [0, 1, 2] }, stop);
  assert.ok(view.step.type === "sentence_meaning");
  assert.deepEqual(
    view.step.options.map((i) => view.pool[i].meaning),
    ["sentence 0", "sentence 1", "sentence 2"],
  );
  // A card shows its own translation as soon as there is one.
  const card = stepForLearner({ type: "learn_sentence", sentence: 0 }, stop);
  assert.equal(card.pool[0].meaning, "वाक्य");
});
