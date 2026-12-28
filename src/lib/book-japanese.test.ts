import assert from "node:assert/strict";
import test from "node:test";
import {
  hasJapanese,
  isJapanese,
  japaneseBreak,
  japaneseWords,
  joinJapaneseLines,
} from "./book-japanese.ts";

const words = (text: string) => japaneseWords(text).map((w) => w.word);

test("a verb stays whole, and the particles stand on their own", () => {
  assert.deepEqual(words("猫が好きです。"), ["猫", "が", "好き", "です"]);
  assert.deepEqual(words("父は言いました。"), ["父", "は", "言いました"]);
  assert.deepEqual(words("店へ行きました。"), ["店", "へ", "行きました"]);
  assert.deepEqual(words("女の子が泣いていました。").slice(-2), ["が", "泣いていました"]);
  assert.deepEqual(words("本で読んだ。"), ["本", "で", "読んだ"]);
  assert.deepEqual(words("ぼくは分からない。").at(-1), "分からない");
});

test("words in kana that the library's books use are not cut", () => {
  assert.deepEqual(words("おにの面と、ねこの面。"), ["おに", "の", "面", "と", "ねこ", "の", "面"]);
  assert.ok(words("店にはちょうちんが一つあります。").includes("ちょうちん"));
  assert.ok(words("かぐや姫は月を見て泣く。").includes("かぐや姫"));
  assert.deepEqual(words("カムパネルラ、行こう。")[0], "カムパネルラ");
});

test("each word says where it stands, and signs are no words", () => {
  const text = "「雨だ」と、リナさんは思いました。";
  for (const { word, index } of japaneseWords(text))
    assert.equal(text.slice(index, index + word.length), word);
  assert.deepEqual(japaneseWords("……。「」"), []);
});

test("a sentence broken over two lines reads on; other languages keep their space", () => {
  assert.equal(joinJapaneseLines("地図\nを開きました。\nホテル"), "地図を開きました。ホテル");
  assert.equal(joinJapaneseLines("il est\nvenu"), "il est\nvenu");
  assert.equal(joinJapaneseLines("猫が 好きです"), "猫が 好きです");
});

test("where a sentence ends", () => {
  const text = "「はい」「雨だ。寒い！」と言った。朝です。";
  const breaks = [...text].map((_, i) => i).filter((i) => japaneseBreak(text, i));
  assert.deepEqual(
    breaks.map((i) => text.slice(i, i + 2)),
    ["「雨", "寒い", "朝で"],
  );
});

test("Japanese is told from Chinese by its kana", () => {
  assert.ok(isJapanese("朝です"));
  assert.ok(!isJapanese("東京"));
  assert.ok(hasJapanese("東京"));
  assert.ok(!hasJapanese("Tokyo ، طوكيو"));
});
