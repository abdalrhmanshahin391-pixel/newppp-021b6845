// The Korean course (supabase/korean-course): the shared course checks, and what is only Korean:
// its alphabet, its punctuation, the dictionary form of its verbs and the site's Korean letters.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import * as korean from "../../scripts/build-korean-course-sql.mjs";
import { KOREAN_FONTS } from "./korean-fonts.ts";
import { koreanOrders, koreanText } from "./korean.ts";
import { checkCourse } from "./path-course-checks.ts";
import { gapIn, sentenceTiles, wordKey } from "./path-words.ts";

checkCourse("Korean", "ko", korean);

const { LEVELS, SOURCE, buildLevel, buildSql } = korean;
const levels = Object.keys(LEVELS)
  .filter((level) => existsSync(join(SOURCE, level)))
  .map((level) => buildLevel(level));
const stops = levels.flatMap((level) => level.layout);
const DICTIONARY = /\(([\uac00-\ud7a3 ]+다)\)/;

test("the Korean course is whole: five levels, 80 units, 400 lessons, 160 words stops", () => {
  assert.equal(levels.length, 5);
  assert.equal(levels.flatMap((level) => level.lessons).length, 400);
  assert.equal(stops.filter((stop) => stop.type === "unit").length, 80);
  assert.equal(stops.filter((stop) => stop.type === "words").length, 160);
  assert.equal(stops.flatMap((stop) => stop.words ?? []).length, 1920);
  assert.equal(stops.flatMap((stop) => stop.sentences ?? []).length, 960);
});

test("no Korean word is taught in two stops, and each stands in its example", () => {
  const seen = new Map<string, string>();
  for (const stop of stops)
    for (const { word, article, example } of stop.words ?? []) {
      assert.equal(article, null, word);
      assert.doesNotMatch(word, /[.?!]$/, word);
      assert.ok(gapIn(example, word), `${word}: ${example}`);
      const key = wordKey(word);
      assert.equal(seen.get(key), undefined, `${word}: ${stop.title}`);
      seen.set(key, stop.title);
    }
});

test("a verb is listed as it is said, with one dictionary form in both meanings", () => {
  let verbs = 0;
  for (const stop of stops)
    for (const { word, meaning, meaning_en } of stop.words ?? []) {
      const form = DICTIONARY.exec(meaning)?.[1];
      assert.equal(DICTIONARY.exec(meaning_en)?.[1], form, word);
      if (form) verbs += 1;
      assert.ok(!/[\uac00-\ud7a3]다$/.test(word) || /(?:니|바|수)다$/.test(word), word);
    }
  assert.ok(verbs > 300, String(verbs));
});

test("Korean is written with its own letters and today's signs", () => {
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
      assert.ok(koreanText(text) || /^[\dA-Z\s.,:%~…–/-]+$/.test(text), text);
      assert.equal(text, text.normalize("NFC"), text);
      assert.doesNotMatch(text, /[a-zÀ-ÿ\u3041-\u30ff\u4e00-\u9fff。、？！「」«»"';\u200b]/, text);
    }
    for (const { example } of stop.words ?? []) assert.match(example, /[.?!…”)]$/, example);
    for (const { text } of stop.sentences ?? []) assert.match(text, /[.?!…”)]$/, text);
  }
});

test("a sentence put in order accepts each order that is just as right, and never one twice", () => {
  for (const stop of stops)
    for (const { text } of stop.sentences ?? []) {
      const words = text.split(" ");
      const orders = (koreanOrders(words) ?? []).map((order) => order.join(" "));
      assert.equal(new Set(orders).size, orders.length, text);
      for (const order of orders)
        assert.deepEqual(order.split(" ").sort(), [...words].sort(), text);
      const tiles = sentenceTiles(text);
      if (tiles) assert.deepEqual([...tiles].sort(), [...words].sort(), text);
    }
});

test("the letters lessons teach the 21 vowels and the 19 consonants, each once", () => {
  const taught = (codes: string[]) =>
    levels[0].guides
      .filter((guide) => codes.includes(guide.code.toLowerCase()))
      .flatMap((guide) => {
        const page = guide.content.en as { sections: { kind: string; rows?: string[][] }[] };
        return page.sections.flatMap((section) => section.rows ?? []).map((row) => row[0].trim());
      })
      .filter((left) => /^[ㄱ-ㅣ](?: [ㄱ-ㅣ])*$/.test(left))
      .flatMap((left) => left.split(" "));
  const letters = taught(["a1-u01-s3", "a1-u02-s2", "a1-u03-s2", "a1-u04-s2"]);
  const all = "ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣㅐㅒㅔㅖㅘㅙㅚㅝㅞㅟㅢㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㄲㄸㅃㅆㅉ";
  assert.equal(all.length, 40);
  assert.deepEqual([...letters].sort(), [...all].sort());
});

test("the site's Korean letters hold every syllable of the course, A1 in the first file", () => {
  const holds = KOREAN_FONTS.map(({ range }) => {
    const points = new Set<number>();
    for (const run of range.split(",")) {
      const [from, to = from] = run.replace("U+", "").split("-");
      for (let point = parseInt(from, 16); point <= parseInt(to, 16); point += 1) points.add(point);
    }
    return points;
  });
  assert.equal(holds.length, 2);
  for (const level of Object.keys(LEVELS))
    for (const name of readdirSync(join(SOURCE, level)).filter((file) => /^u\d+\.txt$/.test(file)))
      for (const sign of new Set(readFileSync(join(SOURCE, level, name), "utf8")))
        if (koreanText(sign)) {
          const point = sign.codePointAt(0) ?? 0;
          const here =
            level === "a1" ? holds[0].has(point) : holds.some((piece) => piece.has(point));
          assert.ok(here, `${sign} of ${level}/${name}: run scripts/build-korean-fonts.py`);
        }
});

test("A1 adds Korean to the languages to learn; the other levels need it there", () => {
  const added =
    /insert into public\.learning_languages[\s\S]*'ko'[\s\S]*on conflict \(code\) do nothing/;
  assert.match(buildSql("a1"), added);
  assert.match(
    readFileSync(new URL("../../supabase/korean-course/language.sql", import.meta.url), "utf8"),
    added,
  );
  for (const level of ["a2", "b1", "b2", "c1"]) assert.doesNotMatch(buildSql(level), added);
});
