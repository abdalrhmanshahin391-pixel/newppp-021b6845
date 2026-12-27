import assert from "node:assert/strict";
import test from "node:test";
import { parseParagraph, textDirection } from "../components/rita/chat-text.ts";
import { bookSelectionKind, canMakeCards } from "./books-reader.ts";
import { matchesQuery } from "./books.ts";
import { normalizeSearch, sameWord as typedWord } from "./film-clips.ts";
import { renderGuideHtml } from "./guides/guide-html.ts";
import {
  asksReading,
  countWords,
  foldJapanese,
  holdsJapanese,
  japaneseOrders,
  japanesePhrases,
  japaneseSound,
  japaneseSoundLine,
  japaneseText,
  japaneseWords,
  plainJapanese,
  readPieces,
  sameJapaneseSentence,
  setReadings,
} from "./japanese.ts";
import { sameText } from "./pairs/game.ts";

/** A sentence as the course keeps it: | is a word's border, a space a phrase's. */
const kept = (text: string) => text.replaceAll("|", "\u200b");

setReadings({
  学校: "がっこう",
  本: "ほん",
  日: ["ひ", ["", "本", "に"], ["^", "$", "にち"]],
  日本語: "にほんご",
  行: "い",
  時: "じ",
  "3時": "さんじ",
  "9課": "きゅうか",
  課: "か",
  思: "おも",
  先生: "せんせい",
});

test("a kanji gets the reading of its place: the longest known word, then what stands around it", () => {
  assert.deepEqual(readPieces(kept("学校|へ 行きます。")), [
    { text: "学校", reading: "がっこう" },
    { text: kept("|へ ") },
    { text: "行", reading: "い" },
    { text: "きます。" },
  ]);
  assert.deepEqual(readPieces("日本語"), [{ text: "日本語", reading: "にほんご" }]);
  assert.deepEqual(readPieces(kept("いい 日|です。"))[1], { text: "日", reading: "ひ" });
  assert.deepEqual(readPieces("日"), [{ text: "日", reading: "にち" }]);
  assert.deepEqual(readPieces("日本"), [
    { text: "日", reading: "に" },
    { text: "本", reading: "ほん" },
  ]);
  assert.deepEqual(readPieces("3時"), [{ text: "3時", reading: "さんじ" }]);
  assert.deepEqual(readPieces("49課"), [{ text: "49" }, { text: "課", reading: "か" }]);
  // A question about a reading does not show it; an ordinary sentence with quotes does.
  assert.ok(asksReading(kept("「日本語」|の 読み方|は ……|です。")));
  assert.ok(
    asksReading("「教育」は……と読む。") && !asksReading("母は「学校へ行きなさい」と言う。"),
  );
  // An unknown kanji stays bare instead of getting a guess.
  assert.deepEqual(readPieces("鯨"), [{ text: "鯨" }]);
});

test("Latin letters say what is heard: long vowels, small っ, and the particles は, へ and を", () => {
  const sounds: [string, string][] = [
    ["これ|は 本|です。", "Kore wa hon desu."],
    ["学校|へ 行きます。", "Gakkō e ikimasu."],
    ["コーヒー|を ください。", "Kōhī o kudasai."],
    ["こんにちは、 先生。", "Konnichiwa, sensei."],
    ["これ|は 本|では|ありません。", "Kore wa hon dewa arimasen."],
    ["はは|は 3時|に きます。", "Haha wa sanji ni kimasu."],
    ["しんゆう", "Shin’yū"],
    ["まっちゃ", "Matcha"],
    ["きって", "Kitte"],
    ["そう 思う。", "Sō omou."],
    ["ファミリー", "Famirī"],
    ["チェック", "Chekku"],
  ];
  for (const [text, sound] of sounds) assert.equal(japaneseSound(kept(text)), sound);
});

test("a line is shown only where there is a word to say", () => {
  assert.ok(japaneseText("あ") && japaneseText("本") && japaneseText("ー"));
  assert.ok(!japaneseText("Uzywa يوزيوا 。"));
  for (const text of ["", "hello", "شكرًا", "あ", "ア イ ウ エ オ", "…… か", "。"])
    assert.equal(japaneseSoundLine(text), "");
  assert.equal(japaneseSoundLine("いけ"), "Ike");
  assert.equal(japaneseSoundLine("本"), "Hon");
});

test("the signs between words are seen by the page and by nobody else", () => {
  const sentence = kept("毎日||学校|へ||行きます。");
  assert.equal(plainJapanese(sentence), "毎日学校へ行きます。");
  assert.deepEqual(japanesePhrases(sentence), ["毎日", kept("学校|へ"), "行きます。"]);
  assert.deepEqual(
    japaneseWords(sentence).map(({ word }) => word),
    ["毎日", "学校", "へ", "行きます"],
  );
  assert.equal(countWords("one two, three – 4"), 3);
  assert.ok(countWords("毎日学校へ行きます。") >= 3, "without signs the dictionary cuts it");
  assert.ok(holdsJapanese(sentence, "学校へ 行き"));
});

test("a typed answer or search counts with or without spaces and signs, but が is not か", () => {
  assert.equal(foldJapanese(kept("わたし|は リナ|です。")), "わたしはリナです。");
  assert.equal(foldJapanese("Ça va ? كيف حالك"), "Ça va ? كيف حالك");
  assert.ok(sameText(kept("学校|へ 行きます。"), "学校へ行きます"));
  assert.ok(typedWord("がっこう。", "がっこう"));
  assert.ok(!typedWord("かっこう", "がっこう") && !typedWord("はは", "ぱぱ"));
  assert.ok(normalizeSearch("ガラス").includes("ガ".normalize("NFC")));
  // No spaces to search by: any part of the title finds it.
  assert.ok(matchesQuery({ title: "むかしの東京の話", author: "Uzywa" }, "東京"));
});

test("the phrases before the verb may change places; anything less simple has one order", () => {
  const sentence = kept("私|は||図書館|で||本|を||読みます。");
  const orders = japaneseOrders(japanesePhrases(sentence));
  assert.equal(orders?.length, 6);
  assert.ok(orders?.every((order) => order.at(-1) === "読みます。"));
  assert.ok(
    sameJapaneseSentence(kept("図書館|で||私|は||本|を||読みます。").split(kept("||")), sentence),
  );
  assert.ok(
    !sameJapaneseSentence(kept("本|を||読みます。||私|は||図書館|で").split(kept("||")), sentence),
  );
  // の holds to the word after it, and a clause of its own never moves.
  assert.equal(japaneseOrders(["私", kept("友達|の"), kept("本|を"), "読みます。"])?.length, 1);
  assert.equal(
    japaneseOrders([kept("友達|の"), kept("本|を"), kept("家|で"), "読みます。"])?.length,
    2,
  );
  assert.equal(japaneseOrders(["雨です", kept("が、|家|を"), "出ます。"])?.length, 1);
});

test("Japanese inside an Arabic explanation is one phrase that reads left to right", () => {
  const line = "نسأل عن الاسم: おなまえは なんですか。 والجواب: わたしは リナです.";
  assert.equal(textDirection(line), "rtl");
  assert.deepEqual(
    parseParagraph(line, "rtl").flatMap((part) => (part.kind === "foreign" ? [part.value] : [])),
    ["おなまえは なんですか。", "わたしは リナです"],
  );
  assert.equal(bookSelectionKind("学校"), "word");
  assert.equal(bookSelectionKind("図書館へ行きます。"), "sentence");
  assert.ok(canMakeCards("むかしむかし、ある所におじいさんがいました。"));
});

const page = {
  version: 1,
  title: kept("学校|へ 行きます"),
  intro: "نتعلّم كلمة 学校 اليوم.",
  sections: [
    {
      kind: "table" as const,
      heading: "学校",
      columns: [
        { label: "日本語", tone: "blue" as const },
        { label: "العربية", tone: "green" as const },
      ],
      row_headers: false,
      rows: [
        ["学校", "مدرسة"],
        ["本", "كتاب"],
      ],
    },
  ],
  slides: [],
  callout: "",
  arabic_note: "",
  source: { from_page: 1, to_page: 1 },
};

test("a study page writes each reading where the page's own text never holds it", () => {
  const html = renderGuideHtml(page as never, { latin: true });
  assert.match(html, /<ruby>学校<rt data-rt="がっこう"><\/rt><\/ruby>/);
  assert.match(html, /lang="ja"/);
  assert.ok(html.includes("Noto Sans JP"));
  // What a reader selects, copies or hears is the sentence alone.
  const text = html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "");
  assert.ok(!text.includes("がっこう") && !text.includes("Gakkō"), text);
  assert.match(html, /data-sound="Gakkō"/, "the Latin line of the first units");
  assert.doesNotMatch(renderGuideHtml(page as never), /Gakkō/);
});
