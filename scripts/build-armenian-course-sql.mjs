// Builds the Armenian course's migrations from the readable source in supabase/armenian-course/<level>/uNN.txt.
// How a source line is written: scripts/path-course.mjs.
//
//   node scripts/build-armenian-course-sql.mjs a1        writes the A1 migration (both copies)
//   node scripts/build-armenian-course-sql.mjs a1 --json prints the built course (for checks)
import { fileURLToPath } from "node:url";
import { makeCourse } from "./path-course.mjs";

const course = makeCourse({
  lang: "hy",
  name: "armenian",
  english: "Armenian",
  native: "Հայերեն",
  LEVELS: {
    a1: { units: [1, 18], migration: "20261227100000_armenian_a1", drizzle: "0072_armenian_a1" },
    a2: { units: [19, 32], migration: "20261227110000_armenian_a2", drizzle: "0073_armenian_a2" },
    b1: { units: [33, 48], migration: "20261227120000_armenian_b1", drizzle: "0074_armenian_b1" },
    b2: { units: [49, 64], migration: "20261227130000_armenian_b2", drizzle: "0075_armenian_b2" },
    c1: { units: [65, 80], migration: "20261227140000_armenian_c1", drizzle: "0076_armenian_c1" },
  },
  // Armenian writes «the» at the end of the word, so no article stands before a noun.
  articles: /(?!)/,
  dialogue: /[–—«]/,
  says: {
    meaning: "Ի՞նչ է նշանակում",
    words: "Միավորի բառերը",
    inArabic: "بالأرمنية",
  },
  arabicMarks: true,
});

export const { SOURCE, LEVELS, TITLES_FILE, parseUnit, shownWord } = course;
export const { buildLevel, buildSql, sqlFiles, titlesFile } = course;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  course.command(process.argv);
