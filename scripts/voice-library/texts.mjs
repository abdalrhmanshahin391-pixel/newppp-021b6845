// Collects every text of the lessons that the shadowing page can be asked to say: the lesson words
// and their examples, the "sentences" stops, the talk lessons' examples and tables, and for German
// and English the Repeat game's sentences and the sample flashcards. Prints { de: [[key, text]], … },
// one list for each language: de, en, fr and es are said by make.py, hy by armenian/, ja and ko by
// asian/.
// Run: node scripts/voice-library/texts.mjs > voice-texts.json
import { readdirSync, readFileSync } from "node:fs";
import { foldJapanese } from "../../src/lib/japanese.ts";
import { cleanLine, speakable, textKey } from "../../src/lib/shadowing/cards.ts";
import { SENTENCES, SENTENCES_DE } from "../../src/lib/repeat/sentences.ts";
import { asRead } from "../../src/lib/voice/phonemes.ts";

const root = new URL("../../", import.meta.url);
const COURSES = {
  german: "de",
  english: "en",
  armenian: "hy",
  french: "fr",
  spanish: "es",
  japanese: "ja",
  korean: "ko",
};
const found = Object.fromEntries(Object.values(COURSES).map((lang) => [lang, new Map()]));
/** An Armenian line to say out loud: no gap or formula, and no pair of one letter ("Ա ա"). */
const speakableArmenian = (line) =>
  /\p{Script=Armenian}/u.test(line) &&
  !/[\p{Script=Latin}\p{Script=Arabic}_/\\→←↔=+|<>*#@[\]{}~•·…]|\.{3}/u.test(line) &&
  !/^\p{Lu} \p{Ll}$/u.test(line);
const add = (lang, raw) => {
  const text = cleanLine(foldJapanese(String(raw ?? "")));
  const can = lang === "hy" ? speakableArmenian(text) : speakable(text, lang);
  if (can && !found[lang].has(textKey(text))) found[lang].set(textKey(text), text);
};

const folder = new URL("supabase/migrations/", root);
for (const name of readdirSync(folder).sort()) {
  const lang = COURSES[/_([a-z]+)_[abc]\d/.exec(name)?.[1]];
  if (!lang) continue;
  const sql = readFileSync(new URL(name, folder), "utf8");
  for (const [, body] of sql.matchAll(/\$json\$([\s\S]*?)\$json\$/g)) {
    let rows;
    try {
      rows = JSON.parse(body);
    } catch {
      continue;
    }
    for (const row of Array.isArray(rows) ? rows : []) {
      for (const word of row.words ?? []) {
        const between = word.article?.endsWith("'") ? "" : " ";
        add(lang, word.article ? word.article + between + word.word : word.word);
        add(lang, word.example);
      }
      for (const sentence of row.sentences ?? []) add(lang, sentence.text);
      for (const section of row.content?.sections ?? []) {
        for (const example of section.explain?.examples ?? []) add(lang, example.text);
        for (const line of section.explain?.table ?? []) add(lang, line.left);
      }
    }
  }
}
for (const sentence of SENTENCES) add("en", sentence.en);
for (const sentence of SENTENCES_DE) add("de", sentence.en);

// The sample flashcards live in a file with app imports, so their fronts are read from its text.
const seed = readFileSync(new URL("src/lib/demo-seed.ts", root), "utf8");
for (const [lang, start, end] of [
  ["de", "const GERMAN", "const ENGLISH"],
  ["en", "const ENGLISH", "\n};"],
]) {
  const from = seed.indexOf(start);
  const part = seed.slice(from, seed.indexOf(end, from + start.length));
  for (const [, cards] of part.matchAll(/cards[AB]: \[([\s\S]*?)\n {2}\]/g))
    for (const [, front] of cards.matchAll(/\[\s*"((?:[^"\\]|\\.)*)",/g))
      add(lang, JSON.parse(`"${front}"`));
}

process.stdout.write(
  JSON.stringify(
    Object.fromEntries(
      Object.entries(found).map(([lang, all]) => [
        lang,
        // [key, text], and the text as the dictionary should see it where that is another.
        [...all].map(([key, text]) => {
          const read = asRead(text, lang);
          return read === text ? [key, text] : [key, text, read];
        }),
      ]),
    ),
  ),
);
