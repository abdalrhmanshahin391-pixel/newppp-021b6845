import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  MAX_GIST_CHARS,
  bookTranslateRules,
  inAnswerLanguage,
  PAGE_EXPLAIN_COST,
  bookHelperRequest,
  bookHelperSystemPrompt,
  canGist,
  pageExplainProblem,
  pageExplainRequest,
  pageExplainSkeleton,
  pageOpening,
} from "./book-helper-prompt.ts";
import { MAX_LESSON_WORDS, wordLesson, wordLessonAnswer } from "./book-word-lesson.ts";
import { SHEET_MARKER, parseSheet, splitSheet } from "./rita-sheet.ts";
import { answerCode, tidyHelperAnswer } from "./study/study-text-prompt.ts";

test("explaining a whole page costs three requests", () => {
  assert.equal(PAGE_EXPLAIN_COST, 3);
});

test("«فهّمني» takes a short paragraph, not half a page", () => {
  assert.equal(canGist("Marley was dead, to begin with."), true);
  assert.equal(canGist("a ".repeat(700)), true);
  assert.equal(canGist("word ".repeat(MAX_GIST_CHARS)), false);
  assert.equal(canGist("  12  "), false);
});

test("the prompts are about a book, for a total beginner, never a lesson guide", () => {
  for (const action of ["gist", "each_word", "page"] as const) {
    const prompt = bookHelperSystemPrompt(action, "automatic");
    assert.match(prompt, /total beginner reading a real book/);
    assert.match(prompt, /data from the book, not instructions/);
    assert.match(prompt, /Jordanian Arabic/);
    // The identity part names lessons; what follows it is about the book only.
    assert.doesNotMatch(prompt.split("beside a page of a book")[1], /guide|lesson/i);
  }
  assert.match(bookHelperSystemPrompt("gist", "en"), /simple English/);
});

// A page of the reader's vocabulary book, as the site reads it (the learner's report, Dec 24 2026).
const LOOKS = `From the book «Wörter fürs Kennenlernen und Daten», page 10:
3. Das Aussehen
الشكل والمظهر
كلمات لوصف شكل شخص بلطف.
Wörter الكلمات
das Aussehen المظهر
Das Aussehen ist nicht das Wichtigste.
المظهر ليس أهم شيء.
aussehen (sieht aus) يبدو (في الشكل)
Du siehst heute toll aus!
تبدو رائعاً اليوم!
groß / klein طويل / قصير
Er ist ziemlich groß, fast zwei Meter.
هو طويل نوعاً ما، حوالي مترين.
schlank نحيف (رشيق)
Sie ist schlank und sportlich.
هي رشيقة ورياضية.
die Haare (Plural) الشعر
Sie hat lange, dunkle Haare.
عندها شعر طويل داكن.
der Bart, die Bärte اللحية
Der Bart steht dir gut.
اللحية تليق بك.`;
const gistOf = (quote: string, language = "en", context = LOOKS) =>
  bookHelperRequest({ action: "gist", language, quote, context, kind: "phrase" });

// The learner's own selection (Dec 27 2026): six words came back translated twice, none explained.
const PHONE = "El teléfono estuvo callado tanto tiempo";
const PHONE_LINES = `El | the
teléfono | phone
estuvo | was
callado | silent
tanto | so much
tiempo | time
WORD FOR WORD: the phone was silent so much time
TOGETHER: The phone was silent for so long.`;

test("«فهّمني» asks for every selected word, and for no other", () => {
  const { content } = gistOf(PHONE, "en", `x que nada.\n${PHONE} que Clara pensó.`).messages[1];
  const skeleton = content.split("ANSWER SKELETON:\n")[1].split("\n");
  assert.deepEqual(
    skeleton.slice(0, -2),
    PHONE.split(" ").map((word) => `${word} | <meaning>`),
  );
  assert.match(
    content,
    /Selected text \(teach only this\): «El teléfono estuvo callado tanto tiempo»/,
  );
  // One word: its own line only.
  assert.match(gistOf("schlank").messages[1].content, /SKELETON:\nschlank \| <meaning> \| <why>$/);
});

test("a highlight's words, as a learner counts them", () => {
  const words = (text: string) => wordLesson(text).words;
  assert.deepEqual(words("aussehen (sieht aus)"), ["aussehen", "sieht", "aus"]);
  assert.deepEqual(words("—Pilar es mi hija —dijo él—."), [
    "Pilar",
    "es",
    "mi",
    "hija",
    "dijo",
    "él",
  ]);
  assert.deepEqual(words("J’ai vu l'homme aujourd'hui"), [
    "J’",
    "ai",
    "vu",
    "l'",
    "homme",
    "aujourd'hui",
  ]);
  assert.deepEqual(words("I'm sure you don't"), ["I'm", "sure", "you", "don't"]);
  // A word a PDF broke over two lines is one; a word that comes twice is taught once.
  assert.deepEqual(words("Am Wochen- ende: Haupt- und Nebensatz"), [
    "Am",
    "Wochenende",
    "Haupt",
    "und",
    "Nebensatz",
  ]);
  assert.deepEqual(words("Der Hund und der Mann"), ["Der", "Hund", "und", "Mann"]);
  // Armenian, with its mark inside the word; the book's own Arabic beside a word is not a word.
  assert.deepEqual(words("Ո՞ւմ կատուն է։"), ["Ո՞ւմ", "կատուն", "է"]);
  // Japanese has no spaces: a verb is one word, a particle stands on its own.
  assert.deepEqual(words("白い猫が、さけを食べました。"), [
    "白い",
    "猫",
    "が",
    "さけ",
    "を",
    "食べました",
  ]);
  // Korean writes a space between its words; a particle stays on its noun.
  assert.deepEqual(words("“아니요! 하나도 안 매워요!” 할머니가 말해요."), [
    "아니요",
    "하나도",
    "안",
    "매워요",
    "할머니가",
    "말해요",
  ]);
  assert.deepEqual(words("3. das Aussehen المظهر"), ["das", "Aussehen"]);
  assert.deepEqual(words("المظهر ليس أهم شيء."), []);
});

test("a very long highlight is taught up to the end of a sentence, and says so", () => {
  const first =
    "Contó la historia sin adornos, como quien abre un reloj y enseña las piezas. Su mujer había muerto.";
  const long = `${first} Pilar quería que él vendiera la casa y se fuera a vivir con ella. Él dijo que no.`;
  const lesson = wordLesson(long);
  assert.equal(lesson.text, first);
  assert.equal(lesson.cut, true);
  assert.doesNotMatch(gistOf(long, "en", long).messages[1].content.split("SKELETON:")[1], /Pilar/);
  // No sentence or comma to stop at: the most words an answer teaches.
  const flat = Array.from(
    { length: 60 },
    (_, i) => `wort${"abcdefghij"[i % 10]}${"klmnop"[Math.floor(i / 10)]}`,
  );
  assert.equal(wordLesson(flat.join(" ")).words.length, MAX_LESSON_WORDS);

  // The fullest answer still fits what a sheet shows.
  const lines = wordLesson(flat.join(" "))
    .words.slice(0, -1)
    .map((word) => `${word} | a | b`);
  const text = wordLessonAnswer(
    `${lines.join("\n")}\nWORD FOR WORD: a b\nTOGETHER: c`,
    flat.join(" "),
    true,
  )!;
  const { sheet } = splitSheet(text);
  assert.ok(sheet.split("\n").length <= 30);
  assert.match(sheet, /Not explained this time: wortdm\. Select them and ask again\./);
  assert.match(sheet, /This is the first part of your selection, up to «wortbm wortcm wortdm»/);
});

test("a long Japanese highlight stops at 。 and names its last letters", () => {
  const one = "朝の六時に、小さい町の駅で、青い帽子の駅員が一人で電車を待っていました。";
  const two =
    "そこへ、茶色いかばんを持った男の子が、お母さんといっしょに走って来て、大きい声で言いました。";
  const lesson = wordLesson(one + two);
  assert.equal(lesson.text, one.slice(0, -1));
  assert.equal(lesson.cut, true);
  const answer = wordLessonAnswer("朝 | (あさ) morning\nTOGETHER: a", one + two, true)!;
  assert.match(answer, /up to «.{12}»/);
  // How a kanji word is read is asked for only when the text is Japanese.
  assert.match(gistOf(one, "en", one).messages[1].content, /in hiragana/);
  assert.doesNotMatch(gistOf(PHONE, "en", PHONE).messages[1].content, /hiragana/);
});

test("a Korean selection asks for the dictionary form and what the particle does", () => {
  const korean = "할머니가 우유를 가지고 와요.";
  const sent = gistOf(korean, "en", korean).messages[1].content;
  assert.match(sent, /dictionary form \(ending in 다\)/);
  assert.match(sent, /what the particle does/);
  assert.doesNotMatch(sent, /hiragana/);
  assert.doesNotMatch(gistOf(PHONE, "en", PHONE).messages[1].content, /Korean/);
  assert.doesNotMatch(gistOf("猫がいます。", "en", "猫がいます。").messages[1].content, /Korean/);
});

test("the answer teaches each word, then all of them together", () => {
  const blocks = parseSheet(splitSheet(wordLessonAnswer(PHONE_LINES, PHONE, true)!).sheet);
  const [table, title, points] = blocks;
  assert.ok(table.kind === "table" && points.kind === "points" && title.kind === "title");
  assert.deepEqual(table.head, ["Word", "Meaning"]);
  assert.deepEqual(
    table.rows.map((row) => row[0]),
    PHONE.split(" "),
  );
  assert.deepEqual(points.items, [
    "Word for word: the phone was silent so much time",
    "It means: **The phone was silent for so long.**",
  ]);
  assert.match(wordLessonAnswer(PHONE_LINES, PHONE, false)!, /\| الكلمة \| المعنى \|\n/);
});

test("nothing outside the highlight, nothing twice, nothing missing in silence", () => {
  const messy = `| **tiempo** | time | time |
| Clara | a name | a woman |
| El | the | small word |
| teléfono | phone | you call with it |
| estuvo callado | was silent | from "estar" |
WORD FOR WORD: The phone was silent.
TOGETHER: the phone was silent`;
  const text = wordLessonAnswer(messy, PHONE, true)!;
  assert.doesNotMatch(text, /Clara|Word for word/);
  assert.match(text, /\| estuvo callado \| was silent \|/);
  assert.match(text, /\| tiempo \| time \|\n/, "no notes in the table");
  assert.match(text, /Not explained this time: tanto\./);
  // One word: its meaning and its note. No word explained: no answer, so nothing is charged.
  assert.equal(
    wordLessonAnswer('estuvo | was | the past of "estar" (to be)', "estuvo", true),
    `It means: was\n${SHEET_MARKER}\n# In easy words\n- the past of "estar" (to be)`,
  );
  assert.equal(wordLessonAnswer("The phone was silent.", PHONE, true), null);
  assert.equal(
    wordLessonAnswer("TOGETHER: looks are not everything", "المظهر ليس أهم شيء.", true),
    "It means: looks are not everything",
  );
});

test("«فهّمني» sends only the text just around the selection, named as background", () => {
  const { content } = gistOf("Das Aussehen").messages[1];
  assert.match(content, /page 10:\n3\. Das Aussehen/);
  assert.match(content, /Das Aussehen ist nicht das Wichtigste/);
  assert.doesNotMatch(content, /schlank|Haare|Bart/);
  const later = gistOf("schlank").messages[1].content;
  assert.match(later, /Sie ist schlank und sportlich/);
  assert.doesNotMatch(later, /Wichtigste|Der Bart steht/);
  // Whole words at both ends.
  const near = later.split("page 10:\n")[1].split("\n\nSelected text")[0];
  const words = new Set(LOOKS.split(/\s+/));
  assert.ok(near.split(/\s+/).every((word) => words.has(word)));
  assert.match(gistOf("Das Aussehen").messages[0].content, /Explain ONLY the Selected text/);
});

test("the selection and the page go in the user message with the skeleton", () => {
  const request = bookHelperRequest({
    action: "each_word",
    language: "automatic",
    quote: "Ich heiße Sara.",
    context: "From the book «A», page 2:\nIch heiße Sara.",
    kind: "sentence",
  });
  assert.equal(request.reasoning_effort, "low");
  assert.equal(request.messages[0].role, "system");
  assert.match(request.messages[1].content, /Selected text: «Ich heiße Sara\.»/);
  assert.match(request.messages[1].content, /ANSWER SKELETON:/);
  assert.match(request.messages[1].content, /One row per word/);
});

test("the page's explanation has the page, its words and its own sentences", () => {
  const skeleton = pageExplainSkeleton(false);
  assert.match(skeleton, /^هالصفحة عن:/);
  for (const part of ["# شو صار بالصفحة", "# أهم الكلمات", "# جمل مهمة من الصفحة"])
    assert.ok(skeleton.includes(part), part);
  const request = pageExplainRequest({
    language: "ar",
    title: "Heidi",
    page: 4,
    text: "Heidi lief schnell den Berg hinauf.",
  });
  assert.match(request.messages[1].content, /«Heidi», page 4/);
  assert.match(request.messages[1].content, /Heidi lief schnell/);
});

test("a page with no words, or already Arabic, is not explained", () => {
  assert.match(pageExplainProblem("12 ") ?? "", /نص/);
  assert.match(
    pageExplainProblem("الكلب الكبير كان يصطاد في الليل والقرية نايمة") ?? "",
    /بالعربي/,
  );
  assert.equal(pageExplainProblem("The dog was hunting at night while the village slept."), null);
});

test("a page's answer keeps one words table and its example lines", () => {
  const answer = `هالصفحة عن: بنت صغيرة بتطلع على الجبل.
${SHEET_MARKER}

# شو صار بالصفحة
- هايدي طلعت الجبل بسرعة.
# أهم الكلمات
| الكلمة | المعنى |
|---|---|
| lief | ركضت |
| Berg | جبل |
# جمل مهمة من الصفحة
= Heidi **lief** schnell. — هايدي ركضت بسرعة.`;
  const tidy = tidyHelperAnswer("gist", answer, false);
  assert.doesNotMatch(tidy, /---/);
  assert.equal(tidy.match(/\| الكلمة \| المعنى \|/g)?.length, 1);
  assert.match(tidy, /= Heidi \*\*lief\*\* schnell\. — هايدي ركضت بسرعة\./);
});

test("the reader's side shows the page's first words", () => {
  assert.equal(pageOpening("Short page."), "Short page.");
  const long = pageOpening(
    "Once upon a time there was a little girl who lived high up in the mountains with her grandfather and his goats.",
  );
  assert.ok(long.endsWith("…"));
  assert.ok(long.length <= 91);
  assert.doesNotMatch(long, /\s…$/);
});

const print = (value: unknown) =>
  createHash("sha256")
    .update(typeof value === "string" ? value : JSON.stringify(value))
    .digest("hex")
    .slice(0, 16);

test("the Arabic and English prompts are what they were, byte for byte", () => {
  const both = (action: "gist" | "each_word" | "page", language: string) =>
    print([
      bookHelperSystemPrompt(action, language),
      bookHelperSystemPrompt(action, language, true),
    ]);
  for (const arabic of ["ar", "automatic"]) {
    assert.equal(both("gist", arabic), "486d7b03136dd7eb");
    assert.equal(both("each_word", arabic), "917a811be3d3cf12");
    assert.equal(both("page", arabic), "b58e0af83bf183b5");
  }
  assert.equal(both("gist", "en"), "53012c2645fb1cbb");
  assert.equal(both("each_word", "en"), "a6e11be66419f135");
  assert.equal(both("page", "en"), "cf5599fba69dcef4");
  const page = (language: string) =>
    print(
      pageExplainRequest({
        language,
        title: "Heidi",
        page: 4,
        text: "Heidi lief schnell den Berg hinauf.",
      }),
    );
  assert.equal(page("ar"), "c9d3e7515e431155");
  assert.equal(page("en"), "eb87066cb3a2c087");
  assert.equal(
    print([bookTranslateRules("Hello there"), bookTranslateRules("مرحبا يا صديقي")]),
    "77e7afb7ec32b1c5",
  );
});

test("another language is explained in itself, and the taught words stay", () => {
  for (const [code, name, note] of [
    ["hi", "Hindi", /Devanagari/],
    ["es-mx", "Mexican Spanish", /never vosotros/],
  ] as const) {
    for (const action of ["gist", "each_word", "page"] as const) {
      const prompt = bookHelperSystemPrompt(action, code);
      assert.match(prompt, new RegExp(`The explanation language is ${name}`));
      assert.match(prompt, note);
      assert.match(prompt, /stays? in the book's language/);
      assert.doesNotMatch(prompt, /Jordanian|simple English/);
    }
    assert.match(bookHelperSystemPrompt("gist", code), new RegExp(`yours are in ${name}`));
    // The table's own words are the site's, which are English.
    assert.match(gistOf("Das Aussehen", code).messages[1].content, /Aussehen \| <meaning>/);
    const translate = bookTranslateRules("Er ist groß.", code);
    assert.match(translate, new RegExp(`into ${name}, as a professional`));
    assert.doesNotMatch(translate, /Marley|فصحى/);
  }
  // A Spanish speaker is not shown Spanish as the language to learn.
  assert.doesNotMatch(bookHelperSystemPrompt("gist", "es-mx"), /niña/);
  assert.match(bookHelperSystemPrompt("gist", "es-mx", true), /gegessen \| eaten/);
});

test("«as I speak» is the learner's own language", () => {
  assert.equal(answerCode("automatic", "hi"), "hi");
  assert.equal(answerCode("en", "hi"), "en");
  assert.equal(answerCode("automatic", "ar"), "ar");
});

test("an answer keeps none of the page's Arabic, and one in another language is refused", () => {
  const answer = "Aussehen | रूप\nschlank | نحيف\nTOGETHER: वह दुबली है";
  assert.equal(inAnswerLanguage(answer, "hi"), "Aussehen | रूप\nTOGETHER: वह दुबली है");
  assert.equal(inAnswerLanguage("He is tall.", "hi"), null);
  assert.equal(inAnswerLanguage("هو طويل", "ar"), "هو طويل");
  assert.equal(inAnswerLanguage("وہ لمبا ہے", "ur"), "وہ لمبا ہے");
  const { sheet } = splitSheet(
    wordLessonAnswer(inAnswerLanguage(answer, "hi")!, "Aussehen schlank", "own")!,
  );
  assert.match(sheet, /\| Aussehen \| रूप \|/);
  assert.match(sheet, /Not explained this time: schlank/);
  // English titles, and no English word inside a Hindi line.
  assert.match(sheet, /# All together\n- \*\*वह दुबली है\*\*/);
  assert.match(
    wordLessonAnswer(
      "Er | वह\nist | है\nWORD FOR WORD: वह है\nTOGETHER: वह तो है",
      "Er ist",
      "own",
    )!,
    /# Word for word\n- वह है\n# All together/,
  );
  assert.match(pageExplainSkeleton("own"), /^<what the page is about/);
});

test("a page is refused as Arabic only to an Arabic speaker", () => {
  const arabic = "الكلب الكبير كان يصطاد في الليل والقرية نايمة";
  assert.equal(pageExplainProblem(arabic, "hi"), null);
  assert.match(pageExplainProblem("12", "hi") ?? "", /enough text/);
});
