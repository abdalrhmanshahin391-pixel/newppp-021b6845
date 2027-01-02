import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { FLAG_COUNTRIES } from "../../lib/language-flags.ts";
import { SPOKEN_LANGUAGES } from "../../lib/translate/languages.ts";
import {
  deviceLanguage,
  deviceLanguages,
  foundLanguages,
  lettersApart,
  likelyLanguage,
  listedLanguages,
  nextOption,
} from "./language-choice.ts";
import { BY_USE, countryOfClock, flagOf, placesOf } from "./language-facts.ts";
import { isNewAccount } from "./language-hint-seen.ts";

const codes = (list: readonly { code: string }[]) => list.map((language) => language.code);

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

test("the whole list, the most common languages first and the least used last", () => {
  const all = codes(SPOKEN_LANGUAGES);
  assert.deepEqual([...BY_USE].sort(), [...all].sort(), "every language has its place, once");
  const list = codes(listedLanguages(device("ar"), "JO"));
  assert.equal(list.length, all.length);
  assert.equal(new Set(list).size, all.length);
  assert.deepEqual(list.slice(0, 3), ["ar", "en", "fr"]);
  // An iPad kept in English in Amman reads the same.
  assert.deepEqual(codes(listedLanguages(device("en-US"), "JO")), list);
  const at = (code: string) => list.indexOf(code);
  for (const [more, less] of [
    ["es-419", "ca"],
    ["tr", "az"],
    ["ku", "ka"],
    ["sv", "fo"],
    ["fr", "fr-ca"],
  ])
    assert.ok(at(more) < at(less), `${more} above ${less}`);
  assert.ok(at("gd") > all.length - 6);
});

test("the device's own languages come before the most common ones", () => {
  const first = (tags: string[], country: string | null) =>
    codes(listedLanguages(device(...tags), country)).slice(0, 3);
  assert.deepEqual(first(["es-MX"], "MX"), ["es-mx", "ar", "en"]);
  assert.deepEqual(first(["en-US"], "AM"), ["hy", "en", "ar"]);
  assert.deepEqual(first(["de-DE", "tr"], "DE"), ["de", "tr", "ar"]);
  assert.deepEqual(first([], null), ["ar", "en", "fr"]);
});

test("every flag is a file we have; a language of many countries shows the learner's own", () => {
  const file = (flag: string) =>
    existsSync(new URL(`../../../public/flags/round/${flag}.webp`, import.meta.url));
  for (const { code } of SPOKEN_LANGUAGES) {
    assert.ok(placesOf(code).length, code);
    const flag = flagOf(code);
    if (flag) assert.ok(file(flag), `${code}: ${flag}`);
  }
  for (const country of [...placesOf("ar"), ...placesOf("en"), ...placesOf("es-419")])
    assert.ok(file(country.toLowerCase()), country);
  for (const country of FLAG_COUNTRIES) assert.ok(file(country), `${country}, a taught language's`);
  assert.equal(flagOf("ar", "JO"), "jo");
  assert.equal(flagOf("ar", "DE"), "sa");
  assert.equal(flagOf("fr", "MA"), "fr");
  assert.equal(flagOf("yi"), null);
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

test("the keys that move in the list stay inside it", () => {
  assert.equal(nextOption(0, "ArrowDown", 3), 1);
  assert.equal(nextOption(2, "ArrowDown", 3), 2);
  assert.equal(nextOption(0, "ArrowUp", 3), 0);
  assert.equal(nextOption(-1, "ArrowDown", 3), 0);
  assert.equal(nextOption(4, "PageDown", 20), 12);
  assert.equal(nextOption(4, "PageUp", 20), 0);
  assert.equal(nextOption(0, "Enter", 3), null);
  assert.equal(nextOption(0, "ArrowDown", 0), null);
});

test("only an account of the last day is asked for its language", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  assert.equal(isNewAccount("2026-12-28T11:58:00Z", now), true);
  assert.equal(isNewAccount("2026-12-26T12:00:00Z", now), false);
  assert.equal(isNewAccount(undefined, now), false);
});
