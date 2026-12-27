// Builds the Japanese course's migrations from the readable source in supabase/japanese-course/<level>/uNN.txt.
// How a source line is written: scripts/path-course.mjs. What is only Japanese:
//
//   毎日[まいにち] 学校[がっこう]-へ 行[い]きます。
//
//   - the reading of a kanji word stands after it in [ ]; it goes to src/lib/japanese-readings.ts and
//     never into the text kept in the database;
//   - a space stands between phrases, a "-" between a word and what is joined to it. The database keeps
//     them as signs nobody sees (src/lib/japanese.ts); A1 keeps its spaces, as beginners' books do.
//
//   node scripts/build-japanese-course-sql.mjs a1        writes the A1 migration (both copies) and the readings
//   node scripts/build-japanese-course-sql.mjs a1 --json prints the built course (for checks)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  japaneseOrders,
  japanesePhrases,
  PHRASE_GAP,
  readPieces,
  setReadings,
  WORD_GAP,
} from "../src/lib/japanese.ts";
import { makeCourse } from "./path-course.mjs";

const KANJI = "\\u3005-\\u3007\\u4e00-\\u9fff\\u30f6";
const NOTED = new RegExp(`([0-9]*[${KANJI}]+)\\[([\\u3041-\\u3096\\u30a1-\\u30fc]+)\\]`, "g");
const RUN = new RegExp(`[0-9]*[${KANJI}]+`, "g");
const SIGN = new RegExp(`[0-9${KANJI}]`, "g");

/** Every text that carries readings: the text as it is kept → its runs of kanji, each with its reading. */
const noted = new Map();
/** Kanji without a reading in a Japanese cell, for the checker. */
const unread = new Set();
/** Kanji written without a reading inside an Arabic or English explanation. */
const mentioned = new Set();
/** The words of the words stops: a kanji shown alone in a letters table never changes their reading. */
const headwords = new Set();

/** A cell without its readings; what they say is remembered with the text that is kept. */
function take(cell, keep) {
  const marks = [];
  let plain = "";
  let end = 0;
  for (const match of cell.matchAll(NOTED)) {
    plain += cell.slice(end, match.index);
    marks.push({ at: plain.length, size: match[1].length, reading: match[2] });
    plain += match[1];
    end = match.index + match[0].length;
  }
  plain += cell.slice(end);
  const text = keep(plain);
  // Only borders leave the text, so its nth sign is still its nth: that says where a run stands now.
  const places = (value) => [...value.matchAll(SIGN)].map((match) => match.index);
  const [before, after] = [places(plain), places(text)];
  if (before.length !== after.length) throw new Error(`kanji moved in: ${text}`);
  // Readings side by side (場[ば]合[あい]) are one run; words that only meet in a title are two.
  const runs = [...plain.matchAll(RUN)].map((match) => {
    const inside = marks.filter((m) => m.at >= match.index && m.at < match.index + match[0].length);
    const whole = inside.reduce((sum, m) => sum + m.size, 0) === match[0].length;
    return {
      run: match[0],
      at: after[before.indexOf(match.index)],
      reading: whole ? inside.map((m) => m.reading).join("") : null,
    };
  });
  return { text, runs };
}

function remember({ text, runs }, required) {
  for (const { run, reading } of runs)
    if (!reading) (required ? unread : mentioned).add(`${run}\t${text}`);
  if (runs.some(({ reading }) => reading) && !headwords.has(text)) noted.set(text, runs);
  return text;
}

const A1_LAST = 18;
const borders = (unit) => (plain) =>
  plain
    .replace(/(?<=\S)-(?=\S)/g, WORD_GAP)
    .replace(/ +/g, unit <= A1_LAST ? " " : PHRASE_GAP)
    // No border beside a gap's line or a sign that already ends the phrase.
    .replace(/\u200b+(?=[。、？！」』])/g, "");
const bare = (unit) => (plain) =>
  plain.replace(/(?<=\S)-(?=\S)/g, "").replace(/ +/g, unit <= A1_LAST ? " " : "");

const course = makeCourse({
  lang: "ja",
  name: "japanese",
  english: "Japanese",
  native: "日本語",
  LEVELS: {
    a1: { units: [1, 18], migration: "20261228100000_japanese_a1", drizzle: "0078_japanese_a1" },
    a2: { units: [19, 32], migration: "20261228110000_japanese_a2", drizzle: "0079_japanese_a2" },
    b1: { units: [33, 48], migration: "20261228120000_japanese_b1", drizzle: "0080_japanese_b1" },
    b2: { units: [49, 64], migration: "20261228130000_japanese_b2", drizzle: "0081_japanese_b2" },
    c1: { units: [65, 80], migration: "20261228140000_japanese_c1", drizzle: "0082_japanese_c1" },
  },
  articles: /(?!)/,
  dialogue: /[「『：]/,
  says: {
    meaning: `どういう${PHRASE_GAP}意味${WORD_GAP}です${WORD_GAP}か。`,
    words: "この課のことば",
    inArabic: "باليابانية",
  },
  arabicMarks: true,
  read: {
    text: (cell, unit) => remember(take(cell, borders(unit)), true),
    title: (cell, unit) => remember(take(cell, bare(unit)), true),
    word: (cell, unit) => {
      const word = take(cell, bare(unit));
      headwords.delete(word.text);
      remember(word, true);
      headwords.add(word.text);
      return word.text;
    },
    prose: (cell) =>
      remember(
        take(cell, (plain) => plain),
        false,
      ),
  },
  tiles: japanesePhrases,
  orders: (phrases) => {
    // A lesson's question keeps four other orders at most; a freer sentence is not asked for its order.
    const list = japaneseOrders(phrases);
    return list && list.length <= 5 ? list.slice(1) : null;
  },
  holds: (rule, word) => rule.includes(word),
});

export const { SOURCE, LEVELS, TITLES_FILE, parseUnit, shownWord } = course;
export const { buildLevel, buildSql, sqlFiles, titlesFile } = course;
export { mentioned, noted, unread };

// ---------- the table of readings ----------

export const READINGS_FILE = join(SOURCE, "..", "..", "src", "lib", "japanese-readings.ts");
const seen = (text) => text.replace(/[\s\u200b\u200e\u200f\u2066-\u2069]+/g, "");

/**
 * The readings of every noted text as one small table: a run's usual reading, and for the others the
 * shortest surroundings that tell them apart. `problems` lists what no surroundings can tell apart.
 */
export function readingsTable(texts = noted) {
  const places = new Map();
  for (const [text, runs] of [...texts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    for (const { run, at, reading } of runs) {
      if (!reading) continue;
      if (!places.has(run)) places.set(run, []);
      places.get(run).push({
        left: `^${seen(text.slice(0, at))}`,
        right: `${seen(text.slice(at + run.length))}$`,
        reading,
        text,
      });
    }
  const table = {};
  const problems = [];
  for (const run of [...places.keys()].sort()) {
    const list = places.get(run);
    const count = new Map();
    for (const { reading } of list) count.set(reading, (count.get(reading) ?? 0) + 1);
    const [[usual]] = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    if (count.size === 1) {
      table[run] = usual;
      continue;
    }
    const others = [];
    const fits = (place, left, right) => place.left.endsWith(left) && place.right.startsWith(right);
    for (const place of list) {
      if (place.reading === usual || others.some(([l, r]) => fits(place, l, r))) continue;
      let best = null;
      // First by the letters around it alone, then with the start or the end of the text.
      for (const edges of [false, true])
        for (let size = 1; size <= 12 && !best; size++)
          for (let l = 0; l <= Math.min(size, 6) && !best; l++) {
            const left = l ? place.left.slice(-l) : "";
            const right = place.right.slice(0, size - l);
            if (left.length !== l || right.length !== size - l) continue;
            if (!edges && /[$^]/.test(left + right)) continue;
            if (list.every((other) => other.reading === place.reading || !fits(other, left, right)))
              best = [left, right, place.reading];
          }
      if (best) others.push(best);
      else problems.push(`${run}: ${place.reading} or ${usual}? ${place.text}`);
    }
    table[run] = others.length ? [usual, ...others] : usual;
  }
  return { table, problems };
}

/** Every unit that is written, read once, so the table knows all of them. */
export function readAll() {
  for (const level of Object.keys(LEVELS)) {
    if (!existsSync(join(SOURCE, level))) continue;
    for (const name of readdirSync(join(SOURCE, level))
      .filter((file) => /^u\d+\.txt$/.test(file))
      .sort())
      parseUnit(readFileSync(join(SOURCE, level, name), "utf8"), `${level}/${name}`);
  }
  remember(
    take("意味[いみ]", (plain) => plain),
    true,
  );
  remember(
    take("この課[か]", (plain) => plain),
    true,
  );
}

export function readingsFile() {
  readAll();
  const { table, problems } = readingsTable();
  if (problems.length) throw new Error(`Readings nothing tells apart:\n${problems.join("\n")}`);
  // Two words that meet in a title or headword: where the page would cut them elsewhere, the table
  // holds the two together.
  setReadings(table);
  const whole = {};
  for (const [text, runs] of noted)
    for (const match of text.matchAll(RUN)) {
      const inside = runs.filter(
        ({ at }) => at >= match.index && at < match.index + match[0].length,
      );
      if (inside.length < 2 || inside.some(({ reading }) => !reading)) continue;
      const said = inside.map(({ reading }) => reading).join("");
      const shown = readPieces(text.slice(0, match.index + match[0].length))
        .map((piece) => piece.reading ?? piece.text)
        .join("");
      if (!shown.endsWith(said)) whole[match[0]] = said;
    }
  Object.assign(table, whole);
  return `// Written by scripts/build-japanese-course-sql.mjs from supabase/japanese-course: do not edit by hand.
// How the course's kanji are read (see Readings in japanese.ts). Loaded only by pages that show Japanese.
import type { Readings } from "./japanese.ts";

export const JAPANESE_READINGS = JSON.parse(
  ${JSON.stringify(JSON.stringify(table))},
) as Readings;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  course.command(process.argv);
  if (!process.argv.includes("--json")) writeFileSync(READINGS_FILE, readingsFile());
}
