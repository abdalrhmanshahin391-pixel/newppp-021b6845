// Where shadowing progress and the kept sets of sessions are: `rita_` values, one of each per
// learning language, so they follow the learner's account to their other devices like the
// flashcards do (cloud-sync.ts).
import { langKey } from "@/lib/language-scope";
import type { Mark, Marks } from "./progress.ts";
import { isSet, keep, type CardSet } from "./sets.ts";

const KEY = "rita_shadowing";
const SETS = "rita_shadowing_sets";

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(langKey(key), JSON.stringify(value));
  } catch {
    /* storage full or blocked: it still counts for this visit */
  }
}

const isMark = (value: unknown): value is Mark =>
  Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(n));

export function readMarks(): Marks {
  if (typeof window === "undefined") return {};
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(langKey(KEY)) ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([, mark]) => isMark(mark))) as Marks;
  } catch {
    return {};
  }
}

/** Saves one card's new mark (null takes it off) on top of what is stored now: another tab may have
    saved since. */
export function saveMark(key: string, mark: Mark | null): Marks {
  const { [key]: _before, ...rest } = readMarks();
  const marks = mark ? { ...rest, [key]: mark } : rest;
  write(KEY, marks);
  return marks;
}

export function readSets(): CardSet[] {
  if (typeof window === "undefined") return [];
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(langKey(SETS)) ?? "[]");
    return Array.isArray(saved) ? saved.filter(isSet) : [];
  } catch {
    return [];
  }
}

/** `instead`: the set it takes the place of. */
export function saveSet(set: CardSet, instead?: string): CardSet[] {
  const sets = keep(
    readSets().filter((one) => one.id !== instead),
    set,
  );
  write(SETS, sets);
  return sets;
}
