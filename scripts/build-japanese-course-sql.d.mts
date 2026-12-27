import type { Readings } from "../src/lib/japanese.ts";
import type { PathCourse } from "./path-course.mjs";
export const SOURCE: PathCourse["SOURCE"];
export const LEVELS: PathCourse["LEVELS"];
export const TITLES_FILE: PathCourse["TITLES_FILE"];
export const READINGS_FILE: string;
export const buildLevel: PathCourse["buildLevel"];
export const buildSql: PathCourse["buildSql"];
export const sqlFiles: PathCourse["sqlFiles"];
export const titlesFile: PathCourse["titlesFile"];
/** Each text that carries readings: its runs of kanji, where they stand and how they are read. */
export type Noted = Map<string, { run: string; at: number; reading: string | null }[]>;
export const noted: Noted;
export const unread: Set<string>;
export const mentioned: Set<string>;
export function readAll(): void;
export function readingsFile(): string;
export function readingsTable(texts?: Noted): {
  table: Readings;
  problems: string[];
};
