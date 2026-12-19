/**
 * The ready questions of the admin model comparison (/admin/emith-models): one or two for every
 * Emith tool, in German and English, with the explanations in Arabic. Only ids and names live
 * here (the browser sees them); the questions, the instructions and the models are on the server
 * (emith-compare.server.ts).
 */

export const EMITH_COMPARE_CASES = [
  { id: "page_translate_de", tool: "«ترجم الصفحة»", sample: "صفحة كتاب ألماني" },
  { id: "page_translate_en", tool: "«ترجم الصفحة»", sample: "صفحة كتاب إنجليزي" },
  { id: "page_explain_de", tool: "«فهّمني الصفحة»", sample: "صفحة كتاب ألماني" },
  { id: "page_explain_en", tool: "«فهّمني الصفحة»", sample: "صفحة كتاب إنجليزي" },
  { id: "book_gist_de", tool: "«فهّمني» بالكتاب", sample: "جملة ألماني" },
  { id: "book_words_en", tool: "«كلمة كلمة» بالكتاب", sample: "جملة إنجليزي" },
  { id: "lesson_gist_de", tool: "«فهّمني» بالدرس", sample: "جملة من درس ألماني" },
  { id: "lesson_words_en", tool: "«كلمة كلمة» بالدرس", sample: "جملة من درس إنجليزي" },
  { id: "coach_de", tool: "تصحيح الجملة", sample: "جملة ألماني فيها غلط" },
  { id: "coach_en", tool: "تصحيح الجملة", sample: "جملة إنجليزي فيها غلط" },
  { id: "cards_de", tool: "البطاقات", sample: "جملة من درس ألماني" },
  { id: "mcq_en", tool: "أسئلة الاختيار", sample: "جملة من درس إنجليزي" },
  { id: "game_de", tool: "جولة لعبة الكلمات", sample: "كلمات ألماني" },
  { id: "game_en", tool: "جولة لعبة الكلمات", sample: "كلمات إنجليزي" },
  { id: "board_de", tool: "خطوة اللوح بالدرس", sample: "جملة من درس ألماني" },
] as const;

export type EmithCompareCaseId = (typeof EMITH_COMPARE_CASES)[number]["id"];

export const EMITH_COMPARE_CASE_IDS = EMITH_COMPARE_CASES.map((c) => c.id) as [
  EmithCompareCaseId,
  ...EmithCompareCaseId[],
];

/** One model's answer to one question, as the page shows it. */
export type EmithCompareAnswer = {
  /** "current": the model Emith uses now; "cheaper": the one tried against it. */
  slot: "current" | "cheaper";
  /** The model's public name, from the server. */
  label: string;
  ok: boolean;
  /** The answer as the model wrote it (JSON answers pretty-printed), or why it failed. */
  text: string;
  input: number;
  cached: number;
  output: number;
  reasoning: number;
  costUsd: number;
  ms: number;
  /** Why the model stopped: "stop" when it finished, "length" when it ran out of room. */
  finish: string | null;
};

export type EmithCompareResult = {
  caseId: EmithCompareCaseId;
  /** What was asked, shortly (the selection or the page's first words). */
  asked: string;
  answers: EmithCompareAnswer[];
  /** The prices the costs use, and the day they were read from the provider's pages. */
  pricesReadOn: string;
};
