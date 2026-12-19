import assert from "node:assert/strict";
import test from "node:test";

// A stand-in for the browser's storage, so the real save and read-back run as on the page.
const store = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
  },
  addEventListener() {},
  dispatchEvent() {
    return true;
  },
};

// The site shown in Arabic (<html lang="ar">), as these fixtures are: the suggested names follow it.
(globalThis as { document?: unknown }).document = { documentElement: { lang: "ar" } };

const lessonCards = await import("./lesson-cards.ts");
const { readCards } = await import("./use-flashcards.ts");
const { setLanguageScope } = await import("./language-scope.ts");
const {
  clipCards,
  lessonCardFaces,
  quizCards,
  savedFronts,
  sentenceCards,
  talkLessonCards,
  mergeLessonCards,
  saveLessonCards,
  suggestedPlace,
  lastLessonSubject,
  rememberLessonSubject,
  DEFAULT_LESSON_SUBJECT,
  DEFAULT_LESSON_SUBJECT_EN,
} = lessonCards;

const word = (w: string, meaning: string, article: "der" | "die" | "das" | null = null) => ({
  id: w,
  word: w,
  article,
  plural: "",
  meaning,
  example: `${w}!`,
  example_ar: `${meaning}!`,
  emoji: "",
  audio: "",
  audio_slow: "",
  example_audio: "",
  example_audio_slow: "",
});
const words = [
  word("Guten Morgen", "صباح الخير"),
  word("Tschüss", "باي"),
  word("Name", "اسم", "der"),
];
const pool = [
  { text: "Guten Morgen!", meaning: "صباح الخير!", focus: "", audio: "", audio_slow: "", word: 0 },
  { text: "Wie geht's?", meaning: "كيفك؟", focus: "", audio: "", audio_slow: "", sentence: 0 },
];

test("every word of the lesson and its own sentences become cards", () => {
  const faces = lessonCardFaces(words, pool);
  assert.deepEqual(
    faces.map((face) => face.front),
    ["Guten Morgen", "Tschüss", "der Name", "Wie geht's?"],
  );
  assert.match(faces[0]!.back, /^صباح الخير\n\nGuten Morgen!\nصباح الخير!$/);
});

test("the subject chosen last time is suggested again, with the lesson as its sub-subject", () => {
  // On an English site the first suggestion is in English; Arabic otherwise.
  const html = (globalThis as unknown as { document: { documentElement: { lang: string } } })
    .document.documentElement;
  html.lang = "en";
  assert.equal(suggestedPlace(null, "").subject, DEFAULT_LESSON_SUBJECT_EN);
  assert.equal(suggestedPlace(null, "").sub, "Words");
  html.lang = "ar";
  assert.deepEqual(suggestedPlace(null, "التحية والوداع"), {
    subject: DEFAULT_LESSON_SUBJECT,
    sub: "التحية والوداع",
  });
  assert.deepEqual(suggestedPlace("ألماني A1", "التحية والوداع"), {
    subject: "ألماني A1",
    sub: "التحية والوداع",
  });
});

test("cards already there are not added twice, and the limit holds", () => {
  let n = 0;
  const id = () => `c${n++}`;
  const first = mergeLessonCards([], lessonCardFaces(words, pool), id, 3);
  assert.equal(first.added, 3);
  assert.equal(first.full, true);
  const again = mergeLessonCards(first.cards, [{ front: "  guten morgen ", back: "x" }], id);
  assert.equal(again.added, 0);
  assert.equal(again.already, 1);
});

test("a save really lands where the flashcards page reads, in the learner's language", () => {
  setLanguageScope({ active: "de", legacy: null });
  const place = { subject: "ألماني A1", sub: "التحية والوداع" };
  const faces = lessonCardFaces(words, pool);
  const saved = saveLessonCards(place, faces);
  assert.deepEqual(saved, { ok: true, added: 4, already: 0, full: false });
  const cards = readCards(place.subject, place.sub);
  assert.deepEqual(
    cards.map((card) => card.front),
    faces.map((face) => face.front),
  );
  assert.ok(cards.every((card) => card.id && card.back));
  // Saved under the German space's own key, not another language's.
  assert.ok([...store.keys()].some((key) => key.includes("@de_") && key.includes("fc_")));
  // A second save adds nothing and still counts as saved.
  assert.deepEqual(saveLessonCards(place, faces), { ok: true, added: 0, already: 4, full: false });
  assert.equal(readCards(place.subject, place.sub).length, 4);
  rememberLessonSubject(place.subject);
  assert.equal(lastLessonSubject(), "ألماني A1");
});

test("each lesson kind gives its words, sentences and questions, none twice", () => {
  assert.deepEqual(
    lessonCardFaces(words, pool).map((card) => card.kind),
    ["word", "word", "word", "sentence"],
  );

  const questions = [
    { stem: "Was heißt «Hund»?", options: ["قطة", "كلب"] },
    { stem: "Wie geht's?", options: ["كيفك؟", "وينك؟"] },
    { stem: "Was heißt «Hund»?", options: ["قطة", "كلب"] },
  ];
  const quiz = quizCards(questions, [
    { answer: 1, explanation: "Hund = كلب" },
    { answer: 0, explanation: null },
    { answer: 1, explanation: null },
  ]);
  assert.deepEqual(quiz, [
    { kind: "question", front: "Was heißt «Hund»?", back: "كلب\nHund = كلب" },
    { kind: "question", front: "Wie geht's?", back: "كيفك؟" },
  ]);
  // A question with no answer (not answered yet) is left out.
  assert.equal(quizCards(questions, [{ answer: 5, explanation: null }]).length, 0);

  const clips = clipCards([
    { en: "I need a minute.", ar: "بدي دقيقة.", target: "minute", target_ar: "دقيقة" },
    { en: "Just a minute!", ar: "دقيقة بس!", target: "Minute", target_ar: "دقيقة" },
  ]);
  assert.deepEqual(
    clips.map((card) => [card.kind, card.front]),
    [
      ["word", "minute"],
      ["sentence", "I need a minute."],
      ["sentence", "Just a minute!"],
    ],
  );
  assert.equal(clips[0]!.back, "دقيقة\nI need a minute.");

  const talk = talkLessonCards([
    {
      title: "Der Artikel",
      table: [{ left: "der Hund", right: "masculine" }],
      examples: [
        { text: "Der Hund schläft.", note: "الكلب نايم." },
        { text: "Das Kind spielt.", note: "" },
      ],
    },
  ]);
  assert.deepEqual(talk, [
    { kind: "sentence", front: "Der Hund schläft.", back: "الكلب نايم." },
    { kind: "sentence", front: "Das Kind spielt.", back: "Der Artikel" },
    { kind: "word", front: "der Hund", back: "masculine" },
  ]);

  assert.deepEqual(
    sentenceCards([
      { en: "I like honey", ar: "أحب العسل." },
      { en: "", ar: "x" },
    ]),
    [{ kind: "sentence", front: "I like honey", back: "أحب العسل." }],
  );
});

test("a picked save keeps only the two faces, and the place then knows what it holds", async () => {
  setLanguageScope({ active: "de", legacy: null });
  const place = { subject: "ألماني A1", sub: "فيلم" };
  const cards = clipCards([
    { en: "I need a minute.", ar: "بدي دقيقة.", target: "minute", target_ar: "دقيقة" },
  ]);
  assert.equal(savedFronts(place).size, 0);
  const first = saveLessonCards(place, cards.slice(0, 1));
  assert.deepEqual(first, { ok: true, added: 1, already: 0, full: false });
  const stored = readCards(place.subject, place.sub);
  assert.deepEqual(Object.keys(stored[0]!).sort(), ["back", "front", "id"]);
  assert.ok(savedFronts(place).has("minute"));
  // Saving everything afterwards adds only what was not there.
  assert.deepEqual(saveLessonCards(place, cards), { ok: true, added: 1, already: 1, full: false });
  assert.equal(readCards(place.subject, place.sub).length, 2);
  // The keys a save writes are the ones the account sync mirrors, so the cards follow a signed-in
  // learner to their other devices.
  const { synced } = await import("./cloud-sync-core.ts");
  const keys = [...store.keys()].filter(
    (key) => key.includes("@de_fc_") || key.includes("@de_lesson"),
  );
  assert.ok(keys.length >= 2);
  assert.ok(
    keys.every((key) => synced(key)),
    keys.join(", "),
  );
});
