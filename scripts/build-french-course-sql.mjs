// Builds the French course's migrations from the readable source in supabase/french-course/<level>/uNN.txt.
// How a source line is written: scripts/path-course.mjs.
//
//   node scripts/build-french-course-sql.mjs a1        writes the A1 migration (both copies)
//   node scripts/build-french-course-sql.mjs a1 --json prints the built course (for checks)
import { fileURLToPath } from "node:url";
import { makeCourse } from "./path-course.mjs";

const NBSP = "\u00a0";
/** French spacing: a space that never breaks before ? ! : ; » and after «. */
export function french(value) {
  return value.replace(/ ([?!:;»])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`);
}

const course = makeCourse({
  lang: "fr",
  name: "french",
  english: "French",
  native: "Français",
  LEVELS: {
    a1: { units: [1, 18], migration: "20261223100000_french_a1", drizzle: "0057_french_a1" },
    a2: { units: [19, 32], migration: "20261223110000_french_a2", drizzle: "0058_french_a2" },
    b1: { units: [33, 48], migration: "20261223120000_french_b1", drizzle: "0060_french_b1" },
    b2: { units: [49, 64], migration: "20261223130000_french_b2", drizzle: "0061_french_b2" },
    c1: { units: [65, 80], migration: "20261223140000_french_c1", drizzle: "0062_french_c1" },
  },
  articles: /^(le |la |les |un |une |des |l')(.+)$/,
  dialogue: /^\S+\u00a0:|[–«]/,
  says: {
    meaning: "Qu'est-ce que ça veut dire ?",
    words: "Les mots de l'unité",
    inArabic: "بالفرنسية",
  },
  spaced: french,
});

export const { SOURCE, LEVELS, TITLES_FILE, parseUnit, shownWord } = course;
export const { buildLevel, buildSql, sqlFiles, titlesFile } = course;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  course.command(process.argv);
