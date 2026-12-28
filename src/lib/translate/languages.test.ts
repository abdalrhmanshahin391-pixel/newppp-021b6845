import assert from "node:assert/strict";
import test from "node:test";
import {
  SPOKEN_LANGUAGES,
  baseCode,
  searchLanguages,
  spokenLanguage,
  translatedLanguage,
  writtenIn,
} from "./languages.ts";

const codes = (typed: string) => searchLanguages(typed).map((language) => language.code);

test("every language is on the list once, with a code the tables accept", () => {
  const all = SPOKEN_LANGUAGES.map((language) => language.code);
  assert.equal(new Set(all).size, all.length);
  for (const { code, en, native } of SPOKEN_LANGUAGES) {
    // The check of translated_texts.lang (20261228120000_translated_texts.sql).
    assert.match(code, /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, code);
    assert.ok(en.trim() && native.trim(), code);
  }
  for (const key of ["en", "native"] as const) {
    const names = SPOKEN_LANGUAGES.map((language) => language[key]);
    assert.equal(new Set(names).size, names.length, `two languages share a name (${key})`);
  }
});

test("a language's own name is written in its script, and nothing else", () => {
  for (const { code, native, script } of SPOKEN_LANGUAGES) {
    assert.ok(writtenIn(script, native), `${code}: ${native}`);
    for (const letter of native.match(/\p{L}/gu) ?? [])
      assert.ok(
        writtenIn(script, letter) || /\p{Script=Common}/u.test(letter),
        `${code}: ${letter} in ${native}`,
      );
  }
});

test("right to left exactly for the scripts written that way", () => {
  for (const { code, script, rtl } of SPOKEN_LANGUAGES)
    assert.equal(rtl === true, script === "arabic" || script === "hebrew", code);
  const rtl = SPOKEN_LANGUAGES.filter((language) => language.rtl).map((l) => l.code);
  assert.deepEqual(rtl.sort(), "ar ckb fa fa-af he ps sd ug ur yi".split(" "));
});

test("the languages with many learners are there, regional forms on their own", () => {
  const wanted =
    "es-mx es-419 pt-br fr-ca zh-hant sr-latn fa-af jv su ceb or as sd om ti rw sn xh mg ug tk be eu gl cy ga is mt lb ht";
  for (const code of wanted.split(" ")) assert.ok(spokenLanguage(code), code);
  assert.equal(baseCode("fa-af"), "fa");
  assert.match(spokenLanguage("sr-latn")?.note ?? "", /Latin/);
  assert.equal(translatedLanguage("ar"), null);
});

test("a language is found by its own name, its English name, its code or a name people use", () => {
  assert.deepEqual(codes("हिन्दी"), ["hi"]);
  assert.ok(codes("hindi").includes("hi"));
  assert.ok(codes("turkce").includes("tr"));
  assert.ok(codes("ozbekcha").includes("uz"));
  assert.ok(codes("mexic").includes("es-mx"));
  assert.ok(codes("farsi").includes("fa"));
  assert.ok(codes("tagalog").includes("fil"));
  assert.ok(codes("ckb").includes("ckb"));
  assert.deepEqual(codes("klingon"), []);
  assert.equal(codes("  ").length, SPOKEN_LANGUAGES.length);
});
