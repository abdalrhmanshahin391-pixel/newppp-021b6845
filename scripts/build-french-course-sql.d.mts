export const SOURCE: string;
export const LEVELS: Record<string, { units: [number, number]; migration: string; drizzle: string }>;
export const TITLES_FILE: string;
export type FrenchWord = {
  word: string;
  article: string | null;
  meaning: string;
  meaning_en: string;
  example: string;
  example_ar: string;
  example_en: string;
  emoji: string;
};
export type FrenchSentence = { text: string; meaning: string; meaning_en: string; focus: string };
export type FrenchQuestion = {
  stem: string;
  options: { body: string; is_correct: boolean }[];
  explanation: string;
};
export type FrenchStop = {
  type: string;
  title: string;
  words?: FrenchWord[];
  sentences?: FrenchSentence[];
  questions?: FrenchQuestion[];
};
export function buildLevel(level: string): {
  lessons: {
    seq: number;
    lesson: { title: string; title_ar: string; topic: string };
    content: unknown;
  }[];
  layout: FrenchStop[];
  guides: { code: string; title: string; content: { en: unknown } }[];
  titles: Record<string, string>;
};
export function buildSql(level: string): string;
export function sqlFiles(level: string): string[];
export function titlesFile(): string;
