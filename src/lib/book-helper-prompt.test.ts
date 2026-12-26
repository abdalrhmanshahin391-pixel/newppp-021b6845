import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_GIST_CHARS,
  PAGE_EXPLAIN_COST,
  bookGistSkeleton,
  bookHelperRequest,
  bookHelperSystemPrompt,
  canGist,
  gistSize,
  keepToSelection,
  pageExplainProblem,
  pageExplainRequest,
  pageExplainSkeleton,
  pageOpening,
} from "./book-helper-prompt.ts";
import { SHEET_MARKER } from "./rita-sheet.ts";
import { tidyHelperAnswer } from "./study/study-text-prompt.ts";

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
const gistOf = (quote: string, language = "en") =>
  bookHelperRequest({ action: "gist", language, quote, context: LOOKS, kind: "phrase" });

test("«فهّمني» answers in the size of the selection", () => {
  assert.equal(gistSize("Das Aussehen"), "small");
  assert.equal(gistSize("aussehen (sieht aus)"), "small");
  assert.equal(gistSize("Klingt sympathisch!"), "small");
  assert.equal(gistSize("Er ist ziemlich groß, fast zwei Meter."), "sentence");
  assert.equal(gistSize("Er ist ziemlich groß, fast zwei Meter. ".repeat(5)), "paragraph");

  const small = bookGistSkeleton("Das Aussehen", false);
  assert.match(small, /^يعني:/);
  assert.doesNotMatch(small, /\| الكلمة \| المعنى \|/);
  const sentence = bookGistSkeleton("Er ist ziemlich groß, fast zwei Meter.", false);
  assert.match(sentence, /# الفكرة ببساطة/);
  assert.match(sentence, /\| الكلمة \| المعنى \|/);
  assert.match(sentence, /At most 4 rows/);
  assert.ok(sentence.includes(SHEET_MARKER));
  assert.match(bookGistSkeleton("Er ist groß.", true), /\| Word \| Meaning \|/);
  // The book's own Arabic: its meaning only, no words of the language to list.
  assert.doesNotMatch(bookGistSkeleton("المظهر ليس أهم شيء.", true), /\||= </);

  const tokens = ["Das Aussehen", "Er ist groß heute.", "Er ist groß heute. ".repeat(8)].map(
    (quote) => gistOf(quote).max_completion_tokens,
  );
  assert.deepEqual(tokens, [500, 700, 1100]);
});

test("«فهّمني» sends only the text just around the selection, named as background", () => {
  const { content } = gistOf("Das Aussehen").messages[1];
  assert.match(content, /Selected text \(explain only this\): «Das Aussehen»/);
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

test("the words table keeps only words the reader selected", () => {
  const table = (rows: string) =>
    `It means: x\n${SHEET_MARKER}\n# The idea, simply\n- y\n# Words to know\n| Word | Meaning |\n${rows}`;
  // The learner's own case: two words selected, the whole page's words listed.
  assert.equal(
    keepToSelection(table("| Das Aussehen | appearance |\n| lockig | curly |"), "Das Aussehen"),
    `It means: x\n${SHEET_MARKER}\n# The idea, simply\n- y`,
  );
  const quote = "Am Wochenende gehe ich mit meiner Schwester in den Park.";
  const kept = keepToSelection(
    table(
      "| Wochenende (das) | weekend |\n| gehen | to go |\n| das Wichtigste | a |\n| Bart | b |",
    ),
    quote,
  );
  assert.match(kept, /Words to know\n\| Word \| Meaning \|\n\| Wochenende \(das\)/);
  assert.match(kept, /\| gehen \|/);
  assert.doesNotMatch(kept, /Wichtigste|Bart/);
  // No row left: the table and its title go, the watch-out line stays.
  assert.equal(
    keepToSelection(table("| Bart | beard |\n! z means one thing here"), quote),
    `It means: x\n${SHEET_MARKER}\n# The idea, simply\n- y\n! z means one thing here`,
  );
  // What the model really left (Dec 24 2026): an empty watch-out line, one that says nothing, and an
  // example in bold from end to end.
  for (const empty of ["!", "! sieht + aus"])
    assert.equal(
      keepToSelection(
        `${SHEET_MARKER}\n= **Du siehst heute toll aus!** — you look great\n${empty}`,
        "aus",
      ),
      `${SHEET_MARKER}\n= Du siehst heute toll aus! — you look great`,
    );
  assert.match(keepToSelection("= **Das Aussehen** ist x. — y", "Das Aussehen"), /\*\*Das Auss/);
  // At most the size's rows, and an answer with no sheet is left alone.
  const many = "Rot blau gelb weiß schwarz braun rosa.";
  const all = many
    .slice(0, -1)
    .split(" ")
    .map((word) => `| ${word} | c |`)
    .join("\n");
  assert.equal(keepToSelection(table(all), many).match(/ c \|/g)?.length, 4);
  assert.equal(keepToSelection("Just a line.", "Rot"), "Just a line.");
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

test("Armenian on a book's page: a words table like any other language, its marks inside the word", () => {
  const quote = "Կատուն փակում է աչքերը և լվանում է դեմքը։ — Ո՞ւմ կատուն է։";
  assert.match(bookGistSkeleton(quote, false), /\| الكلمة \|/);
  assert.equal(gistSize("Ո՞ւր է իմ ձուկը։"), "sentence");
  assert.equal(gistSize("մեծ դեղին կատու"), "small");
  const answer = "معناها: القطة بتغسل وجهها\n| الكلمة | المعنى |\n| Ում | لمين |\n| մուկ | فار |";
  const kept = keepToSelection(answer, quote);
  assert.match(kept, /Ում/, "Ո՞ւմ in the book is the table's Ում");
  assert.doesNotMatch(kept, /մուկ/, "a word that was not selected goes");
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
