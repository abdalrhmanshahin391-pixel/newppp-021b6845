// The lessons in every learner's language: what is asked for, what comes back, what is kept.
import assert from "node:assert/strict";
import test from "node:test";
import type { GuideContent } from "../guides/guide-content.ts";
import type { StopWord } from "../path-words.ts";
import { baseCode, spokenLanguage, SPOKEN_LANGUAGES } from "./languages.ts";
import {
  checkTranslations,
  readTranslations,
  translationProblem,
  translationRequest,
} from "./prompt.ts";
import { GROUP, textKey, translateUnits, type TranslateDeps } from "./translate.server.ts";
import {
  clipsDoc,
  exerciseUnits,
  filledWith,
  guideDoc,
  mapClips,
  mapGuide,
  mapWords,
  questionsDoc,
  quizUnits,
  titleUnits,
  wordsDoc,
  type Unit,
} from "./units.ts";

const hindi = spokenLanguage("hi")!;
const mexican = spokenLanguage("es-mx")!;

const guide = {
  title: "عند الجار",
  intro: "نطلب خدمة بأدب: Könnten Sie …?",
  sections: [
    {
      kind: "table",
      heading: "عبارات",
      columns: [
        { label: "Deutsch", lang: "de" },
        { label: "العربية", lang: "ar" },
      ],
      rows: [["Könnten Sie mir helfen?", "هل يمكنك مساعدتي؟"]],
    },
    {
      kind: "rules",
      heading: "القاعدة",
      items: [{ rule: "الفعل أولًا", examples: ["Kommst du? — هل تأتي؟"] }],
    },
  ],
  slides: [
    { title: "الأولى", count: 1 },
    { title: "الثانية", count: 1 },
  ],
  callout: "انتبه!",
  arabic_note: "ملاحظة للعرب",
} as unknown as GuideContent;

const stopWord = (word: string, meaning: string, meaning_en = "") =>
  ({
    word,
    article: null,
    meaning,
    meaning_en,
    example: `${word}!`,
    example_ar: `${meaning}!`,
    example_en: "",
  }) as unknown as StopWord;

test("a page opens with its first slide; the taught language is never sent to be translated", () => {
  const { first, rest } = guideDoc(guide, null);
  assert.deepEqual(
    first.map((unit) => unit.ar),
    ["عند الجار", "نطلب خدمة بأدب: Könnten Sie …?", "الأولى", "عبارات", "هل يمكنك مساعدتي؟"],
  );
  assert.equal(first[4].about, "Könnten Sie mir helfen?");
  assert.deepEqual(
    rest.map((unit) => unit.ar),
    ["الثانية", "القاعدة", "الفعل أولًا", "هل تأتي؟", "انتبه!"],
  );
  assert.equal(rest[3].about, "Kommst du?");
});

test("what was translated goes back in its own place, the rest stays readable", () => {
  const units = [...guideDoc(guide, null).first, ...guideDoc(guide, null).rest];
  const done = new Map(units.map((unit, i) => [unit.id, `<${i}>`]));
  const page = mapGuide(guide, null, filledWith(done), "हिन्दी");
  assert.equal(page.title, "<0>");
  assert.equal(page.arabic_note, "");
  const [table, rules] = page.sections;
  assert.ok(table.kind === "table");
  assert.ok(rules.kind === "rules");
  assert.deepEqual(table.rows, [["Könnten Sie mir helfen?", "<4>"]]);
  assert.deepEqual(
    table.columns.map((column) => column.label),
    ["Deutsch", "हिन्दी"],
  );
  assert.deepEqual(rules.items[0].examples, ["Kommst du? — <8>"]);
  assert.equal(mapGuide(guide, null, filledWith(new Map())).title, "عند الجار");
});

test("a words stop asks for five words first, then the others and the sentences", () => {
  const words = Array.from({ length: 8 }, (_, i) => stopWord(`Wort${i}`, `كلمة ${i}`));
  const { first, rest } = wordsDoc(words, []);
  assert.equal(first.length, 10);
  assert.equal(rest.length, 6);
  const back = mapWords(words, [], filledWith(new Map([[first[0].id, "शब्द"]])));
  assert.equal(back.words[0].meaning, "शब्द");
  assert.equal(back.words[1].meaning, "كلمة 1");
});

test("a film stop: the Arabic lines change, the film's own lines stay", () => {
  const clip = {
    en: "Hold on!",
    ar: "استنى!",
    target: "hold on",
    target_ar: "انتظر",
    context_ar: "",
  };
  const { first } = clipsDoc([clip]);
  assert.deepEqual(
    first.map(({ ar, about }) => [ar, about]),
    [
      ["استنى!", "Hold on!"],
      ["انتظر", "hold on"],
    ],
  );
  const [shown] = mapClips([clip], filledWith(new Map([[first[0].id, "रुको!"]])));
  assert.deepEqual([shown.en, shown.ar, shown.target_ar], ["Hold on!", "रुको!", "hold on"]);
});

test("quizzes and exercises: five questions first, German options never sent", () => {
  const questions = Array.from({ length: 7 }, (_, i) => ({
    stem: `Ich ___ ${i}`,
    options: [{ body: "bin" }, { body: `أكون ${i}` }],
    explanation: `بعد ich نقول bin ${i}\nAfter ich we say bin ${i}`,
  }));
  const { first, rest } = questionsDoc(quizUnits(questions));
  assert.equal(first.length, 10);
  assert.equal(rest.length, 4);
  assert.equal(first[0].choice, 0);
  assert.equal(first[1].en, "After ich we say bin 0");
  const exercises = exerciseUnits({
    intro_ar: "أهلًا",
    wrap: { summary_ar: "تعلمنا" },
    sections: [
      {
        title: "Bitten",
        title_ar: "الطلب",
        explain: {
          rule_ar: "القاعدة",
          table: [{ left: "ich", right: "أنا", right_en: "I" }],
          examples: [{ text: "Ich bin", note_ar: "مثال" }],
        },
        guided: [{ instruction_ar: "اختر", prompt: "___ Sie?", options: ["Können", "نعم", "لا"] }],
        practice: [],
        remediation: [{ instruction_ar: "أعد", prompt: "x" }],
      },
    ],
  });
  assert.deepEqual(
    exercises.map((units) => units.map((unit) => unit.ar)),
    [["أهلًا", "الطلب", "القاعدة", "أنا", "مثال", "تعلمنا", "اختر", "نعم", "لا"], ["أعد"]],
  );
  assert.deepEqual(
    titleUnits(["B1-U33-W1 · مراحل الحياة", "Hallo"]).map((unit) => unit.ar),
    ["مراحل الحياة"],
  );
});

const unit = (ar: string, more: Partial<Unit> = {}): Unit => ({ id: ar, ar, ...more });
const problemOf = (one: Unit, answer: string | undefined, target = hindi) =>
  checkTranslations([one], [answer], target).problems[0];

test("a translation is kept only when it passes the quality list", () => {
  const rule = unit("بأدب: Könnten Sie …?");
  assert.equal(problemOf(rule, "शिष्टता से: Könnten Sie …?"), null);
  assert.equal(problemOf(rule, "शिष्टता से: क्या आप …?"), "words");
  assert.equal(problemOf(rule, "बأدب: Könnten Sie …?"), "arabic");
  assert.equal(problemOf(rule, undefined), "missing");
  assert.equal(problemOf(rule, "Politely: Könnten Sie …?"), "script");
  assert.equal(problemOf(rule, "<b>शिष्टता से</b>: Könnten Sie …?"), "markup");
  assert.equal(problemOf(unit("املأ ___ الفراغ"), "रिक्त भरें"), "marks");
  const meaning = unit("بكل سرور!", { about: "Kein Problem, gern!" });
  assert.equal(problemOf(meaning, "कोई समस्या नहीं, gern!"), "script");
  assert.equal(problemOf(meaning, "¡Con gusto!", mexican), null);
  assert.equal(problemOf(meaning, "Kein Problem, gern!", mexican), "copied");
  assert.equal(problemOf(unit("نعم"), "si ".repeat(40), mexican), "length");
  // A name keeps its letters.
  assert.equal(problemOf(unit("أنا بول"), "मैं Paul हूँ"), null);
});

test("two answers of one question never read the same: one of them is asked for again", () => {
  const pair = [unit("مقعد", { choice: 1 }), unit("كرسي", { choice: 1 })];
  assert.deepEqual(checkTranslations(pair, ["silla", "Silla"], mexican).problems, ["same", null]);
  assert.deepEqual(checkTranslations(pair, ["asiento", "silla"], mexican).problems, [null, null]);
});

test("the request asks for every number, and an odd answer never breaks the page", () => {
  const request = translationRequest([unit("نعم"), unit("لا")], mexican, "German");
  assert.deepEqual(request.response_format.json_schema.schema.required, ["1", "2"]);
  assert.match(request.messages[0].content, /never vosotros/);
  assert.deepEqual(readTranslations('{"1":" sí ","2":{"text":"no"}}', 2), ["sí", undefined]);
  assert.deepEqual(readTranslations("no JSON", 1), [undefined]);
});

test("the list: every language once, found by its own name or its English one", () => {
  assert.equal(new Set(SPOKEN_LANGUAGES.map((one) => one.code)).size, SPOKEN_LANGUAGES.length);
  assert.equal(baseCode("es-mx"), "es");
});

// ---- the engine, with a small database and a model that answers from a table ------------------

function site(answer: (text: string, call: number) => string | undefined) {
  const kept = new Map<string, string>();
  const claimed = new Set<string>();
  const calls: { tier: string; texts: string[] }[] = [];
  const spent = { output: 0 };
  const unanswered: string[] = [];
  let polls = 0;
  let stopped: string | null = null;
  const deps: TranslateDeps = {
    key: "test",
    sleep: () => {
      polls += 1;
      return new Promise((done) => setTimeout(done, 1));
    },
    rpc: async (name, args) => {
      const id = (key: unknown) => `${args.p_lang}:${key}`;
      if (name === "translation_save") {
        for (const [key, text] of Object.entries(args.p_texts as Record<string, string>))
          kept.set(id(key), text);
        for (const key of [...(args.p_failed as string[]), ...(args.p_unanswered as string[])])
          claimed.delete(id(key));
        unanswered.push(...(args.p_unanswered as string[]));
        spent.output += Number(args.p_output);
        return { data: null, error: null };
      }
      const keys = args.p_keys as string[];
      const texts = Object.fromEntries(
        keys.filter((key) => kept.has(id(key))).map((key) => [key, kept.get(id(key))]),
      );
      const missing = keys.filter((key) => !kept.has(id(key)));
      const busy = missing.filter((key) => claimed.has(id(key)));
      if (!args.p_translate || (stopped && missing.length))
        return { data: { texts, mine: [], busy, ...(stopped ? { stopped } : {}) }, error: null };
      const mine = missing.filter((key) => !claimed.has(id(key)));
      mine.forEach((key) => claimed.add(id(key)));
      return { data: { texts, mine, busy }, error: null };
    },
    fetch: (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const sent = String(body.messages[1].content);
      const entries = JSON.parse(sent.slice(sent.indexOf("{"))) as Record<
        string,
        { text?: string; hint?: string }
      >;
      const texts = Object.values(entries).map((entry) => entry.text ?? entry.hint ?? "");
      calls.push({ tier: body.service_tier, texts });
      await new Promise((done) => setTimeout(done, 3));
      const answers = Object.fromEntries(
        Object.entries(entries).map(([n, entry]) => [
          n,
          answer(entry.text ?? entry.hint ?? "", calls.length),
        ]),
      );
      return Response.json({
        choices: [{ message: { content: JSON.stringify(answers) } }],
        usage: { prompt_tokens: 100, completion_tokens: 50 },
      });
    }) as unknown as typeof fetch,
  };
  const run = (units: Unit[], translate = true) =>
    translateUnits(units, { target: mexican, taught: "German", userId: "u", translate }, deps);
  return {
    run,
    deps,
    calls,
    kept,
    spent,
    unanswered,
    polls: () => polls,
    stop: (why: string | null) => (stopped = why),
  };
}
const many = (count: number) => Array.from({ length: count }, (_, i) => unit(`نص ${i}`));

test("the first learner pays, the second reads what was kept", async () => {
  const uzywa = site((text) => `texto ${text.slice(3)}`);
  const first = await uzywa.run(many(GROUP + 2));
  assert.equal(first.missing, 0);
  assert.equal(first.texts["نص 3"], "texto 3");
  assert.equal(uzywa.calls.length, 2);
  assert.equal(uzywa.calls[0].tier, "flex");
  assert.equal(uzywa.spent.output, 100);
  const second = await uzywa.run(many(GROUP + 2));
  assert.deepEqual(second, first);
  assert.equal(uzywa.calls.length, 2);
});

test("two learners opening the same page together pay once", async () => {
  const uzywa = site((text) => `texto ${text.slice(3)}`);
  const [one, two] = await Promise.all([uzywa.run(many(4)), uzywa.run(many(4))]);
  assert.equal(uzywa.calls.length, 1);
  assert.deepEqual(one.texts, two.texts);
  assert.equal(two.missing, 0);
});

test("a wrong answer is asked for once more, alone, and never kept", async () => {
  const uzywa = site((text, call) => (text === "نص 1" && call === 1 ? "نص" : "bien"));
  const done = await uzywa.run(many(3));
  assert.equal(done.missing, 0);
  assert.deepEqual(uzywa.calls[1].texts, ["نص 1"]);
  const never = site((text) => (text === "نص 1" ? "نص" : "bien"));
  const left = await never.run(many(3));
  assert.equal(left.missing, 1);
  assert.equal(left.texts["نص 1"], undefined);
  assert.equal(never.kept.size, 2);
  assert.equal(never.calls.length, 2);
});

test("no room on the flexible tier: the ordinary one answers; no model at all: the page opens", async () => {
  const uzywa = site(() => "bien");
  const real = uzywa.deps.fetch!;
  uzywa.deps.fetch = (async (url: string, init: RequestInit) =>
    String(init.body).includes('"flex"')
      ? new Response("", { status: 498 })
      : real(url, init)) as typeof fetch;
  assert.equal((await uzywa.run(many(2))).missing, 0);
  assert.equal(uzywa.calls[0].tier, "on_demand");
  const down = site(() => "bien");
  down.deps.fetch = (async () => {
    throw new Error("down");
  }) as unknown as typeof fetch;
  assert.deepEqual(await down.run(many(2)), { texts: {}, missing: 2 });
  // Being down is not the texts' fault, and nobody waits for a text no one is translating.
  assert.equal(down.unanswered.length, 2);
  assert.equal(down.polls(), 0);
});

test("a text that is the same in both languages is kept once the model says so twice", async () => {
  const uzywa = site((text) =>
    text === "مرحبا آنا" ? "Hallo, Anna!" : "Kein Problem, das mache ich gern!",
  );
  const done = await uzywa.run([
    unit("مرحبا آنا", { about: "Hallo, Anna!" }),
    unit("لا مشكلة", { about: "Kein Problem, das mache ich gern!" }),
  ]);
  assert.deepEqual(done.texts, { "مرحبا آنا": "Hallo, Anna!" });
  assert.equal(done.missing, 1);
});

test("over the day's limit nothing is asked, and what was kept still shows", async () => {
  const uzywa = site(() => "bien");
  await uzywa.run(many(2));
  uzywa.stop("day");
  const done = await uzywa.run(many(4));
  assert.equal(Object.keys(done.texts).length, 2);
  assert.equal(done.missing, 2);
  assert.equal(done.stopped, "day");
  assert.equal(uzywa.calls.length, 1);
});

test("an English reader is given only what has no English copy", async () => {
  const uzywa = site(() => "Yes");
  const done = await translateUnits(
    [unit("نعم"), unit("لا", { en: "No" })],
    { target: spokenLanguage("en")!, taught: "German", userId: "u", translate: true },
    uzywa.deps,
  );
  assert.deepEqual(done.texts, { نعم: "Yes" });
  assert.deepEqual(uzywa.calls[0].texts, ["نعم"]);
});

test("a text that is edited is a new text", async () => {
  const before = await textKey("German", unit("نص"));
  assert.match(before, /^[0-9a-f]{64}$/);
  assert.notEqual(before, await textKey("German", unit("نصّ")));
  assert.notEqual(before, await textKey("French", unit("نص")));
});

test("a taught phrase inside the English copy may stay; an English gloss may not", () => {
  const hi = spokenLanguage("hi")!;
  const lesson = unit("في هذا الدرس: على الهاتف.", {
    en: "In this lesson: Am Telefon mit dem Kundenservice.",
  });
  assert.equal(
    translationProblem(lesson, "इस पाठ में: Am Telefon mit dem Kundenservice.", hi),
    null,
  );
  const verb = unit("فعل: aller (يذهب).", { en: "A verb: aller (to go)." });
  assert.equal(
    translationProblem(verb, "Un verbo: aller (to go).", spokenLanguage("es-mx")!),
    "script",
  );
  assert.equal(translationProblem(verb, "Un verbo: aller (ir).", spokenLanguage("es-mx")!), null);
  const term = unit("فاعل واحد: مصدر.", { en: "One subject: infinitive." });
  assert.equal(translationProblem(term, "एक कर्ता: infinitive।", hi), "script");
});

test("Japanese keeps its words, one sign long or without spaces, and loses its unseen signs", () => {
  const kept = (text: string) => text.replaceAll("|", "\u200b");
  const colour = unit(kept("وبعضها أسماء تحتاج の: みどり|の かさ، ちゃいろ|の かばん."), {
    en: kept("Others are nouns and need の: みどり|の かさ, ちゃいろ|の かばん."),
  });
  const good = "कुछ संज्ञाएँ हैं और उनके साथ の लगता है: みどりの かさ, ちゃいろの かばん.";
  assert.equal(translationProblem(colour, good, hindi), null);
  assert.equal(translationProblem(colour, good.replaceAll("の", ""), hindi), "words");
  assert.equal(translationProblem(colour, good.replace("みどり", "midori"), hindi), "words");
  // Joined, as Japanese is written.
  assert.equal(
    translationProblem(colour, good.replace("みどりの かさ", "みどりのかさ"), hindi),
    null,
  );
  const asked = JSON.stringify(translationRequest([colour], hindi, "Japanese").messages);
  assert.ok(!asked.includes("\u200b") && asked.includes("みどりの かさ"));
  // Khmer keeps the unseen signs that let its own lines break.
  const khmer = "ខ្ញុំ\u200bរៀន";
  assert.equal(readTranslations(JSON.stringify({ 1: khmer }), 1)[0], khmer);
});

test("Korean: a verb's dictionary form stays beside its meaning, and its words stay in a rule", () => {
  const eats = stopWord("먹어요", "يأكل (먹다)", "eat (먹다)");
  const asked = wordsDoc([eats], []).first;
  assert.deepEqual([asked[0].ar, asked[0].en, asked[0].about], ["يأكل", "eat", "먹어요"]);
  const done = new Map([[asked[0].id, "खाना"]]);
  assert.equal(mapWords([eats], [], filledWith(done)).words[0].meaning, "खाना (먹다)");
  assert.equal(mapWords([eats], [], filledWith(new Map())).words[0].meaning, "eat (먹다)");
  // The brackets of the meaning itself go with it.
  const solves = wordsDoc([stopWord("해결해요", "يحلّ (مشكلة) (해결하다)")], []).first[0];
  assert.equal(solves.ar, "يحلّ (مشكلة)");

  const rule = unit("بعد حرف ساكن: 이에요، وبعد حركة: 예요.", {
    en: "After a consonant 이에요, after a vowel 예요.",
  });
  assert.equal(translationProblem(rule, "व्यंजन के बाद 이에요, स्वर के बाद 예요.", hindi), null);
  assert.equal(translationProblem(rule, "व्यंजन के बाद 이에요, स्वर के बाद yeyo.", hindi), "words");
  assert.equal(
    translationProblem(rule, "辅音后用이에요，元音后用예요。", spokenLanguage("zh")!),
    null,
  );
});
