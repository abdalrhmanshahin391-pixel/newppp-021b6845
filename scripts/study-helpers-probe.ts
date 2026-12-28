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
  const from = sql.indexOf(`${name} jsonb := $json$`) + `${name} jsonb := $json$`.length;
  return JSON.parse(sql.slice(from, sql.indexOf("$json$", from)));
}
const b1 = read("20261213110000_german_b1.sql");
const c1 = read("20261213130000_german_c1.sql");
const fr = read("20261223100000_french_a1.sql");
const words = jsonList(b1, "v_layout").filter((item) => item.type === "words");
const w = words[1];
const g = jsonList(b1, "v_guides")[5].content;
const c = jsonList(c1, "v_guides")[20].content;
const f = jsonList(fr, "v_guides")[3].content;
const e = jsonList(b1, "v_lessons")[5].content;
const q = jsonList(fr, "v_layout").find((item) => item.questions)!;
const titles = jsonList(b1, "v_layout").map((item) => String(item.title ?? "")).filter(Boolean);
const docs = [
  { id: "guide-de-b1", taught: "German", units: U.guideDoc(g, null).first },
  { id: "guide-de-c1", taught: "German", units: U.guideDoc(c, null).rest.slice(0, 8) },
  { id: "guide-fr-a1", taught: "French", units: U.guideDoc(f, f.en).first.slice(0, 16) },
  { id: "words-de", taught: "German", units: U.wordsDoc(cleanStopWords(w.words, "de"), cleanStopSentences(w.sentences)).first },
  { id: "exercises-de", taught: "German", units: U.questionsDoc(U.exerciseUnits(e)).first.slice(0, 16) },
  { id: "quiz-fr", taught: "French", units: U.questionsDoc(U.quizUnits(q.questions)).first.slice(0, 8) },
  { id: "titles-de", taught: "German", units: U.titleUnits(titles).slice(10, 18) },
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
const two = (process.env.LANGS ?? "hi,es-mx").split(",").flatMap((code) => make(code, parts));
const mix = [{ id: "mix/0", taught: "German", units: [...docs[0].units.slice(0, 4), ...docs[3].units.slice(0, 4)] }];
const many = (process.env.MANY ?? "ta,zh").split(",").filter(Boolean).flatMap((code) => make(code, mix));
// The same questions with a little thinking and with more of it.
const twice = two.flatMap((one) =>
  (["low", "medium"] as const).map((effort) => ({
    ...one,
    id: `${one.id}#${effort}`,
    request: { ...one.request, reasoning_effort: effort },
  })),
);
process.stdout.write(JSON.stringify([...twice, ...many]));
