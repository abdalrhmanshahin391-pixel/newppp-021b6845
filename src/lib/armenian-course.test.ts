// The Armenian course (supabase/armenian-course): the shared course checks, and what is only Armenian:
// its alphabet, its punctuation and the spelling of և.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import * as armenian from "../../scripts/build-armenian-course-sql.mjs";
import { armenianText } from "./armenian.ts";
import { checkCourse } from "./path-course-checks.ts";
import { wordKey } from "./path-words.ts";
import { textKey } from "./shadowing/cards.ts";
import { KEY_LETTERS, readClips } from "./voice/voice-files.ts";

checkCourse("Armenian", "hy", armenian);

const { LEVELS, SOURCE, buildLevel, buildSql } = armenian;
const levels = Object.keys(LEVELS)
  .filter((level) => existsSync(join(SOURCE, level)))
  .map((level) => buildLevel(level));
const stops = levels.flatMap((level) => level.layout);

test("the Armenian course is whole: five levels, 80 units, 400 lessons, 160 words stops", () => {
  assert.equal(levels.length, 5);
  assert.equal(levels.flatMap((level) => level.lessons).length, 400);
  assert.equal(stops.filter((stop) => stop.type === "unit").length, 80);
  assert.equal(stops.filter((stop) => stop.type === "words").length, 160);
  assert.equal(stops.flatMap((stop) => stop.words ?? []).length, 1920);
  assert.equal(stops.flatMap((stop) => stop.sentences ?? []).length, 960);
});

test("no Armenian word is taught in two stops, and none carries an article or a mark", () => {
  const seen = new Map<string, string>();
  for (const stop of stops)
    for (const { word, article } of stop.words ?? []) {
      assert.equal(article, null, word);
      assert.doesNotMatch(word, /[՛՜՞։]/, word);
      const key = wordKey(word);
      assert.equal(seen.get(key), undefined, `${word}: ${stop.title}`);
      seen.set(key, stop.title);
    }
});

test("every word, example and sentence of the words stops is recorded, but for eleven", () => {
  const list = new URL("../../public/voice/hy.txt", import.meta.url);
  const clips = readClips(readFileSync(list, "utf8"));
  const silent = stops
    .flatMap((stop) => [
      ...(stop.words ?? []).flatMap((word) => [word.word, word.example]),
      ...(stop.sentences ?? []).map((sentence) => sentence.text),
    ])
    .filter((text) => !clips.has(textKey(text).slice(0, KEY_LETTERS)));
  // Both listeners heard another word in the recording of these: the learner's device says them.
  const byDevice = [
    "աճ",
    "ոճ",
    "գիրք",
    "երեկ",
    "բառացանկ",
    "հայտ",
    "գնաճ",
    "հպում",
    "Գիշերային աշխատանքից հետո հաճախ անքնություն է սկսվում։",
    "Այս դեղը ոչ մի կողմնակի ազդեցություն չունի։",
    "«Ոսկե աշուն» ասելիս «ոսկե» բառը մակդիր է։",
  ];
  const left = [...new Set(silent)].filter((text) => !byDevice.includes(text));
  assert.deepEqual(left, [], "record them with scripts/voice-library/armenian");
});

test("Armenian is written with its own signs and today's spelling", () => {
  const texts = stops.flatMap((stop) => [
    ...(stop.words ?? []).flatMap((word) => [word.word, word.example]),
    ...(stop.sentences ?? []).map((sentence) => sentence.text),
    ...(stop.questions ?? []).flatMap((question) => [
      question.stem,
      ...question.options.map((option) => option.body),
    ]),
  ]);
  for (const text of texts) {
    assert.ok(armenianText(text) || /^[\d\s.,–-]+$/.test(text), text);
    assert.doesNotMatch(text, /[?!;:A-Za-zА-я]/, text);
    assert.doesNotMatch(text, /եւ/, text);
    // The marks stand on a vowel; in ու on its first sign: «դո՞ւ».
    assert.doesNotMatch(text, /(?:^|[^աեէըիոօևԱԵԷԸԻՈՕ])[՛՜՞]/, text);
    assert.doesNotMatch(text, /ու[՛՜՞]/i, text);
  }
  for (const stop of stops) {
    for (const word of stop.words ?? []) assert.match(word.example, /[։…»]$/, word.example);
    for (const { text } of stop.sentences ?? []) assert.match(text, /[։…»]$/, text);
  }
});

test("the five letters lessons teach the whole alphabet, 39 letters, each once", () => {
  const lessons = new Set(["a1-u01-s3", "a1-u02-s2", "a1-u03-s2", "a1-u04-s2", "a1-u05-s2"]);
  const taught = levels[0].guides
    .filter((guide) => lessons.has(guide.code.toLowerCase()))
    .flatMap((guide) => {
      const page = guide.content.en as { sections: { kind: string; rows?: string[][] }[] };
      return page.sections.flatMap((section) => section.rows ?? []).map((row) => row[0].trim());
    })
    // A letter's row is its big and small shape («Ա ա»); և has only one.
    .filter((left) => /^(?:(?:Ու ու|[Ա-Ֆ] [ա-ֆ])|և)$/.test(left))
    .map((left) => left.split(" ").at(-1) as string);
  const alphabet = [..."աբգդեզէըթժիլխծկհձղճմյնշո", "ու", ..."չպջռսվտրցփքևօֆ"];
  assert.equal(alphabet.length, 39);
  assert.deepEqual([...taught].sort(), [...alphabet].sort());
});

test("an Arabic line that opens with an Armenian letter is marked, or Chromium moves the letter", () => {
  const pages = JSON.stringify(
    levels.flatMap((level) => level.guides.map((guide) => guide.content)),
  );
  assert.match(pages, /\u2067\u200f[Ա-և]/);
  assert.doesNotMatch(pages, /\u2067[Ա-և]/);
});

test("A1 adds Armenian to the languages to learn; the other levels need it there", () => {
  const added =
    /insert into public\.learning_languages[\s\S]*'hy'[\s\S]*on conflict \(code\) do nothing/;
  assert.match(buildSql("a1"), added);
  assert.match(
    readFileSync(new URL("../../supabase/armenian-course/language.sql", import.meta.url), "utf8"),
    added,
  );
  for (const level of ["a2", "b1", "b2", "c1"]) assert.doesNotMatch(buildSql(level), added);
});
