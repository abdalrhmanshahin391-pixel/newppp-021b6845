import assert from "node:assert/strict";
import test from "node:test";
import {
  exampleSentences,
  groupTurns,
  layoutMessage,
  liveCaption,
  parseParagraph,
  plainSigns,
  showCaption,
  splitParagraphs,
  textDirection,
} from "./chat-text.ts";

test("Arabic with a German word reads right to left", () => {
  assert.equal(textDirection('إيه، بدي أسألك شو معنى "صباح الخير" بالألماني؟ Guten Morgen'), "rtl");
  assert.equal(textDirection("Hi, I'm Uzywa. What would you like to practise?"), "ltr");
  assert.equal(textDirection("Good morning, يا صديقي and welcome to the lesson today"), "ltr");
  assert.equal(textDirection("12345 ?!"), "ltr");
  // An Arabic sentence around bolded English phrases is still Arabic.
  assert.equal(
    textDirection("فيك تقول **Good morning, again** أو **Good morning, once more**."),
    "rtl",
  );
  assert.equal(textDirection("Say hello (مرحبا) to Anna and everybody"), "ltr");
  assert.equal(textDirection(""), "ltr");
});

test("bold markers never show and German words are set apart in Arabic text", () => {
  const segments = parseParagraph("إذا حابب تقول صباح الخير بالألماني هو **Guten Morgen**.", "rtl");
  assert.deepEqual(
    segments.filter((s) => s.kind === "foreign").map((s) => s.value),
    ["Guten Morgen"],
  );
  assert.ok(segments.every((s) => !s.value.includes("*")));
});

test("a Latin phrase without bold is also set apart; a comma inside a phrase stays in it", () => {
  const segments = parseParagraph("فيك تقول Good morning, again أو once more.", "rtl");
  assert.deepEqual(
    segments.filter((s) => s.kind === "foreign").map((s) => s.value),
    ["Good morning, again", "once more"],
  );
});

test("bold Arabic stays bold and English messages get no foreign chips", () => {
  const arabic = parseParagraph("هذه **كلمة مهمة** جدًا", "rtl");
  assert.deepEqual(
    arabic.filter((s) => s.kind === "bold").map((s) => s.value),
    ["كلمة مهمة"],
  );
  const english = parseParagraph("Say **Good morning** to Anna", "ltr");
  assert.deepEqual(
    english.filter((s) => s.kind === "foreign"),
    [],
  );
  assert.deepEqual(
    english.filter((s) => s.kind === "bold").map((s) => s.value),
    ["Good morning"],
  );
});

test("unbalanced asterisks are dropped without losing text", () => {
  const joined = (text: string, dir: "rtl" | "ltr") =>
    parseParagraph(text, dir)
      .map((s) => s.value)
      .join("");
  assert.equal(joined("قل **Guten Morgen", "rtl"), "قل Guten Morgen");
  assert.equal(joined("a ** b", "ltr"), "a  b");
  assert.equal(joined("****", "ltr"), "");
});

test("paragraphs split on line breaks and drop empty lines", () => {
  assert.deepEqual(splitParagraphs("one\n\n two \nthree"), ["one", "two", "three"]);
  assert.deepEqual(splitParagraphs("  \n "), []);
});

test("the live transcript hides once it matches the last message", () => {
  assert.equal(showCaption("hello", "hello"), false);
  assert.equal(showCaption(" hello ", "hello"), false);
  assert.equal(showCaption("hello wor", "hello"), true);
  assert.equal(showCaption("", "hello"), false);
  assert.equal(showCaption("hi", undefined), true);
});

test("quotes hugging a foreign word are dropped, lone quotes stay", () => {
  const joined = (text: string) =>
    parseParagraph(text, "rtl")
      .map((s) => s.value)
      .join("");
  assert.equal(joined("وتضيف \u201Cagain\u201D أو"), "وتضيف again أو");
  assert.equal(joined("قال \u201Cصباح\u201D و again"), "قال \u201Cصباح\u201D و again");
});

test("short pieces from the learner become one turn; Uzywa's replies stay apart", () => {
  const turns = groupTurns([
    { id: "1", role: "you" as const, text: "طيب،" },
    { id: "2", role: "you" as const, text: "أمم..." },
    { id: "3", role: "rita" as const, text: "أهلاً" },
    { id: "4", role: "rita" as const, text: "تفضل" },
    { id: "5", role: "you" as const, text: "شكراً" },
  ]);
  assert.deepEqual(
    turns.map((t) => [t.id, t.role, t.text]),
    [
      ["1", "you", "طيب، أمم..."],
      ["3", "rita", "أهلاً"],
      ["4", "rita", "تفضل"],
      ["5", "you", "شكراً"],
    ],
  );
});

test("after a pause the live words grow the learner's open bubble, never a second one", () => {
  const open = { id: "t1", role: "you" as const, text: "Ich gehe heute" };
  // The rest is being said: it shows inside the same bubble.
  assert.deepEqual(liveCaption("in die Schule", open, "t1", open.text), {
    joined: "Ich gehe heute in die Schule",
    line: null,
  });
  // Its final piece has been added to the turn: nothing extra, and no line under it.
  const merged = { ...open, text: "Ich gehe heute in die Schule." };
  assert.deepEqual(liveCaption("in die Schule.", merged, "t1", merged.text), {
    joined: null,
    line: null,
  });
  // A new turn after Uzywa answered keeps its own live line.
  const reply = { id: "r1", role: "rita" as const, text: "Schön!" };
  assert.deepEqual(liveCaption("Und du?", reply, "", merged.text), {
    joined: null,
    line: "Und du?",
  });
  // A closed turn (no open id) is not joined to.
  assert.deepEqual(liveCaption("Und du?", merged, "", merged.text), {
    joined: null,
    line: "Und du?",
  });
  assert.deepEqual(liveCaption("  ", open, "t1", open.text), { joined: null, line: null });
});

test("pieces of one Japanese line join without a space, other lines with one", () => {
  const turn = (id: string, text: string) => ({ id, role: "you" as const, text });
  assert.equal(groupTurns([turn("a", "昨日、"), turn("b", "友達と")])[0].text, "昨日、友達と");
  assert.equal(groupTurns([turn("a", "어제"), turn("b", "친구하고")])[0].text, "어제 친구하고");
  assert.equal(liveCaption("友達と", turn("a", "昨日、"), "a", "").joined, "昨日、友達と");
  assert.equal(liveCaption("友達と", turn("a", "昨日、友達と"), "a", "").joined, null);
});

const pieces = (text: string) =>
  layoutMessage(text).paragraphs.map((paragraph) =>
    paragraph.segments.map((segment) =>
      segment.kind === "foreign"
        ? // «|»: the sentence's own marks that stay beside the phrase.
          (segment.line ? "line:" : "in:") +
          [segment.lead, segment.value, segment.tail].filter(Boolean).join("|")
        : segment.value,
    ),
  );

test("the owner's line (Jan 1 2027) reads right to left, phrases whole, the example on its own line", () => {
  const line =
    "قُل Hello أو Hi، بعدين اسأل\u202fWhat's your name؟، رد\u202fMy name is … أو\u202fI'm …، وإذا بدك تهجّي قول\u202fHow do you spell that؟ وتهجّي الحروف. مثال: Hello, I'm Ahmed. How do you spell that? A\u2011H\u2011M\u2011E\u2011D.";
  assert.equal(textDirection(line), "rtl");
  assert.deepEqual(pieces(line), [
    [
      "قُل ",
      "in:Hello",
      " أو ",
      "in:Hi|،",
      " بعدين اسأل ",
      "in:What's your name|؟،",
      " رد ",
      "in:My name is …",
      " أو ",
      "in:I'm …|،",
      " وإذا بدك تهجّي قول ",
      "in:How do you spell that|؟",
      " وتهجّي الحروف. مثال: ",
      "line:Hello, I'm Ahmed. How do you spell that? A-H-M-E-D.",
    ],
  ]);
});

test("a line that opens in Arabic stays Arabic, however long its foreign example is", () => {
  const long = "Today we talk about food and what you like to eat in the morning";
  assert.equal(textDirection(`احكيلي: ${long}`), "rtl");
  assert.equal(textDirection(`${long}، صح`), "ltr");
  // The bold word is what is taught, not the sentence's own language.
  assert.equal(textDirection("Say **مرحبا** to him"), "ltr");
  assert.equal(textDirection("**Good morning**, يعني صباح الخير"), "rtl");
});

test("a phrase keeps its own marks and numbers; the sentence keeps its own", () => {
  assert.deepEqual(pieces("قول How are you? بعدين I'm fine, and you."), [
    ["قول ", "in:How are you?", " بعدين ", "in:I'm fine, and you|."],
  ]);
  assert.deepEqual(pieces("الموعد 5 PM و Hallo (hi) مرحبا"), [
    ["الموعد ", "in:5 PM", " و ", "in:Hallo (hi)", " مرحبا"],
  ]);
  assert.deepEqual(pieces("كرر Hello 3 مرات"), [["كرر ", "in:Hello", " 3 مرات"]]);
  assert.deepEqual(pieces('كلمة "Hallo", "Hi" للتحية'), [
    ["كلمة ", "in:Hallo|,", " ", "in:Hi", " للتحية"],
  ]);
});

test("every taught language: its own question marks and quotes stay with its phrase", () => {
  assert.deepEqual(pieces("بالإسباني ¿Cómo te llamas? يعني شو اسمك"), [
    ["بالإسباني ", "in:¿Cómo te llamas?", " يعني شو اسمك"],
  ]);
  // French keeps its fixed space before the question mark.
  assert.deepEqual(pieces("قول Ça va\u00a0? يعني كيفك")[0][1], "in:Ça va\u00a0?");
  assert.deepEqual(pieces("كلمة 食べます。 يعني بوكل")[0][1], "in:食べます。");
  assert.deepEqual(pieces("التحية「こんにちは」 مرحبا"), [["التحية ", "in:こんにちは", " مرحبا"]]);
  assert.deepEqual(pieces("قول 안녕하세요? يعني مرحبا")[0][1], "in:안녕하세요?");
  assert.deepEqual(pieces("قول Բարև ձեզ։ يعني مرحبا")[0][1], "in:Բարև ձեզ։");
});

test("whole examples get a line; short phrases and an Arabic question's words do not", () => {
  assert.deepEqual(pieces('الصح: "She goes to school every day." لأن الفاعل مفرد.'), [
    ["الصح: ", "line:She goes to school every day.", " لأن الفاعل مفرد."],
  ]);
  assert.deepEqual(pieces("شو معنى Could you tell me where the next station is؟"), [
    ["شو معنى ", "in:Could you tell me where the next station is", "؟"],
  ]);
  // An example written on the next line looks the same as one right after the colon.
  assert.deepEqual(pieces("مثال:\nHello, I'm Ahmed."), [["مثال:"], ["line:Hello, I'm Ahmed."]]);
  // The learner's own bubble keeps everything in the sentence.
  const own = layoutMessage("طيب I want to go to the market with my friends tomorrow صح؟", true);
  assert.ok(own.paragraphs[0].segments.every((s) => s.kind !== "foreign" || !s.line));
});

test("a mark or bracket touching a short phrase stays beside it", () => {
  assert.deepEqual(pieces("الفعل (go) شاذ"), [["الفعل ", "in:(|go|)", " شاذ"]]);
  assert.deepEqual(pieces("شو معنى Guten Morgen؟!"), [["شو معنى ", "in:Guten Morgen|؟!"]]);
});

test("Arabic words inside a left-to-right sentence are kept together", () => {
  assert.deepEqual(
    layoutMessage("Your friend said مرحبا 3 times, and it means hello.").paragraphs[0].segments,
    [
      { kind: "text", value: "Your friend said " },
      { kind: "aside", value: "مرحبا" },
      { kind: "text", value: " 3 times, and it means hello." },
    ],
  );
});

test("special hyphens, thin spaces and direction marks become plain signs", () => {
  assert.equal(plainSigns("A\u2011H\u2011M"), "A-H-M");
  assert.equal(plainSigns("رد\u202fMy\u200f name"), "رد My name");
  assert.equal(plainSigns("\u00ab\u00a0Oui\u00a0! \u00bb"), "\u00ab\u00a0Oui\u00a0! \u00bb");
});

test("an example is cut into its sentences, not at short forms", () => {
  assert.deepEqual(exampleSentences("Hello, I'm Dr. Ahmed. How are you? A-H-M."), [
    "Hello, I'm Dr. Ahmed. ",
    "How are you? ",
    "A-H-M.",
  ]);
  assert.deepEqual(exampleSentences("私は学生です。毎日勉強します。"), [
    "私は学生です。",
    "毎日勉強します。",
  ]);
});
