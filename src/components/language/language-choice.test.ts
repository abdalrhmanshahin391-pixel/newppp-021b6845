import assert from "node:assert/strict";
import test from "node:test";
import { SPOKEN_LANGUAGES } from "../../lib/translate/languages.ts";
import {
  deviceLanguage,
  deviceLanguages,
  foundLanguages,
  nextOption,
  otherLanguages,
  suggestedLanguages,
} from "./language-choice.ts";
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

test("the device's own languages come first; Arabic and English devices see what they always did", () => {
  const device = (...tags: string[]) => deviceLanguages(tags);
  assert.deepEqual(codes(suggestedLanguages(device("hi-IN", "en-IN"), null)), ["hi", "ar", "en"]);
  assert.deepEqual(codes(suggestedLanguages(device("en-US", "ar"), "ar")), ["ar", "en"]);
  assert.deepEqual(codes(suggestedLanguages([], "es-mx")), ["ar", "en", "es-mx"]);
  assert.deepEqual(codes(suggestedLanguages(device("hi"), "hi")), ["hi", "ar", "en"]);
});

test("the rest of the list holds every other language once", () => {
  const suggested = suggestedLanguages(deviceLanguages(["hi"]), "ur");
  const all = [...codes(suggested), ...codes(otherLanguages(suggested))];
  assert.equal(all.length, SPOKEN_LANGUAGES.length);
  assert.equal(new Set(all).size, all.length);
});

test("what was typed: names that start with it come before names that hold it", () => {
  assert.equal(foundLanguages("hi")[0].code, "hi");
  assert.equal(foundLanguages("mexic")[0].code, "es-mx");
  assert.equal(foundLanguages("Español")[0].code, "es");
  assert.equal(foundLanguages("اردو")[0].code, "ur");
  assert.deepEqual(foundLanguages("klingon"), []);
});

test("arrow keys go round the list", () => {
  assert.equal(nextOption(0, "ArrowDown", 3), 1);
  assert.equal(nextOption(2, "ArrowDown", 3), 0);
  assert.equal(nextOption(0, "ArrowUp", 3), 2);
  assert.equal(nextOption(0, "Enter", 3), null);
  assert.equal(nextOption(0, "ArrowDown", 0), null);
});

test("only an account of the last day is asked for its language", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  assert.equal(isNewAccount("2026-12-28T11:58:00Z", now), true);
  assert.equal(isNewAccount("2026-12-26T12:00:00Z", now), false);
  assert.equal(isNewAccount(undefined, now), false);
});
