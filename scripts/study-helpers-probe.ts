// PROBE ONLY (branch claude/every-language-probe, never merged): real lesson texts with the site's
// own translation request, for many languages. Asked once each inside Modal; the checks run after.
import { readFileSync } from "node:fs";
import { cleanStopSentences, cleanStopWords } from "../src/lib/path-words.ts";
import { spokenLanguage } from "../src/lib/translate/languages.ts";
import { translationRequest } from "../src/lib/translate/prompt.ts";
import {
  exerciseUnits,
  GUIDE_PART,
  guideUnits,
  partsOf,
  questionParts,
  WORDS_PART,
  wordsUnits,
  type Unit,
} from "../src/lib/translate/units.ts";

const read = (file: string) =>
  readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8");
function jsonList(sql: string, name: string): Record<string, any>[] {
  const from = sql.indexOf(`${name} jsonb := $json$`) + `${name} jsonb := $json$`.length;
  return JSON.parse(sql.slice(from, sql.indexOf("$json$", from)));
}
const german = read("20261213110000_german_b1.sql");
const french = read("20261223100000_french_a1.sql");
const g = jsonList(german, "v_guides")[5].content;
const f = jsonList(french, "v_guides")[3].content;
const w = jsonList(german, "v_layout").find((item) => item.type === "words")!;
const e = jsonList(german, "v_lessons")[5].content;
const parts: { id: string; taught: string; units: Unit[] }[] = [
  { id: "guide-de-from-ar", taught: "German", units: partsOf(guideUnits(g, null), GUIDE_PART)[0] },
  { id: "guide-fr-from-en", taught: "French", units: partsOf(guideUnits(f, f.en), GUIDE_PART)[0] },
  {
    id: "words-de",
    taught: "German",
    units: partsOf(wordsUnits(cleanStopWords(w.words, "de"), cleanStopSentences(w.sentences)), WORDS_PART)[0],
  },
  { id: "exercises-de", taught: "German", units: questionParts(exerciseUnits(e))[0] },
];
const languages = (process.env.LANGS ?? "tr,es,fr,pt,ru,uk,fa,ur,hi,bn,id,zh,ja,ko,vi,th,sw,am,ckb,ta,so,az,ka,ha").split(",");
const cases = languages.flatMap((code) =>
  parts.map((part) => ({
    id: `${code}/${part.id}`,
    lang: code,
    units: part.units,
    request: translationRequest(part.units, spokenLanguage(code)!, part.taught),
  })),
);
process.stdout.write(JSON.stringify(cases));
