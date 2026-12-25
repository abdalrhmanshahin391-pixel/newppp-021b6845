// Builds the Spanish course's migrations from the readable source in supabase/spanish-course/<level>/uNN.txt.
// How a source line is written: scripts/path-course.mjs.
//
//   node scripts/build-spanish-course-sql.mjs a1        writes the A1 migration (both copies)
//   node scripts/build-spanish-course-sql.mjs a1 --json prints the built course (for checks)
import { fileURLToPath } from "node:url";
import { makeCourse } from "./path-course.mjs";

const course = makeCourse({
  lang: "es",
  name: "spanish",
  english: "Spanish",
  native: "Español",
  LEVELS: {
    a1: { units: [1, 18], migration: "20261226100000_spanish_a1", drizzle: "0066_spanish_a1" },
    a2: { units: [19, 32], migration: "20261226110000_spanish_a2", drizzle: "0067_spanish_a2" },
    b1: { units: [33, 48], migration: "20261226120000_spanish_b1", drizzle: "0068_spanish_b1" },
    b2: { units: [49, 64], migration: "20261226130000_spanish_b2", drizzle: "0069_spanish_b2" },
    c1: { units: [65, 80], migration: "20261226140000_spanish_c1", drizzle: "0070_spanish_c1" },
  },
  articles: /^(el |la |los |las |un |una |unos |unas )(.+)$/,
  dialogue: /^[^\s:]+(?: [^\s:]+)?:|[–—«]/,
  says: {
    meaning: "¿Qué significa?",
    words: "Las palabras de la unidad",
    inArabic: "بالإسبانية",
  },
  arabicMarks: true,
});

export const { SOURCE, LEVELS, TITLES_FILE, parseUnit, shownWord } = course;
export const { buildLevel, buildSql, sqlFiles, titlesFile } = course;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  course.command(process.argv);
