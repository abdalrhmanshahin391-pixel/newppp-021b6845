import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  PAGE_TRANSLATION_COST,
  PAGE_TRANSLATION_MAX_CHARS,
  pageBlocksProblem,
  pageTextForTranslation,
  pageTranslationProblem,
  pageTranslationPrompt,
  readPageBlocks,
  alreadyIn,
  translationKey,
} from "./book-page-translation.ts";

test("a whole page costs ten requests", () => {
  assert.equal(PAGE_TRANSLATION_COST, 10);
});

test("the page's text is joined and capped before it is sent", () => {
  assert.equal(
    pageTextForTranslation("Occupy thy-\nself  with\n\n\n\nfew things"),
    "Occupy thyself with\n\nfew things",
  );
  assert.equal(pageTextForTranslation("x".repeat(20000)).length, PAGE_TRANSLATION_MAX_CHARS);
});

test("pages with no words, or already Arabic, are not translated", () => {
  assert.match(pageTranslationProblem("12  ") ?? "", /نص/);
  assert.match(
    pageTranslationProblem("الكلب الكبير كان يصطاد في الليل والقرية نايمة") ?? "",
    /بالعربي/,
  );
  assert.equal(
    pageTranslationProblem("Occupy thyself with few things, says the philosopher."),
    null,
  );
});

test("the answer becomes blocks: JSON first, plain paragraphs otherwise", () => {
  assert.deepEqual(
    readPageBlocks(
      '{"blocks":[{"kind":"heading","text":"الكتاب الرابع"},{"kind":"paragraph","text":" اشغل نفسك بالقليل "},{"kind":"odd","text":"نص"},{"kind":"quote","text":""}]}',
    ),
    [
      { kind: "heading", text: "الكتاب الرابع" },
      { kind: "paragraph", text: "اشغل نفسك بالقليل" },
      { kind: "paragraph", text: "نص" },
    ],
  );
  assert.deepEqual(readPageBlocks("الفقرة الأولى\nتكملتها\n\nالفقرة الثانية"), [
    { kind: "paragraph", text: "الفقرة الأولى تكملتها" },
    { kind: "paragraph", text: "الفقرة الثانية" },
  ]);
  assert.deepEqual(readPageBlocks('{"blocks": [ broken'), []);
});

test("each translated page has its own place on the device", () => {
  assert.equal(translationKey("b1", 24), "uzyra-page-ar:b1:24");
});

const PAGE = `Heidi lief schnell den Berg hinauf, und die Sonne war heiß. Oben stand eine kleine Hütte.
Der Großvater saß auf der Bank vor dem Haus und rauchte seine Pfeife.`;
const HINDI =
  "हाइडी तेज़ी से पहाड़ पर दौड़ी, और धूप बहुत तेज़ थी। ऊपर एक छोटी सी झोपड़ी थी। दादाजी घर के सामने बेंच पर बैठे अपना पाइप पी रहे थे।";
const paragraph = (text: string) => [{ kind: "paragraph" as const, text }];

test("the Arabic prompt is what it was, byte for byte", () => {
  const print = createHash("sha256").update(pageTranslationPrompt()).digest("hex");
  assert.equal(print.slice(0, 16), "969a89e0afeb6192");
  assert.equal(pageTranslationPrompt("ar", "Wort كلمة".repeat(20)), pageTranslationPrompt());
});

test("another language gets the same prompt, about itself", () => {
  const hindi = pageTranslationPrompt("hi", PAGE);
  assert.match(hindi, /into Hindi, as a polished edition/);
  assert.match(hindi, /Everyday spoken Hindi in Devanagari/);
  assert.doesNotMatch(hindi, /Arabic/);
  assert.match(pageTranslationPrompt("es-mx"), /never vosotros/);
  // A vocabulary book's page has its words in Arabic too: the Arabic gives way, the word stays.
  const words = "das Aussehen المظهر\nschlank نحيف ورشيق\ndie Haare الشعر الطويل";
  assert.match(pageTranslationPrompt("hi", words), /its Hindi meaning in place of the Arabic/);
});

test("a page in the learner's own language is not translated", () => {
  assert.match(pageTranslationProblem(PAGE, "de", "de") ?? "", /already in your language/);
  assert.equal(alreadyIn("Hola, buenos días", "es-mx", "es"), true);
  // A book of the reader's own does not say its language; some alphabets do.
  assert.equal(alreadyIn("안녕하세요, 잘 지내세요?", "ko"), true);
  assert.equal(alreadyIn(HINDI, "mr"), false);
  assert.equal(pageTranslationProblem(PAGE, "hi", "de"), null);
  assert.match(pageTranslationProblem("12", "hi") ?? "", /enough text/);
  // Arabic is what a Hindi reader needs translated.
  assert.equal(
    pageTranslationProblem("الكلب الكبير كان يصطاد في الليل والقرية نايمة", "hi", "ar"),
    null,
  );
});

test("only a whole page in the right language is kept", () => {
  assert.equal(pageBlocksProblem(paragraph(HINDI), PAGE, "hi", "stop"), null);
  assert.equal(pageBlocksProblem(paragraph(HINDI), PAGE, "hi", "length"), "cut");
  assert.equal(pageBlocksProblem([], PAGE, "hi"), "missing");
  assert.equal(pageBlocksProblem(paragraph(`${HINDI} جبل`), PAGE, "hi"), "arabic");
  assert.equal(pageBlocksProblem(paragraph("Heidi ran up the hill."), PAGE, "hi"), "script");
  assert.equal(pageBlocksProblem(paragraph("हाइडी दौड़ी।"), PAGE, "hi"), "length");
  assert.equal(pageBlocksProblem(paragraph(PAGE), PAGE, "es-mx"), "copied");
  assert.equal(
    pageBlocksProblem(
      paragraph(
        "Heidi subió corriendo la montaña bajo un sol ardiente. Arriba había una cabañita. El abuelo fumaba su pipa en la banca.",
      ),
      PAGE,
      "es-mx",
    ),
    null,
  );
  assert.equal(
    pageBlocksProblem(
      paragraph("海蒂飞快地跑上山，太阳很热。山上有一间小木屋。爷爷坐在屋前。"),
      PAGE,
      "zh",
    ),
    null,
  );
});

test("the same page is kept apart for each language", () => {
  assert.equal(translationKey("b1", 24, "hi"), "uzyra-page-hi:b1:24");
});
