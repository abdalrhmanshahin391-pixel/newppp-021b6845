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
const a2 = read("20261213100000_german_a1u18_a2.sql");
const b1 = read("20261213110000_german_b1.sql");
const fr = read("20261223120000_french_b1.sql");
const fa = read("20261223100000_french_a1.sql");
const list = (sql: string, type: string) => jsonList(sql, "v_layout").filter((item) => item.type === type);
const w = list(b1, "words")[14];
const phone = jsonList(b1, "v_guides")[45].content;
const f = jsonList(fr, "v_guides")[20].content;
const f1 = jsonList(fa, "v_guides")[12].content;
const e = jsonList(b1, "v_lessons")[45].content;
const e2 = jsonList(a2, "v_lessons")[30].content;
const q = jsonList(fr, "v_layout").filter((item) => item.questions)[3];
const titles = jsonList(a2, "v_layout").map((item) => String(item.title ?? "")).filter(Boolean);
const docs = [
  { id: "guide-de-b1", taught: "German", units: U.guideDoc(phone, null).first.slice(0, 16) },
  { id: "guide-fr-b1", taught: "French", units: U.guideDoc(f, f.en).first.slice(0, 8) },
  { id: "guide-fr-a1", taught: "French", units: U.guideDoc(f1, f1.en).first.slice(0, 8) },
  { id: "words-de", taught: "German", units: U.wordsDoc(cleanStopWords(w.words, "de"), cleanStopSentences(w.sentences)).first },
  { id: "exercises-de-b1", taught: "German", units: U.exerciseUnits(e).flat().slice(0, 16) },
  { id: "exercises-de-a2", taught: "German", units: U.exerciseUnits(e2).flat().slice(0, 8) },
  { id: "quiz-fr", taught: "French", units: U.questionsDoc(U.quizUnits(q.questions)).first.slice(0, 8) },
  { id: "titles-de", taught: "German", units: U.titleUnits(titles).slice(40, 48) },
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
  const context = "Lektion: Beim Arzt. Seit wann haben Sie die Schmerzen? / Ich habe seit gestern Kopfschmerzen. / Nehmen Sie die Tabletten bitte nach dem Essen. / seit + Dativ: seit gestern, seit einer Woche.";
  const base = { language: code, taught: "German", context };
  const model = { model: "openai/gpt-oss-120b", temperature: 0.3, reasoning_effort: "low" };
  return [
    ["chat-gist", textRequest({ ...base, action: "gist", quote: "Nehmen Sie die Tabletten bitte nach dem Essen.", kind: "sentence" })],
    ["chat-explain", textRequest({ ...base, action: "explain", quote: "seit gestern", kind: "phrase" })],
    ["chat-question", { ...model, max_completion_tokens: 1500, messages: [
      { role: "system", content: askInstructions(code, "German") },
      { role: "user", content: `GUIDE:\n${context}\n\nQUESTION: ${code === "hi" ? "'seit' और 'vor' में क्या फ़र्क है?" : "¿Cuál es la diferencia entre «seit» y «vor»?"}` },
    ] }],
    ["book-gist", bookHelperRequest({ action: "gist", language: code, quote: "Lena nahm ihren roten Schal, denn draußen war es bitterkalt.", context: PAGE, kind: "sentence" })],
    ["book-page", { ...model, temperature: 0.2, max_completion_tokens: pageTranslationTokens(PAGE, code), response_format: { type: "json_object" }, messages: [
      { role: "system", content: pageTranslationPrompt(code, PAGE) },
      { role: "user", content: `PAGE TEXT:\n${PAGE}` },
    ] }],
    ["cards", { ...model, max_completion_tokens: 2500, messages: [
      { role: "system", content: cardsSystemPrompt(4, "terms", code, "German") },
      { role: "user", content: practiceUserMessage("Nehmen Sie die Tabletten bitte nach dem Essen.", context) },
    ] }],
  ].map(([id, request]) => ({ id: `${code}/${id}`, lang: code, units: [], request }));
};
const two = (process.env.LANGS ?? "hi,es-mx").split(",").flatMap((code) => make(code, parts));
const mix = [{ id: "mix/0", taught: "German", units: [...docs[0].units.slice(0, 5), ...docs[3].units.slice(0, 5)] }];
const many = (process.env.MANY ?? "").split(",").filter(Boolean).flatMap((code) => make(code, mix));
// The same questions with the sense in English written first, to compare.
const sense = (one: (typeof two)[number]) => {
  const request = structuredClone(one.request) as any;
  const schema = request.response_format.json_schema.schema;
  for (const n of Object.keys(schema.properties))
    schema.properties[n] = {
      type: "object",
      properties: { sense: { type: "string" }, text: { type: "string" } },
      required: ["sense", "text"],
      additionalProperties: false,
    };
  request.messages[0].content = request.messages[0].content.replace(
    /Answer with JSON:.*$/,
    'Answer with JSON: for every number of the input, "sense" says in short plain English what the text means here, then "text" is the translation.',
  );
  request.max_completion_tokens *= 2;
  return { ...one, id: `${one.id}#sense`, request };
};
process.stdout.write(JSON.stringify([...two, ...two.map(sense), ...["hi", "es-mx"].flatMap(chat)]));
