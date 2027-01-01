// Run: node --test src/lib/shadowing/shadowing.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  languageOf,
  cleanLine,
  shadowItem,
  shadowItems,
  unsaid,
  speakable,
  textKey,
  type ShadowLang,
} from "./cards.ts";
import { judge } from "./judge.ts";
import {
  dayOf,
  markAfter,
  mixCounts,
  pickSession,
  standing,
  tally,
  type Marks,
} from "./progress.ts";
import { clipWords } from "./clip.ts";
import {
  BY_HAND,
  finish,
  HEARD,
  isFinished,
  isSet,
  keep,
  KEPT,
  madeAt,
  newSet,
  nextOf,
  SAID,
  sessionsOf,
  setName,
  shortKey,
  started,
  tickedIn,
  withNew,
} from "./sets.ts";
import { dateText, lastText } from "./when.ts";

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
    lang: "de" as const,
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

test("a long card gives its first short sentence; one with nothing to say is counted", () => {
  const long =
    "Der Patient klagt über Schmerzen. Außerdem hat er seit gestern Abend hohes Fieber und kann wegen der starken Übelkeit überhaupt nichts mehr essen oder trinken.";
  assert.equal(shadowItem({ front: long, back: "x" })?.text, "Der Patient klagt über Schmerzen.");
  const cards = [
    { front: long, back: "" },
    { front: "عربي بس", back: "كمان" },
    { id: "demo-1", front: "؟", back: "" },
  ];
  assert.equal(unsaid(cards), 2);
});

test("the site's sample cards are practised too, and the learner's own card wins over the same one", () => {
  const sample = { id: "demo-1-abc", front: "Guten Morgen!", back: "صباح الخير!\nGood morning!" };
  const [item] = shadowItems([sample]);
  assert.equal(item.text, "Guten Morgen!");
  assert.equal(item.meaning, "صباح الخير!");
  assert.equal(item.sample, true);
  const both = shadowItems([sample, { id: "x1", front: "Guten Morgen!", back: "صباح النور" }]);
  assert.deepEqual(
    both.map((one) => [one.meaning, one.sample]),
    [["صباح النور", undefined]],
  );
});

test("each card is said in its own language, whatever the deck's name says", () => {
  for (const [line, lang] of [
    ["I understand the philosopher is Socrates.", "en"],
    ["I get that the philosopher is Socrates.", "en"],
    ["die Freiheit", "de"],
    ["Guten Morgen", "de"],
    ["Wie geht's?", "de"],
    ["Mir geht es gut", "de"],
    ["Der Zug hat zehn Minuten.", "de"],
    ["What's the matter?", "en"],
    ["He was in the hospital", "en"],
    ["Schmerzen im Bauch", "de"],
    ["You must not die alone", "en"],
    ["Restaurant", null],
  ] as const)
    assert.equal(languageOf(line), lang, line);
  assert.equal(shadowItem({ front: "Restaurant", back: "مطعم" }, "en")?.lang, "en");
});

const boardOf = (items: { key: string }[]) => new Map(items.map((i) => [shortKey(i.key), i]));

test("a big pick becomes sessions of thirty in the board's order, and no card is left out", () => {
  const items = many(520);
  const sessions = sessionsOf(newSet("s1", "mix", ["Home"], items, 1), boardOf(items));
  assert.equal(sessions.length, 18);
  assert.deepEqual(
    sessions.flatMap((one) => one.items.map((i) => i.key)),
    items.map((i) => i.key),
  );
  assert.equal(sessions.at(-1)?.items.length, 10);
});

test("a finished session stays finished, the next one is offered, and it can be opened again", () => {
  const items = many(70);
  let set = finish(newSet("s1", "mix", [], items, 1), 0, HEARD);
  const all = () => sessionsOf(set, boardOf(items));
  assert.equal(nextOf(all(), {})?.n, 1);
  set = finish(finish(set, 0, SAID), 0, HEARD);
  assert.equal(all()[0].how, HEARD | SAID, "both ways are remembered");
  set = finish(set, 0, HEARD | SAID | BY_HAND, false);
  assert.equal(nextOf(all(), {})?.n, 0);
  // Every card ticked finishes a session too; one that went wrong since takes its tick back.
  const marks: Marks = Object.fromEntries(items.slice(0, 30).map((i) => [i.key, [1, 5, 0]]));
  assert.ok(isFinished(all()[0], marks));
  marks.k3 = [0, 5, 1];
  assert.equal(tickedIn(all()[0].items, marks), 29);
  assert.ok(!isFinished(all()[0], marks));
});

test("cards added later join at the end and open their session; deleted ones move nothing", () => {
  const items = many(40);
  let set = newSet("s1", "mix", [], items, 1);
  set = finish(finish(set, 0, SAID), 1, SAID);
  assert.equal(withNew(set, items).done, "22", "nothing new changes nothing");
  const more = [...many(3, 900), ...items]; // on top of the board
  const grown = withNew(set, more);
  assert.equal(grown.done, "20");
  const sessions = sessionsOf(grown, boardOf(more.filter((i) => i.key !== "k5")));
  assert.equal(sessions[0].items.length, 29);
  assert.equal(sessions[1].items[0].key, "k30");
  assert.equal(sessions[1].items.at(-1)?.key, "k902");
});

test("ten sets are kept; the one not opened for the longest time makes room", () => {
  let sets = Array.from({ length: KEPT }, (_, i) => newSet(`s${i}`, "mix", [`${i}`], many(31), i));
  sets = keep(sets, { ...sets[0], used: 50 }); // opened again
  assert.equal(sets.length, KEPT);
  sets = keep(sets, newSet("new", "mix", ["n"], many(31), 60));
  assert.deepEqual(
    sets.map((one) => one.id),
    ["new", "s0", "s9", "s8", "s7", "s6", "s5", "s4", "s3", "s2"],
  );
  assert.ok(sets.every(isSet));
  assert.ok(!isSet({ ...sets[0], cards: "abc" }) && !isSet(null));
});

test("small picks never push out a big set", () => {
  let sets = Array.from({ length: KEPT }, (_, i) => newSet(`b${i}`, "mix", [`${i}`], many(31), i));
  for (let i = 0; i < KEPT + 3; i += 1)
    sets = keep(sets, newSet(`s${i}`, "mix", [`s${i}`], many(6), 100 + i));
  assert.equal(sets.filter((one) => one.id.startsWith("b")).length, KEPT);
  assert.equal(sets.filter((one) => one.id.startsWith("s")).length, KEPT);
  assert.equal(sets[0].id, `s${KEPT + 2}`, "the last used is in front");
});

test("a set made before the sample cards counted does not get them; a new one does", () => {
  const own = many(40);
  const samples = many(10, 500).map((one) => ({ ...one, sample: true as const }));
  const before = finish(finish(newSet("s1", "mix", [], own, 1), 0, SAID), 1, SAID);
  assert.deepEqual(withNew(before, [...own, ...samples]), before, "nothing is opened again");
  assert.equal(withNew(before, [...own, ...many(1, 900), ...samples]).cards.length, 41 * 7);
  const now = newSet("s2", "mix", [], [...own, ...samples], 1);
  assert.equal(now.cards.length, 50 * 7);
  assert.equal(withNew(now, [...own, ...samples, ...many(1, 900)]).cards.length, 51 * 7);
});

test("a session keeps when it was started first and last, and an unknown time stays unknown", () => {
  const made = Date.UTC(2026, 11, 23, 17);
  const items = many(70);
  let set = newSet(setName(made), "mix", [], items, made);
  assert.equal(madeAt(set), made);
  assert.equal(madeAt({ ...set, id: "old" }), null);
  set = started(started(set, 1, made + 5), 1, made + 900);
  const all = sessionsOf(set, boardOf(items));
  assert.deepEqual(all[1].time, [made + 5, made + 900]);
  assert.equal(all[0].time, undefined, "never started");
  assert.equal(set.used, made + 900);
  // Kept before the times were: finished, and nobody knows when.
  const before = finish({ ...set, times: undefined }, 0, HEARD);
  assert.equal(sessionsOf(before, boardOf(items))[0].time, undefined);
  assert.deepEqual(withNew(set, many(3, 900)).times, set.times, "new cards change no date");
});

test("dates are written plainly, with today and yesterday by name", () => {
  const now = new Date(2026, 11, 23, 20, 10).getTime();
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 5).getTime();
  assert.match(lastText("ar", at(23, 0), now), /^اليوم، 12:05/);
  assert.match(lastText("en", at(22, 23), now), /^Yesterday, 11:05/);
  assert.match(lastText("en", at(21, 23), now), /^21 December, 11:05/);
  assert.match(dateText("en", at(23, 8), now), /^23 December, 8:05/);
  assert.match(dateText("en", new Date(2025, 0, 2, 8).getTime(), now), /^2 January 2025/);
});

// ── The other languages ──
const { loadReadings } = await import("../japanese.ts");
const { shownWords, spokenLength, wordsBegun, betweenWords } = await import("./words.ts");
await loadReadings();
const other = (text: string, heard: string, lang: ShadowLang) => {
  const judged = judge(text, heard, lang);
  return `${judged.verdict}: ${judged.words
    .map((w) => w.state + (w.sound ? `(${w.sound})` : ""))
    .join(" ")}`;
};

test("a lesson card of every language is said inside its example", () => {
  for (const [deck, front, back, said] of [
    ["fr", "l'eau", "💧 الماء\n\nL'eau est froide.\nالماء بارد.", "L'eau est froide."],
    ["es", "el centro", "المركز\n\nVivo en el centro.\nأسكن في المركز.", "Vivo en el centro."],
    ["hy", "տուն", "🏠 بيت\n\nԱյս տունը մեծ է։\nهذا البيت كبير.", "Այս տունը մեծ է։"],
    ["ko", "신호등", "إشارة\n\n신호등이 빨간색이에요.\nالإشارة حمراء.", "신호등이 빨간색이에요."],
    [
      "ja",
      "信号",
      "إشارة\n\n信号\u200bは\u200b\u200b赤\u200bです。\nالإشارة حمراء.",
      "信号\u200bは\u200b\u200b赤\u200bです。",
    ],
  ] as const) {
    const item = shadowItem({ front, back }, deck);
    assert.equal(item?.text, said);
    assert.equal(item?.lang, deck);
    assert.equal(item?.word, front);
  }
});

test("a card of another language says its own side, whichever side it is on", () => {
  assert.equal(shadowItem({ front: "the house", back: "la maison" }, "fr")?.text, "la maison");
  assert.equal(shadowItem({ front: "the station", back: "駅" }, "ja")?.text, "駅");
  assert.equal(shadowItem({ front: "先生（せんせい）", back: "teacher" }, "ja")?.text, "先生");
  assert.equal(shadowItem({ front: "No me gusta.", back: "ما بحبه" }, "es")?.lang, "es");
  assert.equal(shadowItem({ front: "only English", back: "English too" }, "ko"), null);
});

test("Japanese is named the same with and without its unseen signs, and cut into phrases", () => {
  const signed = "わたし\u200bは  がくせい\u200bです。";
  assert.equal(textKey(signed), textKey("わたしはがくせいです。"));
  assert.deepEqual(shownWords(signed), ["わたしは", "がくせいです。"]);
  assert.equal(betweenWords("信号\u200bは\u200b\u200b赤\u200bです。"), "");
  assert.equal(shownWords("先生に電話をかけました。").join(""), "先生に電話をかけました。");
  assert.equal(wordsBegun(signed, 6), 2);
  assert.ok(spokenLength("今日の論点は三つある。") >= 3);
});

test("French: what is written otherwise and said the same is right, and the sound to fix has a name", () => {
  assert.equal(other("Il veut parler.", "il veut parlé", "fr"), "right: ok ok ok");
  assert.equal(other("Ils parlent.", "il parle", "fr"), "right: ok ok");
  assert.equal(other("Il est dix-sept heures.", "il est 17h", "fr"), "right: ok ok ok ok");
  assert.equal(other("C'est au-dessus.", "c'est au-dessous", "fr"), "close: ok near(u)");
  assert.equal(other("Le pain est bon.", "le bain est bon", "fr"), "close: ok near(p) ok ok");
});

test("Spanish: b and v are one sound; rr, ñ and the strong syllable are not let pass", () => {
  assert.equal(other("Vivo en el centro.", "bibo en el sentro", "es"), "right: ok ok ok ok");
  assert.equal(other("Mi perro es grande.", "mi pero es grande", "es"), "close: ok near(rr) ok ok");
  assert.equal(other("Ayer habló mucho.", "ayer hablo mucho", "es"), "close: ok near(stress) ok");
});

test("Korean: spacing and digits do not matter, one letter off is named", () => {
  assert.equal(
    other("저는 창가 자리를 좋아해요.", "저는 창가자리를 좋아해요", "ko"),
    "right: ok ok ok ok",
  );
  assert.equal(other("세 시에 만나요.", "3시에 만나요", "ko"), "right: ok ok ok");
  assert.equal(other("딸이 있어요.", "달이 있어요", "ko"), "close: near(tight) ok");
});

test("Japanese: kanji or kana, it is the sound that counts; what cannot be read is let pass", () => {
  assert.equal(other("わたし\u200bは  がくせい\u200bです。", "私は学生です", "ja"), "right: ok ok");
  assert.equal(other("コーヒーを 飲みます。", "珈琲を飲みます", "ja"), "right: ok ok");
  assert.equal(
    other("おばあさんは 元気です。", "おばさんは元気です", "ja"),
    "close: near(long) ok",
  );
  assert.equal(other("切手を 買います。", "来てを買います", "ja"), "close: near(っ) ok");
  assert.match(other("今日は いい 天気ですね。", "さようなら", "ja"), /^other/);
  const [first] = judge("おばあさんは  げんきです。", "おばさんは元気です", "ja").words;
  assert.equal(first.heard, "おばさんは");
});

test("talk: a sentence that trails off or takes a breath is said, a grammar line's gap is not", () => {
  const said = (front: string, deck: ShadowLang) => shadowItem({ front, back: "م" }, deck)?.text;
  assert.equal(
    said("C'est vrai que... je préfère rester.", "fr"),
    "C'est vrai que, je préfère rester.",
  );
  assert.equal(
    said("えっと、まだ決めていないんですけど…", "ja"),
    "えっと、まだ決めていないんですけど",
  );
  assert.equal(said("음... 아직 잘 모르겠어요.", "ko"), "음, 아직 잘 모르겠어요.");
  for (const [gap, deck] of [
    ["ne … pas", "fr"],
    ["Je ... demain.", "fr"],
    ["ni ... ni", "es"],
    ["…たことがある", "ja"],
  ] as const)
    assert.equal(said(gap, deck), undefined, gap);
  assert.equal(said("Ich weiß nicht...", "de"), undefined);
});
