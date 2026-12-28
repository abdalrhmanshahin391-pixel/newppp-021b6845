// PROBE ONLY (branch claude/every-language-probe, never merged): real lesson texts with the site's
// own translation request. Asked once each inside Modal; the checks run after.
import { readFileSync } from "node:fs";
import { cleanStopSentences, cleanStopWords } from "../src/lib/path-words.ts";
import { spokenLanguage } from "../src/lib/translate/languages.ts";
import { translationRequest } from "../src/lib/translate/prompt.ts";
import * as U from "../src/lib/translate/units.ts";

const read = (file: string) =>
  readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8");
function jsonList(sql: string, name: string): Record<string, any>[] {
  const from = sql.lastIndexOf(`${name} jsonb := $json$`) + `${name} jsonb := $json$`.length;
  return JSON.parse(sql.slice(from, sql.indexOf("$json$", from)));
}
const b1 = read("20261213100000_german_a1u18_a2.sql");
const c1 = read("20261213120000_german_b2.sql");
const fr = read("20261223110000_french_a2.sql");
const words = jsonList(b1, "v_layout").filter((item) => item.type === "words");
const w = words[6];
const g = jsonList(b1, "v_guides").at(-1)!.content;
const c = jsonList(c1, "v_guides")[33].content;
const f = jsonList(fr, "v_guides")[14].content;
const e = jsonList(b1, "v_lessons").at(-1)!.content;
const q = jsonList(fr, "v_layout").find((item) => item.questions)!;
const titles = jsonList(b1, "v_layout").map((item) => String(item.title ?? "")).filter(Boolean);
const docs = [
  { id: "guide-de-a2", taught: "German", units: U.guideDoc(g, null).first.slice(0, 16) },
  { id: "guide-de-b2", taught: "German", units: U.guideDoc(c, null).rest.slice(0, 8) },
  { id: "guide-fr-a2", taught: "French", units: U.guideDoc(f, f.en).first.slice(0, 8) },
  { id: "words-de", taught: "German", units: U.wordsDoc(cleanStopWords(w.words, "de"), cleanStopSentences(w.sentences)).first },
  { id: "exercises-de", taught: "German", units: U.questionsDoc(U.exerciseUnits(e)).first.slice(0, 16) },
  { id: "quiz-fr", taught: "French", units: U.questionsDoc(U.quizUnits(q.questions)).first.slice(0, 8) },
  { id: "titles-de", taught: "German", units: U.titleUnits(titles).slice(24, 32) },
];
const parts = docs.flatMap((doc) =>
  U.partsOf(doc.units, 8).map((units, n) => ({ id: `${doc.id}/${n}`, taught: doc.taught, units })),
);
const make = (code: string, list: typeof parts) =>
  list.map((part) => ({
    id: `${code}/${part.id}`,
    lang: code,
    units: part.units,
    request: translationRequest(part.units, spokenLanguage(code)!, part.taught),
  }));
import { textRequest } from "../src/lib/study/study-text-prompt.ts";
import { askInstructions } from "../src/lib/study/lesson-question.ts";
import { bookHelperRequest } from "../src/lib/book-helper-prompt.ts";
import { pageTranslationPrompt, pageTranslationTokens } from "../src/lib/book-page-translation.ts";
import { cardsSystemPrompt, practiceUserMessage } from "../src/lib/study/study-practice.ts";

const PAGE = `Der erste Schnee

Am Morgen war die Stadt still. Lena öffnete das Fenster und sah hinaus: Über Nacht war der erste Schnee gefallen. Die Dächer, die Autos, sogar die alte Bank vor dem Haus waren weiß. »Mama, schau mal!«, rief sie. Ihre Mutter kam mit einer Tasse Tee ins Zimmer und lächelte.

»Heute gehen wir zu Fuß in die Schule«, sagte sie. »Zieh die warmen Stiefel an.« Lena nahm ihren roten Schal, denn draußen war es bitterkalt. Auf der Straße blieb sie stehen. Neben der Bäckerei saß ein kleiner Hund und zitterte. Er hatte kein Halsband. »Wem gehörst du denn?«, fragte Lena leise.`;
const chat = (code: string) => {
  const context = "Lektion: Im Restaurant bestellen. Ich hätte gern einen Tisch für zwei Personen. / Ich möchte bitte bezahlen. / Ich hätte gern ist höflicher als Ich will.";
  const base = { language: code, taught: "German", context };
  const model = { model: "openai/gpt-oss-120b", temperature: 0.3, reasoning_effort: "low" };
  return [
    ["chat-gist", textRequest({ ...base, action: "gist", quote: "Ich hätte gern einen Tisch für zwei Personen.", kind: "sentence" })],
    ["chat-explain", textRequest({ ...base, action: "explain", quote: "Ich hätte gern", kind: "phrase" })],
    ["chat-question", { ...model, max_completion_tokens: 1500, messages: [
      { role: "system", content: askInstructions(code, "German") },
      { role: "user", content: `LESSON:\n${context}\n\nQUESTION: ${code === "hi" ? "मैं 'Ich will' क्यों नहीं कह सकता?" : "¿Por qué no puedo decir «Ich will»?"}` },
    ] }],
    ["book-gist", bookHelperRequest({ action: "gist", language: code, quote: "Neben der Bäckerei saß ein kleiner Hund und zitterte.", context: PAGE, kind: "sentence" })],
    ["book-page", { ...model, temperature: 0.2, max_completion_tokens: pageTranslationTokens(PAGE, code), response_format: { type: "json_object" }, messages: [
      { role: "system", content: pageTranslationPrompt(code, PAGE) },
      { role: "user", content: `PAGE TEXT:\n${PAGE}` },
    ] }],
    ["cards", { ...model, max_completion_tokens: 2500, messages: [
      { role: "system", content: cardsSystemPrompt(4, "terms", code, "German") },
      { role: "user", content: practiceUserMessage("Ich hätte gern einen Tisch für zwei Personen.", context) },
    ] }],
  ].map(([id, request]) => ({ id: `${code}/${id}`, lang: code, units: [], request }));
};
const two = (process.env.LANGS ?? "hi,es-mx").split(",").flatMap((code) => make(code, parts));
const mix = [{ id: "mix/0", taught: "German", units: [...docs[0].units.slice(0, 5), ...docs[3].units.slice(0, 5)] }];
const many = (process.env.MANY ?? "").split(",").filter(Boolean).flatMap((code) => make(code, mix));
process.stdout.write(JSON.stringify([...two, ...many, ...["hi", "es-mx"].flatMap(chat)]));
