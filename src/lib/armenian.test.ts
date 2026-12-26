import assert from "node:assert/strict";
import test from "node:test";
import { parseParagraph, textDirection } from "../components/rita/chat-text.ts";
import { armenianSound, armenianText, foldArmenian, soundLine } from "./armenian.ts";
import { bookSelectionKind, canMakeCards } from "./books-reader.ts";
import { matchesQuery } from "./books.ts";
import { normalizeSearch, sameWord as typedWord } from "./film-clips.ts";
import { renderGuideHtml } from "./guides/guide-html.ts";
import { sameText } from "./pairs/game.ts";
import { looseText, mostlyArabic } from "./study/study-practice.ts";
import { textDirection as bookTextDirection } from "./user-books.ts";

test("Armenian letters are written the way a reader of Latin letters says them", () => {
  assert.equal(armenianSound("Բարև ձեզ։"), "Barev dzez.");
  assert.equal(armenianSound("շնորհակալություն"), "shnorhakalut’yun");
  assert.equal(armenianSound("Հայաստան, Երևան"), "Hayastan, Yerevan");
  assert.equal(
    armenianSound("ջուր, ճաշ, չորս, ծով, ձուկ, ցուրտ"),
    "jur, chash, ch’ors, tsov, dzuk, ts’urt",
  );
  assert.equal(
    armenianSound("թեյ, փոքր, քույր, ռուս, ղեկավար, խաղ"),
    "t’ey, p’ok’r, k’uyr, rrus, ghekavar, khagh",
  );
});

test("ե and ո open a word as ye and vo, but «to be» is said e and «ով» o", () => {
  assert.equal(armenianSound("երեկ ոչ մի որդի"), "yerek voch’ mi vordi");
  assert.equal(armenianSound("Մենք լավ ենք, դուք լավ եք"), "Menk’ lav enk’, duk’ lav ek’");
  assert.equal(armenianSound("Ո՞վ է"), "Ov? e");
  assert.equal(armenianSound("և Եվա"), "yev Yeva");
});

test("«ես» is yes for «I» and es for «you are»", () => {
  assert.equal(armenianSound("Ես ուսանող եմ։"), "Yes usanogh em.");
  assert.equal(armenianSound("Ինչպե՞ս ես։"), "Inch’pes? es.");
  assert.equal(armenianSound("Հիմա ես տանն եմ։"), "Hima yes tann em.");
  assert.equal(armenianSound("Դու ուսանող ես։"), "Du usanogh es.");
});

test("the marks become the signs a learner knows, once", () => {
  assert.equal(armenianSound("Իսկ դո՞ւ։"), "Isk du?");
  assert.equal(armenianSound("Արի՛ այստեղ։"), "Ari aystegh.");
  assert.equal(armenianSound("Ի՜նչ լավ է։"), "Inch’! lav e.");
});

test("a line is shown only where there is a word to say", () => {
  assert.ok(armenianText("Ա ա"));
  assert.ok(!armenianText("Uzywa يوزيوا"));
  for (const text of ["", "hello", "شكرًا", "Ա ա", "Ու ու", "ո", "؟"])
    assert.equal(soundLine(text), "");
  assert.equal(soundLine("Մոմ"), "Mom");
  assert.equal(soundLine("Իմ անունը …… է։"), "Im anunə …… e.");
});

test("a typed Armenian answer or search counts however և, the marks and the full stop are written", () => {
  assert.ok(typedWord("Երեւան", "Երևան") && typedWord("երեվան", "Երևան"));
  assert.ok(typedWord("ինչու", "Ինչո՞ւ") && typedWord("Բարև ձեզ:", "Բարև ձեզ։"));
  assert.ok(!typedWord("տուն", "տան"));
  assert.ok(sameText("Ինչպե՞ս ես։", "ինչպես ես"));
  assert.ok(matchesQuery({ title: "Ո՞վ է հեքիաթի հերոսը", author: "Uzywa" }, "ով հեքիաթ"));
  assert.ok(matchesQuery({ title: "Երևանյան պատմություններ", author: "Uzywa" }, "երեւան"));
  assert.ok(looseText("Դու ի՞նչ ես անում։").includes("ինչ ես"));
  assert.equal(normalizeSearch("Արևը"), normalizeSearch("արեւը"));
  assert.equal(foldArmenian("Ça va ? Straße، كيف"), "Ça va ? Straße، كيف");
});

test("Armenian inside an Arabic explanation is one phrase that reads left to right", () => {
  const line = "نسأل صديقًا: Ինչպե՞ս ես։ والجواب: Լավ եմ.";
  assert.equal(textDirection(line), "rtl");
  assert.deepEqual(
    parseParagraph(line, "rtl").flatMap((part) => (part.kind === "foreign" ? [part.value] : [])),
    ["Ինչպե՞ս ես։", "Լավ եմ"],
  );
  assert.equal(bookTextDirection("Մի անգամ մի գյուղում"), "ltr");
  assert.equal(bookSelectionKind("գյուղում"), "word");
  assert.equal(bookSelectionKind("Մի անգամ։"), "sentence");
  assert.ok(canMakeCards("Մի անգամ մի գյուղում"));
  assert.equal(mostlyArabic("տուն بيت"), false);
});

test("an Armenian study page says its words, and keeps small letters small", () => {
  const cell = (left: string, right: string) => [left, right];
  const html = renderGuideHtml(
    {
      version: 1,
      title: "Բարև",
      intro: "نتعلّم التحية.",
      sections: [
        {
          kind: "table",
          heading: "Բարև",
          columns: [
            { label: "Հայերեն", tone: "blue" },
            { label: "العربية", tone: "green" },
          ],
          row_headers: false,
          rows: [cell("Բարև ձեզ։", "مرحبًا"), cell("Ա ա", "a")],
        },
        {
          kind: "usage",
          heading: "أمثلة",
          items: [{ label: "", example: "Ես Անին եմ։ — أنا آني" }],
        },
      ],
      callout: "",
      arabic_note: "",
    },
    { screen: true, anchors: true },
  );
  assert.match(html, /<td[^>]* data-sound="Barev dzez\.">Բարև ձեզ։<\/td>/);
  assert.match(html, /data-sound="Yes Anin em\."/);
  assert.equal(html.match(/data-sound="/g)?.length, 2);
  assert.match(html, /\.head h1,\.pill\{text-transform:none\}/);
  assert.match(html, /noto-sans-armenian/);
});
