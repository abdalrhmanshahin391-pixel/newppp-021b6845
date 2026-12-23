// Run: node --test src/lib/shadowing/shadowing.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanLine, shadowItem, shadowItems, unsaid, speakable, textKey } from "./cards.ts";
import { judge } from "./judge.ts";
import {
  dayOf,
  markAfter,
  mixCounts,
  pickSession,
  squares,
  standing,
  tally,
  type Marks,
} from "./progress.ts";
import { clipWords, stretch } from "./clip.ts";

const states = (text: string, heard: string, lang: "de" | "en" = "de") => {
  const judged = judge(text, heard, lang);
  return `${judged.verdict}: ${judged.words.map((w) => w.state).join(" ")}`;
};

test("a lesson word is said inside its example, with the example's meaning", () => {
  const item = shadowItem({
    front: "die Brücke",
    back: "🌉 الجسر\nPlural: die Brücken\n\nNach der Brücke ist die Kirche.\nبعد الجسر توجد الكنيسة.",
  });
  assert.equal(item?.text, "Nach der Brücke ist die Kirche.");
  assert.equal(item?.meaning, "بعد الجسر توجد الكنيسة.");
  assert.equal(item?.word, "die Brücke");
});

test("a separable verb still finds its example, by the translation under it", () => {
  const item = shadowItem({
    front: "abfahren",
    back: "يغادر\nDer Zug fährt um acht ab.\nالقطار يغادر الساعة الثامنة.",
  });
  assert.equal(item?.text, "Der Zug fährt um acht ab.");
});

test("a word with only a translation is said alone, and an English gloss is never its example", () => {
  assert.equal(shadowItem({ front: "der Kaffee", back: "القهوة\ncoffee" })?.text, "der Kaffee");
  assert.equal(
    shadowItem({ front: "bitte", back: "من فضلك\nThis word means please" })?.text,
    "bitte",
  );
});

test("sentence cards are said as they are", () => {
  const item = shadowItem({
    front: "Ich möchte einen Tee, bitte.",
    back: "أريد شايًا\nI'd like a tea, please.",
  });
  assert.deepEqual(
    [item?.text, item?.meaning, item?.word],
    ["Ich möchte einen Tee, bitte.", "أريد شايًا", null],
  );
});

test("a card made the other way round is still said in the learning language", () => {
  assert.equal(shadowItem({ front: "الجسر", back: "die Brücke" })?.text, "die Brücke");
});

test("rules, gaps, pictures only and long texts are left out", () => {
  assert.equal(shadowItem({ front: "ich ___ müde", back: "bin" }), null);
  assert.equal(shadowItem({ front: "", back: "x" }), null);
  assert.equal(speakable("der / die / das"), false);
  assert.equal(speakable("ein ".repeat(17).trim()), false);
  assert.equal(cleanLine("🌉 der Arzt (Ärzte) ."), "der Arzt.");
});

test("the same text on two cards is one item, a full stop aside", () => {
  assert.equal(textKey("Bis später."), textKey("  Bis später"));
  assert.notEqual(textKey("schon"), textKey("schön"));
  assert.equal(
    shadowItems([
      { front: "Bis später.", back: "ا" },
      { front: "Bis später", back: "ب" },
    ]).length,
    1,
  );
});

test("a right reading is right, however the recogniser writes it", () => {
  assert.equal(states("Die Straße ist schön.", "die strasse ist schön"), "right: ok ok ok ok");
  assert.equal(states("Es ist drei Uhr.", "es ist 3 uhr"), "right: ok ok ok ok");
  assert.equal(judge("Wie geht's dir?", "wie geht es dir", "de").verdict, "right");
  assert.equal(judge("I'm here.", "I am hear", "en").verdict, "right");
  assert.equal(judge("I can't come.", "I cannot come", "en").verdict, "right");
  assert.equal(judge("Kinderarzt", "Kinder Arzt", "de").verdict, "right");
});

test("one sound off is close, and names the sound", () => {
  const judged = judge("Die Straße ist schön.", "die straße ist schon", "de");
  assert.equal(judged.verdict, "close");
  assert.deepEqual([judged.words[3].sound, judged.words[3].heard], ["ö", "schon"]);
  const sound = (text: string, heard: string, lang: "de" | "en" = "de") =>
    judge(text, heard, lang).words.find((w) => w.state === "near")?.sound;
  assert.equal(sound("Das ist die Hütte dort.", "das ist die hüte dort"), "length");
  assert.equal(sound("Der Brot ist frisch.", "das brot ist frisch"), "article");
  assert.equal(sound("Park the car here.", "bark the car here", "en"), "p");
  assert.equal(sound("I think so.", "I sink so", "en"), "th");
});

test("a word left out or swapped is missing, and the others still count", () => {
  assert.equal(states("Die Straße ist schön.", "die ist schön"), "missing: ok miss ok ok");
  assert.equal(
    states("Ich möchte bitte zahlen.", "ich möchte bitte tanzen"),
    "missing: ok ok ok miss",
  );
});

test("saying it twice, or with a filler, is still right", () => {
  assert.equal(judge("Bis später!", "äh bis später", "de").verdict, "right");
  assert.equal(
    judge("Die Straße ist schön.", "die straße die straße ist schön", "de").verdict,
    "right",
  );
});

test("nothing heard, or something with nothing in common on a short text, does not count", () => {
  assert.equal(judge("Die Straße ist schön.", "", "de").verdict, "silent");
  assert.equal(judge("die Prüfung", "vielen dank", "de").verdict, "silent");
  assert.equal(judge("Die Straße ist schön.", "vielen dank fürs zuschauen", "de").verdict, "other");
});

test("a card climbs 1, 3, 7, 16, 35 days and falls back when it goes wrong", () => {
  let mark = markAfter(undefined, "right", 100);
  assert.deepEqual(mark, [1, 101, 0]);
  const seen = [1];
  for (let i = 0; i < 5; i += 1) {
    mark = markAfter(mark!, "right", 0);
    seen.push(mark![1]);
  }
  assert.deepEqual(seen, [1, 3, 7, 16, 35, 35]);
  assert.deepEqual(markAfter([3, 0, 0], "wrong", 9), [2, 9, 1]);
  assert.deepEqual(markAfter([3, 0, 1], "later", 9), [3, 10, 1]);
  assert.deepEqual(markAfter([3, 0, 1], "mine", 9), [3, 10, 0]);
  assert.equal(markAfter(undefined, "unheard", 9), null);
  assert.deepEqual(markAfter([3, 0, 1], "unheard", 9), [3, 0, 1]);
});

const many = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({
    key: `k${from + i}`,
    text: `t${from + i}`,
    meaning: "",
    word: null,
  }));

test("the smart mix takes hard, due and new cards, and never more than asked", () => {
  const items = many(520);
  const marks: Marks = {};
  for (let i = 0; i < 40; i += 1) marks[`k${i}`] = [1, 0, 1];
  for (let i = 40; i < 100; i += 1) marks[`k${i}`] = [2, 5, 0];
  for (let i = 100; i < 200; i += 1) marks[`k${i}`] = [4, 50, 0];
  const have = tally(items, marks, 10);
  assert.deepEqual(
    [have.hard, have.due, have.resting, have.new, have.mastered],
    [40, 60, 100, 320, 100],
  );
  for (const size of [15, 20, 30]) {
    const picked = pickSession(items, marks, "mix", size, 10);
    assert.equal(picked.length, size);
    assert.equal(new Set(picked.map((p) => p.key)).size, size);
    const kinds = picked.map((p) => standing(marks[p.key], 10));
    assert.equal(kinds.filter((k) => k === "hard").length, Math.round(size * 0.3));
    assert.equal(kinds.filter((k) => k === "due").length, Math.round(size * 0.35));
    assert.equal(kinds[0], "due");
  }
});

test("a mix with little to review is filled from what there is", () => {
  assert.equal(pickSession(many(12), {}, "mix", 20, 1).length, 12);
  const marks: Marks = Object.fromEntries(many(25).map((i) => [i.key, [5, 90, 0]]));
  assert.equal(pickSession(many(25), marks, "mix", 20, 1).length, 20);
  assert.deepEqual(mixCounts(tally(many(25), marks, 1), 20), {
    hard: 0,
    due: 0,
    new: 0,
    resting: 20,
  });
  assert.equal(pickSession(many(25), marks, "hard", 20, 1).length, 0);
});

test("the map has one square for ten cards and shows the hard ones", () => {
  const marks: Marks = {};
  for (let i = 0; i < 10; i += 1) marks[`k${i}`] = [4, 50, 0];
  marks.k12 = [1, 5, 1];
  const map = squares(many(25), marks);
  assert.deepEqual(map, [
    { shade: 3, hard: false },
    { shade: 1, hard: true },
    { shade: 0, hard: false },
  ]);
});

test("a day is the learner's own day", () => {
  const late = new Date(2026, 11, 23, 23, 50);
  const early = new Date(2026, 11, 24, 0, 10);
  assert.equal(dayOf(early) - dayOf(late), 1);
});

test("a clip's word times are read from its tag, and a clip without them has none", () => {
  const tag = "TXXX\0\0\0\x20\0\0\x03words\u00000.06-0.31 0.31-0.90\0rest";
  const bytes = Uint8Array.from(tag, (c) => c.charCodeAt(0));
  assert.deepEqual(clipWords(bytes.buffer), [
    [0.06, 0.31],
    [0.31, 0.9],
  ]);
  assert.equal(clipWords(new Uint8Array(400).buffer), null);
});

test("slow speech is longer and keeps its pitch", () => {
  const rate = 24000;
  const tone = Float32Array.from({ length: rate }, (_, i) =>
    Math.sin((2 * Math.PI * 200 * i) / rate),
  );
  const slow = stretch(tone, rate, 0.75);
  assert.ok(Math.abs(slow.length / tone.length - 1 / 0.75) < 0.05);
  const from = Math.floor(slow.length * 0.3);
  let crossings = 0;
  for (let i = from + 1; i < from + rate / 2; i += 1)
    if (slow[i - 1] < 0 && slow[i] >= 0) crossings += 1;
  assert.ok(Math.abs(crossings - 100) <= 2, `${crossings} waves in half a second`);
});

test("a long card gives its first short sentence; one with nothing to say is counted", () => {
  const long =
    "Der Patient klagt über Schmerzen. Außerdem hat er seit gestern Abend hohes Fieber und kann wegen der starken Übelkeit überhaupt nichts mehr essen oder trinken.";
  assert.equal(shadowItem({ front: long, back: "x" })?.text, "Der Patient klagt über Schmerzen.");
  const cards = [
    { front: long, back: "" },
    { front: "عربي بس", back: "كمان" },
    { id: "demo-1", front: "؟", back: "" },
  ];
  assert.equal(unsaid(cards), 1);
});
