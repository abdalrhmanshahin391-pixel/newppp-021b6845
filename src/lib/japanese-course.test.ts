// The Japanese course (supabase/japanese-course): the shared course checks, and what is only Japanese:
// its kana, the reading of every kanji and the unseen signs between words.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import * as japanese from "../../scripts/build-japanese-course-sql.mjs";
import { JAPANESE_READINGS } from "./japanese-readings.ts";
import {
  japaneseOrders,
  japanesePhrases,
  japaneseText,
  plainJapanese,
  readPieces,
  setReadings,
} from "./japanese.ts";
import { checkCourse } from "./path-course-checks.ts";
import { sentenceTiles, wordKey } from "./path-words.ts";

checkCourse("Japanese", "ja", japanese);

const { LEVELS, SOURCE, READINGS_FILE, buildLevel, buildSql, noted, readingsFile, unread } =
  japanese;
const levels = Object.keys(LEVELS)
  .filter((level) => existsSync(join(SOURCE, level)))
  .map((level) => buildLevel(level));
const stops = levels.flatMap((level) => level.layout);
const unitOf = (title: string) => Number(/-U(\d+)-/.exec(title)?.[1]);
setReadings(JAPANESE_READINGS);

test("the Japanese course is whole: five levels, 80 units, 400 lessons, 160 words stops", () => {
  assert.equal(levels.length, 5);
  assert.equal(levels.flatMap((level) => level.lessons).length, 400);
  assert.equal(stops.filter((stop) => stop.type === "unit").length, 80);
  assert.equal(stops.filter((stop) => stop.type === "words").length, 160);
  assert.equal(stops.flatMap((stop) => stop.words ?? []).length, 1920);
  assert.equal(stops.flatMap((stop) => stop.sentences ?? []).length, 960);
});

test("no Japanese word is taught in two stops, and none carries a sign or a space", () => {
  const seen = new Map<string, string>();
  for (const stop of stops)
    for (const { word, article } of stop.words ?? []) {
      assert.equal(article, null, word);
      assert.doesNotMatch(word, /[\u200b。、？！[\]]/, word);
      const key = wordKey(word);
      assert.equal(seen.get(key), undefined, `${word}: ${stop.title}`);
      seen.set(key, stop.title);
    }
});

test("Japanese is written with its own signs, and only kana in the first eight units", () => {
  for (const stop of stops) {
    const texts = [
      ...(stop.words ?? []).flatMap((word) => [word.word, word.example]),
      ...(stop.sentences ?? []).map((sentence) => sentence.text),
      ...(stop.questions ?? []).flatMap((question) => [
        question.stem,
        ...question.options.map((option) => option.body),
      ]),
    ];
    for (const text of texts) {
      assert.ok(japaneseText(text) || /^[\dA-Z\s.,〜…、。–-]+$/.test(text), text);
      assert.doesNotMatch(text, /[?!;:()а-я０-９Ａ-Ｚａ-ｚ[\]]|[a-z]{2}/, text);
      if (unitOf(stop.title) <= 8) assert.doesNotMatch(text, /[\u4e00-\u9fff]/, text);
    }
    for (const word of stop.words ?? []) assert.match(word.example, /[。？！…」]$/, word.example);
    for (const { text } of stop.sentences ?? []) assert.match(text, /[。？！…」]$/, text);
  }
});

test("a sentence says where its words are: spaces in A1, signs nobody sees after it", () => {
  for (const stop of stops)
    for (const text of [
      ...(stop.words ?? []).map((word) => word.example),
      ...(stop.sentences ?? []).map((sentence) => sentence.text),
    ]) {
      assert.equal(/ /.test(text), unitOf(stop.title) <= 18, text);
      assert.doesNotMatch(text, /\u200b{3}|\u200b$|^\u200b|\u200b[。、？！」]/, text);
      const phrases = japanesePhrases(text);
      assert.ok(phrases.length > 1, text);
      assert.equal(
        plainJapanese(phrases.join("")),
        plainJapanese(text).replaceAll(" ", ""),
        "the phrases are the whole sentence",
      );
    }
});

test("a sentence put in order accepts each order that is just as right, and never its own twice", () => {
  for (const stop of stops)
    for (const { text } of stop.sentences ?? []) {
      const phrases = japanesePhrases(text);
      const orders = (japaneseOrders(phrases) ?? []).map((order) => order.join("|"));
      assert.equal(new Set(orders).size, orders.length, text);
      const tiles = sentenceTiles(text);
      if (tiles) assert.deepEqual([...tiles].sort(), [...phrases].sort(), text);
    }
});

test("the letters lessons teach every kana, each once", () => {
  const lessons = new Set(["a1-u01-s3", ...[2, 3, 4, 5, 6, 7, 8].map((unit) => `a1-u0${unit}-s2`)]);
  const taught = levels[0].guides
    .filter((guide) => lessons.has(guide.code.toLowerCase()))
    .flatMap((guide) => {
      const page = guide.content.en as { sections: { kind: string; rows?: string[][] }[] };
      return page.sections.flatMap((section) => section.rows ?? []).map((row) => row[0].trim());
    })
    // A letter's row is one letter («か»), or a line of them («カ キ ク ケ コ»).
    .filter((left) => /^[ぁ-んァ-ヴ](?: [ぁ-んァ-ヴ])*$/.test(left))
    .flatMap((left) => left.split(" "))
    .filter((sign) => !/[ぁぃぅぇぉゃゅょっァィゥェォャュョッ]/.test(sign));
  const plain =
    "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん";
  const voiced = "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ";
  const katakana = [...plain, ...voiced].map((sign) =>
    String.fromCharCode(sign.charCodeAt(0) + 0x60),
  );
  assert.equal(plain.length + voiced.length, 71);
  assert.deepEqual([...taught].sort(), [...plain, ...voiced, ...katakana].sort());
});

test("every kanji of the course has its reading, and the page's table gives the same one", () => {
  assert.equal(readFileSync(READINGS_FILE, "utf8"), readingsFile());
  assert.deepEqual([...unread], [], "kanji written without a reading");
  assert.ok(noted.size > 5000);
  const KANJI = /[0-9]*[\u3005-\u3007\u4e00-\u9fff\u30f6]+/g;
  for (const [text, runs] of noted) {
    const whole = [...text.matchAll(KANJI)].map((match) => {
      const [from, to] = [match.index, match.index + match[0].length];
      const inside = runs.filter(({ at }) => at >= from && at < to);
      const known = inside.every(({ reading }) => reading);
      return { from, to, reading: known ? inside.map(({ reading }) => reading).join("") : "" };
    });
    let at = 0;
    const found = whole.map(() => "");
    for (const piece of readPieces(text)) {
      const i = whole.findIndex((run) => at >= run.from && at < run.to);
      if (i >= 0) found[i] += piece.reading ?? "";
      at += piece.text.length;
    }
    whole.forEach((run, i) => {
      if (run.reading)
        assert.equal(found[i], run.reading, `${text}: ${text.slice(run.from, run.to)}`);
    });
  }
});

test("A1 adds Japanese to the languages to learn; the other levels need it there", () => {
  const added =
    /insert into public\.learning_languages[\s\S]*'ja'[\s\S]*on conflict \(code\) do nothing/;
  assert.match(buildSql("a1"), added);
  assert.match(
    readFileSync(new URL("../../supabase/japanese-course/language.sql", import.meta.url), "utf8"),
    added,
  );
  for (const level of ["a2", "b1", "b2", "c1"]) assert.doesNotMatch(buildSql(level), added);
});
