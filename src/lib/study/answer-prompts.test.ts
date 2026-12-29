// The language Uzywa's written help answers in. The Arabic and English prompts were measured and
// are cached by the provider: another language is added beside them and never changes a byte.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { ASSISTANT_IDENTITY_PROMPT } from "../brand.ts";
import { askInstructions, askLanguage } from "./lesson-question.ts";
import { cardsSystemPrompt, cleanCards, looseText, mcqSystemPrompt } from "./study-practice.ts";
import {
  answerCode,
  replyHelperRequest,
  replySystemPrompt,
  textRequest,
  textTask,
  tidyHelperAnswer,
} from "./study-text-prompt.ts";
import { WHITEBOARD_DIRECTION, boardDirection, boardLanguage } from "./whiteboard-prompt.ts";
import type { StudyAction } from "./study-actions.ts";

const ACTIONS: StudyAction[] = [
  "explain",
  "simplify",
  "compare_arabic",
  "word_by_word",
  "why_form",
  "common_mistake",
  "summarize_section",
  "gist",
  "each_word",
];
const KINDS = ["word", "phrase", "sentence", "rule", "table_cells", "arabic_only"];
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

const requests = (language: string) =>
  ACTIONS.flatMap((action) =>
    KINDS.flatMap((kind) =>
      ["Woher kommst du?", "Ich heiße Sara."].map((quote) =>
        textRequest({ action, language, quote, context: "C", kind }),
      ),
    ),
  );

test("the Arabic and English prompts are the ones that were measured, byte for byte", () => {
  const written = {
    text: ["automatic", "ar", "en"].map((language) => hash(requests(language))),
    reply: ["ar", "en"].map((language) => hash(replySystemPrompt(language))),
    helper: ["automatic", "en"].map((language) =>
      hash(replyHelperRequest({ action: "gist", language, quote: "Ich bin da.", context: "C" })),
    ),
    ask: ["automatic", "ar", "en"].map((language) => hash(askInstructions(language))),
    cards: (["ar", "en"] as const).map((learner) =>
      hash([cardsSystemPrompt(7, "terms", learner), cardsSystemPrompt(7, "sentences", learner)]),
    ),
    mcq: (["ar", "en"] as const).map((learner) => hash(mcqSystemPrompt(3, learner))),
    board: hash(WHITEBOARD_DIRECTION),
  };
  assert.deepEqual(written, EXPECTED);
  assert.equal(boardDirection("ar", "German"), WHITEBOARD_DIRECTION);
  assert.equal(boardDirection("en", "German"), WHITEBOARD_DIRECTION);
  // Naming the taught language changes nothing for them either.
  assert.equal(replySystemPrompt("ar", "French"), replySystemPrompt("ar"));
  assert.equal(mcqSystemPrompt(3, "en", "French"), mcqSystemPrompt(3, "en"));
});

/** Taken from the prompts on main before other languages were added (28 Dec 2026, with Japanese). */
const EXPECTED = {
  text: ["676efa7cad83ef3b", "676efa7cad83ef3b", "bb4536bb5827c957"],
  reply: ["5b4d74fca769bb49", "d56f205ff3ff141a"],
  helper: ["6ea0e35fa0c70df8", "292c11bbbe1ea917"],
  ask: ["50a60b3b0bbae403", "57af5d5ba9093080", "af0ec9b708ae8c44"],
  cards: ["ea8aebd516599087", "6fdd0b56a8c9ebc0"],
  mcq: ["10d53b82742e2690", "eb1c67ecf3d30b43"],
  board: "dd3d455b7b6bca74",
};

const ARABIC = /[\u0600-\u06ff]/;
const LEARNERS = [
  { code: "hi", name: "Hindi", form: /Devanagari/ },
  { code: "es-mx", name: "Mexican Spanish", form: /ustedes/ },
];

test("a Hindi and a Mexican Spanish learner are answered in their language, never in Arabic", () => {
  for (const { code, name, form } of LEARNERS) {
    const prompts = [
      ...ACTIONS.map((action) =>
        textRequest({
          action,
          language: code,
          taught: "German",
          quote: "Woher kommst du?",
          context: "C",
          kind: "phrase",
        })
          .messages.map((message) => message.content)
          .join("\n"),
      ),
      replySystemPrompt(code, "German"),
      askInstructions(code, "German"),
      cardsSystemPrompt(7, "terms", code, "German"),
      cardsSystemPrompt(7, "sentences", code, "German"),
      mcqSystemPrompt(3, code, "German"),
      boardDirection(code, "German"),
    ];
    for (const prompt of prompts) {
      const own = prompt.replace(ASSISTANT_IDENTITY_PROMPT, "");
      assert.match(own, new RegExp(`natural, everyday ${name}`));
      assert.match(own, form);
      assert.match(own, /German words and sentences stay in German/);
      assert.doesNotMatch(own, ARABIC);
      assert.doesNotMatch(own, /Jordanian|Arabic(?! or English)/);
    }
    assert.match(textTask("compare_arabic", code), new RegExp(`differs from ${name}`));
  }
});

test("a helper's titles and heads stay in English, so its table is read", () => {
  const { messages } = textRequest({
    action: "gist",
    language: "hi",
    taught: "German",
    quote: "Woher kommst du?",
    context: "C",
    kind: "phrase",
  });
  assert.match(messages[0].content, /table heads stay in English/);
  assert.match(messages[1].content, /# Words to know\n\| Word \| Meaning \|/);
  // No English words in front of a Hindi sentence.
  assert.doesNotMatch(messages[1].content, /It means:/);
  assert.equal(
    tidyHelperAnswer("each_word", "तुम कहाँ से हो?\n[[SHEET]]\n| Woher — | कहाँ से |", true),
    "तुम कहाँ से हो?\n[[SHEET]]\n| Word | Meaning |\n| Woher | कहाँ से |",
  );
});

test("automatic is the learner's own language", () => {
  assert.equal(answerCode("automatic", "ar"), "ar");
  assert.equal(answerCode("automatic", "hi"), "hi");
  assert.equal(answerCode("en", "hi"), "en");
  // A written question keeps following its own language for Arabic and English learners.
  assert.equal(askLanguage("automatic", "ar"), "automatic");
  assert.equal(askLanguage("automatic", "en"), "automatic");
  assert.equal(askLanguage("automatic", "es-mx"), "es-mx");
  assert.equal(boardLanguage("automatic", "ar", ""), "ar");
  assert.equal(boardLanguage("automatic", "ar", "why du?"), "en");
  assert.equal(boardLanguage("automatic", "hi", "why du?"), "hi");
  assert.equal(boardLanguage("en", "hi", ""), "en");
});

test("cards and answers in other scripts are told apart by all their letters", () => {
  assert.notEqual(looseText("वह लड़का है"), looseText("वह लड़की है"));
  assert.equal(looseText("أَحْمَد"), looseText("أحمد"));
  const table = "Wie heißt du? – तुम्हारा नाम क्या है?";
  const cards = cleanCards(
    {
      cards: [
        { front: "तुम्हारा नाम क्या है?", back: "Wie heißt du?" },
        { front: "Wie heißt du?", back: "तुम्हारा नाम क्या है?" },
      ],
    },
    table,
    8,
    "sentences",
    "hi",
  );
  assert.deepEqual(
    cards.map((card) => card.front),
    ["Wie heißt du?"],
  );
});
