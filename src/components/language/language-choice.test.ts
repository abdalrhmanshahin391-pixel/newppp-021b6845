import assert from "node:assert/strict";
import test from "node:test";
import { SPOKEN_LANGUAGES } from "../../lib/translate/languages.ts";
import {
  deviceLanguage,
  deviceLanguages,
  foundLanguages,
  lettersApart,
  likelyLanguage,
  nextOption,
  regionLanguages,
  suggestedLanguages,
} from "./language-choice.ts";
import { REGIONS, countryOfClock, placesOf } from "./language-facts.ts";
import { isNewAccount } from "./language-hint-seen.ts";

const codes = (list: { code: string }[]) => list.map((language) => language.code);

test("a device's language is found on the list, with its own form when there is one", () => {
  const same: Record<string, string | null> = {
    "hi-IN": "hi",
    "es-MX": "es-mx",
    "es-AR": "es-419",
    "es-US": "es-419",
    "es-ES": "es",
    es: "es",
    "pt-BR": "pt-br",
    "pt-PT": "pt",
    "fr-CA": "fr-ca",
    "fr-CH": "fr",
    "zh-TW": "zh-hant",
    "zh-Hant-HK": "zh-hant",
    "zh-Hans-HK": "zh",
    "zh-CN": "zh",
    "sr-Latn-RS": "sr-latn",
    "sr-RS": "sr",
    "uz-Cyrl-UZ": "uz-cyrl",
    "fa-AF": "fa-af",
    "fa-IR": "fa",
    "nb-NO": "no",
    "ku-Arab-IQ": "ckb",
    "ar-JO": "ar",
    iw: "he",
    tl_PH: "fil",
    "tlh-Latn": null,
    "": null,
  };
  for (const [tag, code] of Object.entries(same))
    assert.equal(deviceLanguage(tag)?.code ?? null, code, tag);
  assert.deepEqual(codes(deviceLanguages(["es-MX", "es-mx", "en-US", "tlh"])), ["es-mx", "en"]);
});

const device = (...tags: string[]) => deviceLanguages(tags);

test("one language is offered first: the choice, the device's, or the country's for an English phone", () => {
  const likely = (tags: string[], country: string | null, chosen: string | null = null) =>
    likelyLanguage(device(...tags), country, chosen).code;
  assert.equal(likely(["hi-IN", "en-IN"], "IN"), "hi");
  assert.equal(likely(["en-US"], "IN"), "hi");
  assert.equal(likely(["en-US"], "AM"), "hy");
  assert.equal(likely(["en-US", "es-MX"], "US"), "es-mx");
  assert.equal(likely(["en-US"], "US"), "en");
  assert.equal(likely(["ar"], "AM"), "ar");
  assert.equal(likely(["ar", "de"], "DE", "ur"), "ur");
  assert.equal(likely([], null), "ar");
});

test("a few come first, once each: the device's, Arabic and English, then the country's", () => {
  const few = codes(suggestedLanguages(device("en-GB"), "NG", null));
  assert.deepEqual(few.slice(0, 5), ["ha", "en", "ar", "yo", "ig"]);
  for (const list of [few, codes(suggestedLanguages([], null, null))]) {
    assert.equal(list.length, 8);
    assert.equal(new Set(list).size, 8);
  }
  assert.equal(codes(suggestedLanguages(device("ar"), "JO", "hy"))[0], "hy");
  const mexican = codes(suggestedLanguages(device("es-MX"), "MX", null));
  assert.deepEqual(
    mexican.filter((code) => code.startsWith("es")),
    ["es-mx"],
  );
});

test("every language is under a part of the world and every one is known there", () => {
  const all = new Set(REGIONS.flatMap(({ id }) => codes(regionLanguages(id))));
  assert.deepEqual(
    SPOKEN_LANGUAGES.filter(({ code }) => !all.has(code)),
    [],
  );
  for (const { code } of SPOKEN_LANGUAGES) assert.ok(placesOf(code).length, code);
  assert.equal(countryOfClock("Asia/Yerevan"), "AM");
  assert.equal(countryOfClock("Asia/Calcutta"), "IN");
});

test("a language is found by any of its names, in any writing, or by a country", () => {
  const first: Record<string, string> = {
    hi: "hi",
    हिन्दी: "hi",
    हिन: "hi",
    هندي: "hi",
    الهند: "hi",
    India: "hi",
    mexic: "es-mx",
    المكسيك: "es-mx",
    "mexican spanish": "es-mx",
    Español: "es",
    espanol: "es",
    إسباني: "es",
    اردو: "ur",
    turkce: "tr",
    ozbekcha: "uz",
    farsi: "fa",
    tagalog: "fil",
    ckb: "ckb",
    nepal: "ne",
    ارمني: "hy",
    հայերեն: "hy",
    中文: "zh",
    "south korea": "ko",
    brazil: "pt-br",
  };
  for (const [typed, code] of Object.entries(first))
    assert.equal(foundLanguages(typed)[0]?.code, code, typed);
  assert.deepEqual(foundLanguages("klingon"), []);
  assert.deepEqual(foundLanguages("  "), []);
});

test("a small slip still finds it, and never hides what is spelt right", () => {
  const slips: Record<string, string> = {
    hindhi: "hi",
    spansh: "es",
    arminian: "hy",
    vietnmese: "vi",
    ukranian: "uk",
    portugese: "pt",
    تركيي: "tr",
  };
  for (const [typed, code] of Object.entries(slips))
    assert.ok(
      codes(foundLanguages(typed))
        .slice(0, 3)
        .some((found) => found === code || found.startsWith(`${code}-`)),
      `${typed}: ${codes(foundLanguages(typed)).join(" ")}`,
    );
  assert.deepEqual(codes(foundLanguages("hindi")), ["hi"]);
  assert.equal(lettersApart("hidni", "hindi", 2), 1);
  assert.equal(lettersApart("abc", "abcdefg", 2), 3);
});

test("arrow keys go round one column and stay inside a grid", () => {
  assert.equal(nextOption(0, "ArrowDown", 3), 1);
  assert.equal(nextOption(2, "ArrowDown", 3), 0);
  assert.equal(nextOption(0, "ArrowUp", 3), 2);
  assert.equal(nextOption(0, "Enter", 3), null);
  assert.equal(nextOption(0, "ArrowDown", 0), null);
  assert.equal(nextOption(1, "ArrowDown", 8, 3), 4);
  assert.equal(nextOption(6, "ArrowDown", 8, 3), 7);
  assert.equal(nextOption(4, "ArrowUp", 8, 3), 1);
  assert.equal(nextOption(0, "ArrowRight", 8, 3), 1);
  assert.equal(nextOption(0, "ArrowLeft", 8, 3, true), 1);
});

test("only an account of the last day is asked for its language", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  assert.equal(isNewAccount("2026-12-28T11:58:00Z", now), true);
  assert.equal(isNewAccount("2026-12-26T12:00:00Z", now), false);
  assert.equal(isNewAccount(undefined, now), false);
});
