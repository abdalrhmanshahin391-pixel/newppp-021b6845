/**
 * The admin model comparison (Dec 2026): the same question, with exactly the instructions and
 * settings each Emith tool sends today, asked of the model Emith uses and of a variant of it (see
 * COMPARE_MODELS), so the two answers, their tokens and their real cost can be put side by side. Nothing a learner sees
 * changes, and no Emith requests are taken. Server only: the models, their prices and the key
 * never reach the browser.
 */
import { ASSISTANT_IDENTITY_PROMPT } from "./brand.ts";
import { bookHelperRequest, pageExplainRequest, pageTextForExplain } from "./book-helper-prompt.ts";
import { pageTextForTranslation, pageTranslationPrompt } from "./book-page-translation.ts";
import { coachPrompt } from "./sentence-coach.ts";
import { textRequest } from "./study/study-text-prompt.ts";
import {
  cardsSystemPrompt,
  maxCards,
  mcqCount,
  mcqSystemPrompt,
  practiceUserMessage,
} from "./study/study-practice.ts";
import { WHITEBOARD_DIRECTION } from "./study/whiteboard-prompt.ts";
import { roundSystemPrompt, roundUserMessage } from "./wordcraft/round.ts";
import { readModelUsage, usageCostUsd, type ModelPrice } from "./emith-usage.ts";
import type {
  EmithCompareAnswer,
  EmithCompareCaseId,
  EmithCompareResult,
} from "./emith-compare-cases.ts";

export const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

/** The provider's own price pages, read on this day. */
export const PRICES_READ_ON = "2026-12-19";

/**
 * The two columns. "current": the model and settings Emith uses today. "saving" (Dec 19 2026): the
 * same model with little thinking where a tool does not ask for that yet (the page translation and
 * the sentence correction send no thinking level, so the model thinks at its default). Its
 * `change` returns the changed request, or null when the tool already sends the same: then the
 * column is not asked again, so no money is spent on a repeat. (The cheaper GPT-OSS 20B was tried
 * on Dec 19 and answered 10 of the 15 questions wrongly, so it is no longer compared.)
 */
export const COMPARE_MODELS: {
  slot: "current" | "saving";
  id: string;
  label: string;
  price: ModelPrice;
  change?: (body: Body) => Body | null;
}[] = [
  {
    slot: "current",
    id: "openai/gpt-oss-120b",
    label: "الحالي",
    price: { input: 0.33, cached: 0.17, output: 0.71 },
  },
  {
    slot: "saving",
    id: "openai/gpt-oss-120b",
    label: "بتفكير قليل",
    price: { input: 0.33, cached: 0.17, output: 0.71 },
    change: (body) => (body.reasoning_effort ? null : { ...body, reasoning_effort: "low" }),
  },
];

// ---- Ready questions (real-looking pages, lessons and learner sentences) ----

const PAGE_DE = `Lektion 3: Meine Familie

Das ist meine Familie. Mein Vater heißt Thomas. Er ist 52 Jahre alt und arbeitet als Lehrer in einer Grundschule. Meine Mutter heißt Anna. Sie ist Ärztin und arbeitet im Krankenhaus. Ich habe einen Bruder und eine Schwester. Mein Bruder heißt Lukas. Er ist 17 und geht noch zur Schule. Meine Schwester heißt Lena. Sie ist 23 und studiert Medizin in Berlin.

Am Wochenende gehe ich mit meiner Schwester in den Park. Wir spielen Tennis oder wir trinken Kaffee in einem Café. Am Sonntag essen wir zusammen bei meinen Großeltern. Meine Oma kocht sehr gut. Mein Opa liest gern Zeitung und erzählt Geschichten von früher.

Übung 1: Lesen Sie den Text und antworten Sie.
a) Wie heißt der Vater?
b) Was ist die Mutter von Beruf?
c) Wie alt ist Lukas?
d) Wo studiert Lena?

Wörter: der Vater, die Mutter, der Bruder, die Schwester, die Großeltern, die Oma, der Opa, das Wochenende, der Park, das Café.`;

const PAGE_EN = `Chapter 2: A New Job

On Monday morning, Sam woke up early. It was his first day at the hospital, and he wanted to arrive on time. He put on his new shirt, drank a cup of coffee and took the bus to the city centre.

The hospital was bigger than he had expected. A nurse called Maria met him at the entrance. "You must be Sam," she said with a smile. "Follow me. I'll show you around before the doctors arrive."

They walked past the waiting room, the X-ray department and a small café. Sam tried to remember every corridor, but after ten minutes he was completely lost. Maria laughed. "Don't worry," she said. "Everybody gets lost in the first week. By Friday you'll know your way."

At lunchtime Sam sat with two other new nurses. They talked about their families, their studies and why they had chosen this job. Sam felt nervous, but he also felt that he had made the right decision.`;

const LESSON_DE = `Unit 3 · Meine Familie (A1)
Goal: talk about your family with mein / meine.
Example: Das ist mein Vater. Das ist meine Mutter.
Rule: mein before der and das words; meine before die words and plural.
Sentence: Am Wochenende gehe ich mit meiner Schwester in den Park.
Meaning: بنهاية الأسبوع بروح مع أختي على الحديقة.
Words: der Vater (الأب), die Mutter (الأم), der Bruder (الأخ), die Schwester (الأخت), die Großeltern (الجد والجدة), das Wochenende (نهاية الأسبوع).
Dialogue: — Wer ist das? — Das ist meine Schwester Lena. — Wie alt ist sie? — Sie ist 23.
Note: after mit we use the dative: mit meiner Schwester, mit meinem Bruder.
Practice: Say three sentences about your own family.`;

const LESSON_EN = `Unit 5 · Present perfect: for and since (B1)
Goal: say how long something has been true.
Rule: for + a length of time (for two years); since + a starting point (since 2020).
Sentence: I have lived in Amman since I was a child.
Meaning: ساكن بعمّان من وأنا صغير.
Example: She has worked at the hospital for three years.
Words: since (منذ – نقطة بداية), for (لمدة), lately (مؤخراً), already (أصلاً، من قبل), yet (لسا).
Watch out: not "since two years"; say "for two years".
Dialogue: — How long have you studied English? — I've studied it for five years.
Practice: Write two sentences about yourself with for and two with since.`;

const QUOTE_DE = "Am Wochenende gehe ich mit meiner Schwester in den Park.";
const QUOTE_EN = "I have lived in Amman since I was a child.";
const BOOK_QUOTE_EN =
  "Everybody gets lost in the first week. By Friday you'll know your way.";

/** The page's text around a selection, as the book reader sends it (the whole short page here). */
const bookContext = (title: string, page: number, text: string) =>
  `From the book «${title}», page ${page}:\n${text.slice(0, 2400)}`;

type Body = Record<string, unknown> & { messages: { role: string; content: string }[] };

/** The same settings askPracticeModel sends (cards, questions, word game, the lesson board). */
const practiceBody = (system: string, user: string, maxTokens: number): Body => ({
  temperature: 0.2,
  reasoning_effort: "low",
  max_completion_tokens: maxTokens,
  messages: [
    { role: "system", content: system },
    { role: "user", content: user },
  ],
});

/** A request without its model, as the site sends it for that tool, and what was asked. */
export function compareRequest(caseId: EmithCompareCaseId): { body: Body; asked: string } {
  const strip = (request: Body): Body => {
    const { model: _model, ...rest } = request;
    return rest as Body;
  };
  switch (caseId) {
    case "page_translate_de":
    case "page_translate_en": {
      const page = caseId.endsWith("de") ? PAGE_DE : PAGE_EN;
      return {
        asked: page.slice(0, 90) + "…",
        body: {
          temperature: 0.2,
          max_completion_tokens: 6000,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: pageTranslationPrompt() },
            { role: "user", content: `PAGE TEXT:\n${pageTextForTranslation(page)}` },
          ],
        },
      };
    }
    case "page_explain_de":
    case "page_explain_en": {
      const de = caseId.endsWith("de");
      return {
        asked: (de ? PAGE_DE : PAGE_EN).slice(0, 90) + "…",
        body: strip(
          pageExplainRequest({
            language: "ar",
            title: de ? "Menschen A1" : "Hospital Days",
            page: 12,
            text: pageTextForExplain(de ? PAGE_DE : PAGE_EN),
          }) as unknown as Body,
        ),
      };
    }
    case "book_gist_de":
      return {
        asked: QUOTE_DE,
        body: strip(
          bookHelperRequest({
            action: "gist",
            language: "ar",
            quote: QUOTE_DE,
            context: bookContext("Menschen A1", 12, PAGE_DE),
            kind: "sentence",
          }) as unknown as Body,
        ),
      };
    case "book_words_en":
      return {
        asked: BOOK_QUOTE_EN,
        body: strip(
          bookHelperRequest({
            action: "each_word",
            language: "ar",
            quote: BOOK_QUOTE_EN,
            context: bookContext("Hospital Days", 12, PAGE_EN),
            kind: "sentence",
          }) as unknown as Body,
        ),
      };
    case "lesson_gist_de":
      return {
        asked: QUOTE_DE,
        body: strip(
          textRequest({
            action: "gist",
            language: "ar",
            quote: QUOTE_DE,
            context: LESSON_DE,
            kind: "sentence",
          }) as unknown as Body,
        ),
      };
    case "lesson_words_en":
      return {
        asked: QUOTE_EN,
        body: strip(
          textRequest({
            action: "each_word",
            language: "ar",
            quote: QUOTE_EN,
            context: LESSON_EN,
            kind: "sentence",
          }) as unknown as Body,
        ),
      };
    case "coach_de":
    case "coach_en": {
      const de = caseId === "coach_de";
      const sentence = de
        ? "Gestern ich bin mit mein Freund in die Kino gegangen."
        : "Yesterday I have went to the cinema with my friend and we was very happy.";
      return {
        asked: sentence,
        body: {
          temperature: 0.3,
          max_completion_tokens: 1500,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: coachPrompt("casual", true, "ar", null, de ? "de" : "en", "ar") },
            { role: "user", content: `SENTENCE: ${sentence}` },
          ],
        },
      };
    }
    case "cards_de":
      return {
        asked: QUOTE_DE,
        body: practiceBody(
          cardsSystemPrompt(maxCards(QUOTE_DE), undefined, "ar"),
          practiceUserMessage(QUOTE_DE, LESSON_DE),
          3500,
        ),
      };
    case "mcq_en":
      return {
        asked: QUOTE_EN,
        body: practiceBody(
          mcqSystemPrompt(mcqCount(QUOTE_EN), "ar"),
          practiceUserMessage(QUOTE_EN, LESSON_EN),
          4000,
        ),
      };
    case "game_de":
    case "game_en": {
      const lang = caseId === "game_de" ? "de" : "en";
      return {
        asked: lang === "de" ? "مستوى متوسط · food and cooking" : "medium · food and cooking",
        body: practiceBody(
          roundSystemPrompt(lang),
          roundUserMessage("medium", "food and cooking", []),
          3000,
        ),
      };
    }
    case "board_de":
      return {
        asked: QUOTE_DE,
        body: practiceBody(
          ASSISTANT_IDENTITY_PROMPT + "\n" + WHITEBOARD_DIRECTION,
          JSON.stringify({
            quote: QUOTE_DE,
            surrounding: LESSON_DE,
            language: "ar",
            goal: "Notice the pattern in the quote",
            previous: [],
            question: "",
          }),
          2400,
        ),
      };
  }
}

/** The answer's text to show: JSON pretty-printed when it is JSON. */
function shown(text: string): string {
  const trimmed = text.trim();
  if (/^[[{]/.test(trimmed)) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      // Not whole JSON: shown as written.
    }
  }
  return trimmed;
}

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/** One model's answer to one request, with its tokens, cost and time. */
export async function askCompareModel(
  fetcher: Fetch,
  key: string,
  model: (typeof COMPARE_MODELS)[number],
  body: Body,
  now: () => number = Date.now,
): Promise<EmithCompareAnswer> {
  const started = now();
  const empty = { input: 0, cached: 0, output: 0, reasoning: 0, costUsd: 0 };
  const failed = (text: string): EmithCompareAnswer => ({
    slot: model.slot,
    label: model.label,
    ok: false,
    text,
    ...empty,
    ms: now() - started,
    finish: null,
  });
  try {
    const response = await fetcher(CHAT_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: model.id, ...body }),
      signal: AbortSignal.timeout(50_000),
    });
    if (!response.ok) {
      // The provider's own words stay on the server; the page gets the status only.
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      console.warn(`Emith compare: ${model.slot} HTTP ${response.status} ${detail}`);
      return failed(
        response.status === 429 ? "مشغول هلأ (429). جرّب كمان شوي." : `ما رد (HTTP ${response.status}).`,
      );
    }
    const json = await response.json();
    const choice = json?.choices?.[0];
    const usage = readModelUsage(json) ?? { input: 0, cached: 0, output: 0, reasoning: 0 };
    return {
      slot: model.slot,
      label: model.label,
      ok: true,
      text: shown(String(choice?.message?.content ?? "")) || "(ما كتب إشي)",
      ...usage,
      costUsd: usageCostUsd(usage, model.price),
      ms: now() - started,
      finish: typeof choice?.finish_reason === "string" ? choice.finish_reason : null,
    };
  } catch (cause) {
    const timedOut = cause instanceof Error && /timeout|abort/i.test(cause.name + cause.message);
    return failed(timedOut ? "تأخر كثير وانقطع." : "ما زبط الطلب.");
  }
}

/** Both models on one ready question, at the same time, with the same request. */
export async function runCompareCase(
  fetcher: Fetch,
  key: string,
  caseId: EmithCompareCaseId,
): Promise<EmithCompareResult> {
  const { body, asked } = compareRequest(caseId);
  const answers = await Promise.all(
    COMPARE_MODELS.map((model) => {
      const asked = model.change ? model.change(body) : body;
      if (!asked)
        return Promise.resolve<EmithCompareAnswer>({
          slot: model.slot,
          label: model.label,
          ok: true,
          skipped: true,
          text: "نفس إعدادات الحالي، فما انبعت مرة ثانية.",
          input: 0,
          cached: 0,
          output: 0,
          reasoning: 0,
          costUsd: 0,
          ms: 0,
          finish: null,
        });
      return askCompareModel(fetcher, key, model, asked);
    }),
  );
  return { caseId, asked, answers, pricesReadOn: PRICES_READ_ON };
}
