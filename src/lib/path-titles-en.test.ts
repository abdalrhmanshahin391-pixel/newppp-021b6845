import assert from "node:assert/strict";
import test from "node:test";
import { FRENCH_TITLES_EN } from "./path-titles-french.ts";
import { pathTitleFor, pathTitleIn, titleNeedsTranslation } from "./path-titles-en.ts";
import { collect, filledWith, splitTitle, titleUnits } from "./translate/units.ts";

const [french, english] = Object.entries(FRENCH_TITLES_EN).find(([title]) =>
  /^A1-\S+ · /.test(title),
)!;
/** A German stop an admin added later: it has no English name of its own. */
const german = "B1-U99-W1 · مراحل الحياة";

/** What the server answers for a title, with a word before it to tell it apart. */
const answer = (title: string, language: string) =>
  filledWith(
    new Map(
      titleUnits([title], (one) => pathTitleFor(one, "en", language)).map((unit) => [
        unit.id,
        `अनुवाद ${unit.id.length}`,
      ]),
    ),
  );

test("a title is asked for only when the learner cannot read it", () => {
  assert.equal(titleNeedsTranslation(german, "ar", "de"), false);
  assert.equal(titleNeedsTranslation(german, "en", "de"), true);
  assert.equal(titleNeedsTranslation(german, "hi", "de"), true);
  assert.equal(titleNeedsTranslation("B1-U33-W1 · مراحل الحياة", "en", "de"), false);
  assert.equal(titleNeedsTranslation(french, "en", "fr"), false);
  assert.equal(titleNeedsTranslation(french, "hi", "fr"), true);
  assert.equal(titleNeedsTranslation("Grammar", "hi", "de"), false);
});

test("a title shows its translation after its code, and until then what it showed before", () => {
  const none = filledWith(new Map());
  assert.equal(pathTitleIn(german, "ar", "de", answer(german, "de")), german);
  assert.equal(pathTitleIn(german, "hi", "de", none), german);
  assert.equal(pathTitleIn(french, "hi", "fr", none), english);
  assert.equal(pathTitleIn(french, "en", "fr", answer(french, "fr")), english);
  for (const [title, language] of [
    [german, "de"],
    [french, "fr"],
  ]) {
    const { code, name } = splitTitle(title);
    assert.equal(
      pathTitleIn(title, "hi", language, answer(title, language)),
      `${code}अनुवाद ${name.length}`,
    );
  }
  assert.equal(collect((visit) => pathTitleIn(german, "hi", "de", visit)).length, 1);
});
