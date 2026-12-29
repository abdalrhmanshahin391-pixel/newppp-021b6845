// Builds the Korean course's migrations from the readable source in supabase/korean-course/<level>/uNN.txt.
// How a source line is written: scripts/path-course.mjs. The text is ordinary Korean, spaces and all.
// A verb or adjective is listed as it is said (가요) with its dictionary form in the meaning: «يذهب (가다)».
//
//   node scripts/build-korean-course-sql.mjs a1        writes the A1 migration (both copies)
//   node scripts/build-korean-course-sql.mjs a1 --json prints the built course (for checks)
import { fileURLToPath } from "node:url";
import { koreanOrders, withoutKorean } from "../src/lib/korean.ts";
import { makeCourse } from "./path-course.mjs";

const course = makeCourse({
  lang: "ko",
  name: "korean",
  english: "Korean",
  native: "한국어",
  LEVELS: {
    a1: { units: [1, 18], migration: "20261229100000_korean_a1", drizzle: "0084_korean_a1" },
    a2: { units: [19, 32], migration: "20261229110000_korean_a2", drizzle: "0085_korean_a2" },
    b1: { units: [33, 48], migration: "20261229120000_korean_b1", drizzle: "0086_korean_b1" },
    b2: { units: [49, 64], migration: "20261229130000_korean_b2", drizzle: "0087_korean_b2" },
    c1: { units: [65, 80], migration: "20261229140000_korean_c1", drizzle: "0088_korean_c1" },
  },
  articles: /(?!)/,
  dialogue: /[“”:–—]/,
  says: {
    meaning: "무슨 뜻이에요?",
    words: "이 단원의 단어",
    inArabic: "بالكورية",
  },
  arabicMarks: true,
  asked: withoutKorean,
  orders: (words) => {
    // A lesson's question keeps four other orders at most; a freer sentence is not asked for its order.
    const list = koreanOrders(words);
    return list && list.length <= 5 ? list.slice(1) : null;
  },
  holds: (rule, word) => rule.includes(word),
});

export const { SOURCE, LEVELS, TITLES_FILE, parseUnit, shownWord } = course;
export const { buildLevel, buildSql, sqlFiles, titlesFile } = course;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  course.command(process.argv);
